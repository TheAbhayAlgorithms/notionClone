import { EventEmitter } from "node:events";
import { Client } from "pg";
import { db } from "@/lib/db";

const CHANNEL = "db_updates";
const emitter = new EventEmitter();
emitter.setMaxListeners(200);

let listenerClient: Client | null = null;
let listenerInitPromise: Promise<void> | null = null;

async function ensureListener(): Promise<void> {
  if (listenerClient) return;
  if (listenerInitPromise) return listenerInitPromise;

  const url = process.env.DATABASE_URL;
  if (!url) return;

  listenerInitPromise = (async () => {
    const client = new Client({ connectionString: url });
    client.on("notification", (msg) => {
      if (msg.channel !== CHANNEL || !msg.payload) return;
      try {
        const parsed = JSON.parse(msg.payload) as { workspaceId?: string; databaseId?: string };
        if (parsed.databaseId) {
          emitter.emit(parsed.databaseId, parsed);
        }
      } catch {
        // ignore malformed payload
      }
    });
    client.on("error", () => {
      listenerClient = null;
      listenerInitPromise = null;
    });
    await client.connect();
    await client.query(`LISTEN ${CHANNEL}`);
    listenerClient = client;
  })().catch(() => {
    listenerClient = null;
    listenerInitPromise = null;
  });

  return listenerInitPromise;
}

/**
 * Broadcasts a database change via PostgreSQL `NOTIFY db_updates`.
 */
export async function notifyDatabaseChanged(
  workspaceId: string,
  databaseId: string
): Promise<void> {
  const payload = JSON.stringify({ workspaceId, databaseId, at: Date.now() });
  try {
    await db.$executeRawUnsafe(`SELECT pg_notify($1, $2)`, CHANNEL, payload);
  } catch {
    // Non-fatal if DB connection is unavailable during unit tests
  }
}

/**
 * Subscribes to `db_updates` notifications for a specific `databaseId`.
 */
export async function subscribeDatabaseUpdates(
  databaseId: string,
  onEvent: (payload: { workspaceId?: string; databaseId?: string }) => void
): Promise<() => void> {
  await ensureListener();
  emitter.on(databaseId, onEvent);
  return () => {
    emitter.off(databaseId, onEvent);
  };
}
