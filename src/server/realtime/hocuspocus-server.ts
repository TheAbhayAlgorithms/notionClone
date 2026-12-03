import { Server } from "@hocuspocus/server";
import * as Y from "yjs";
import { verifyCollabToken } from "@/lib/collab-token";
import { db } from "@/lib/db";
import { can } from "@/server/permissions";
import {
  deriveBlocksAndSearchFromYDoc,
  loadOrMigratePageYDoc,
} from "@/server/realtime/ydoc-blocks";
import { maybeCreateActiveEditingSnapshot } from "@/server/services/versions";

export function createHocuspocusServer(port = Number(process.env.REALTIME_PORT ?? 1234)) {
  return new Server({
    port,
    debounce: 250,
    maxDebounce: 1500,
    async onAuthenticate(data) {
      const pageId = data.documentName;
      const token = data.token;
      if (!token) {
        throw new Error("Missing authentication token");
      }

      const payload = verifyCollabToken(token, pageId);
      if (!payload) {
        throw new Error("Invalid or expired collaboration token");
      }

      const viewCheck = await can(payload.userId, "view", pageId);
      if (!viewCheck.allowed) {
        throw new Error("Forbidden");
      }

      const editCheck = await can(payload.userId, "edit", pageId);
      data.connectionConfig.readOnly = !editCheck.allowed;

      return {
        userId: payload.userId,
        readOnly: !editCheck.allowed,
      };
    },
    async onLoadDocument(data) {
      await loadOrMigratePageYDoc(data.documentName, data.document);
    },
    async onStoreDocument(data) {
      const state = Buffer.from(Y.encodeStateAsUpdate(data.document));
      await db.pageYdoc.upsert({
        where: { pageId: data.documentName },
        create: { pageId: data.documentName, state },
        update: { state },
      });

      // Derive blocks & search index in the background so search and API stay fresh
      setImmediate(() => {
        void deriveBlocksAndSearchFromYDoc(data.documentName, data.document).catch((err) => {
          console.error("[realtime] Failed to derive blocks/search:", err);
        });
        void maybeCreateActiveEditingSnapshot(data.documentName, null, data.document).catch(
          (err) => {
            console.error("[realtime] Failed to create active-editing version snapshot:", err);
          }
        );
        void maybeCreateActiveEditingSnapshot(data.documentName, null, data.document).catch(
          (err) => {
            console.error("[realtime] Failed to create active-editing version snapshot:", err);
          }
        );
      });
    },
  });
}

if (process.argv[1]?.endsWith("hocuspocus-server.ts")) {
  const port = Number(process.env.REALTIME_PORT ?? 1234);
  const server = createHocuspocusServer(port);
  void server.listen().then(() => {
    console.log(`[realtime] Hocuspocus listening on ws://localhost:${port}`);
  });
}
