// Reference React Native (Expo) shell reusing Public API v1 and shared types.
// Install `expo`, `react-native`, and `react-native-webview` in a standalone Expo workspace to run.
import type { TipTapDocument } from "../src/lib/editor-schema";

export interface MobilePageItem {
  id: string;
  title: string;
  icon: string | null;
}

export interface MobileShellConfig {
  apiBaseUrl: string;
  bearerToken: string;
}

export async function fetchMobilePages(config: MobileShellConfig): Promise<MobilePageItem[]> {
  const res = await fetch(`${config.apiBaseUrl}/api/v1/pages`, {
    headers: { Authorization: `Bearer ${config.bearerToken}` },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = (await res.json()) as { pages: MobilePageItem[] };
  return data.pages;
}

export async function fetchMobilePageBlocks(
  config: MobileShellConfig,
  pageId: string
): Promise<TipTapDocument> {
  const res = await fetch(`${config.apiBaseUrl}/api/v1/pages/${pageId}/blocks`, {
    headers: { Authorization: `Bearer ${config.bearerToken}` },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = (await res.json()) as { doc: TipTapDocument };
  return data.doc;
}
