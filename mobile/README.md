# React Native (Expo) Shell — Minimal v1 Architecture

This directory provides a minimal React Native (Expo) shell that reuses the Public API v1 (`/api/v1/*`) and shared TypeScript types from `@/lib/editor-schema`.

## Minimal v1 Screens

1. **PagesTreeScreen**: Fetches `GET /api/v1/pages` with the user's Bearer token, renders a collapsible page list, and navigates to `PageEditorScreen`.
2. **PageEditorScreen**: Loads `/w/<workspaceId>/<pageId>` inside `react-native-webview` (or renders blocks natively via `GET /api/v1/pages/:id/blocks` & `PUT /api/v1/pages/:id/blocks`).
3. **QuickCaptureScreen**: Native share-sheet / quick note & photo capture posting directly to `POST /api/capture` or `POST /api/v1/pages`.
