/* global chrome */
document.addEventListener("DOMContentLoaded", async () => {
  const baseUrlInput = document.getElementById("baseUrl");
  const tokenInput = document.getElementById("token");
  const titleInput = document.getElementById("title");
  const markdownInput = document.getElementById("markdown");
  const targetTypeSelect = document.getElementById("targetType");
  const databaseIdInput = document.getElementById("databaseId");
  const statusEl = document.getElementById("status");
  const saveBtn = document.getElementById("saveBtn");

  const stored = await chrome.storage.local.get(["baseUrl", "token"]);
  if (stored.baseUrl) baseUrlInput.value = stored.baseUrl;
  if (stored.token) tokenInput.value = stored.token;

  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab) {
    titleInput.value = tab.title || "Clipped Page";
    try {
      const [{ result }] = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: () => window.getSelection()?.toString() || "",
      });
      markdownInput.value = result
        ? `${result}\n\nSource: [${tab.title || tab.url}](${tab.url})`
        : `Source: [${tab.title || tab.url}](${tab.url})`;
    } catch {
      markdownInput.value = `Source: ${tab.url || ""}`;
    }
  }

  saveBtn.addEventListener("click", async () => {
    const baseUrl = baseUrlInput.value.replace(/\/$/, "");
    const token = tokenInput.value.trim();
    await chrome.storage.local.set({ baseUrl, token });

    statusEl.textContent = "Saving...";
    const targetType = targetTypeSelect.value;
    const endpoint =
      targetType === "database"
        ? `${baseUrl}/api/v1/databases/${databaseIdInput.value.trim()}/rows`
        : `${baseUrl}/api/v1/pages`;

    const body =
      targetType === "database"
        ? { title: titleInput.value }
        : { title: titleInput.value, markdown: markdownInput.value };

    const res = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(body),
    });

    statusEl.textContent = res.ok ? "Saved!" : `Error: HTTP ${res.status}`;
  });
});
