/**
 * devtools.js — Registers the DevTools panel and listens for network requests.
 * This script runs in the DevTools page context.
 */

// Create the "API Diff" panel
chrome.devtools.panels.create(
  'API Diff',
  '/assets/icons/icon16.png',
  '/src/panel/panel.html',
  (panel) => {
    console.log('[DevTools] API Diff panel created');
  }
);

// ── Network Capture ─────────────────────────────────────────────────────────

/** Sends request data to the panel (and service worker for forwarding). */
function captureRequest(request) {
  const contentTypeHeader = request.response.headers.find(
    (h) => h.name.toLowerCase() === 'content-type'
  );
  const isJson = contentTypeHeader?.value?.includes('application/json');
  if (!isJson) return;

  request.getContent((body, encoding) => {
    if (!body) return;

    let parsed;
    try {
      parsed = JSON.parse(body);
    } catch (e) {
      return; // Not valid JSON — skip
    }

    const payload = {
      id: `req_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      url: request.request.url,
      method: request.request.method,
      status: request.response.status,
      requestHeaders: request.request.headers,
      responseHeaders: request.response.headers,
      body: parsed,
      timing: Math.round(request.time),          // ms
      timestamp: Date.now()
    };

    // Send to service worker → panel
    chrome.runtime.sendMessage({ type: 'REQUEST_CAPTURED', payload })
      .catch(() => {
        // Service worker might not be active; panel listens directly via shared port
      });
  });
}

chrome.devtools.network.onRequestFinished.addListener(captureRequest);

// Keep service worker alive via periodic ping
setInterval(() => {
  chrome.runtime.sendMessage({ type: 'PING' }).catch(() => {});
}, 25000);
