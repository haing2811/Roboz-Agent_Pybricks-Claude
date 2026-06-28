/**
 * Service Worker (Background Script)
 * Keeps the extension alive and provides a health-check proxy to the local agent.
 */

// Guard: in some contexts chrome.action may not be available during early init
const AGENT_URL = 'http://localhost:3210';

async function fetchHealth(): Promise<{ healthy: boolean }> {
  const res = await fetch(`${AGENT_URL}/health`, {
    method: 'GET',
    signal: AbortSignal.timeout(5000),
  });
  if (!res.ok) throw new Error('Health check failed');
  return res.json();
}

// Handle extension action click (toolbar icon) — toggle sidebar on current tab
if (chrome.action) {
  chrome.action.onClicked.addListener(async (tab) => {
    if (!tab?.id) return;
    try {
      await chrome.tabs.sendMessage(tab.id, { source: 'roboz-agent-bg', action: 'toggle-sidebar' });
    } catch {
      // Content script may not be injected yet — ignore
    }
  });
}

// Handle external messages (e.g., from popup or devtools)
// Only add if the API is available
if (chrome.runtime.onMessageExternal) {
  chrome.runtime.onMessageExternal.addListener(
    (request, _sender, sendResponse) => {
      if (request?.action === 'health') {
        fetchHealth()
          .then((data) => sendResponse({ success: true, data }))
          .catch((err) => sendResponse({ success: false, error: String(err) }));
        return true;
      }
    }
  );
}
