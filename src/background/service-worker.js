/**
 * Service Worker — API Response Diff Tracker
 * Handles messaging between devtools page, panel, and popup.
 * Phase 3 stub: chrome.alarms for webhook monitoring.
 */

// Keep-alive ping from devtools
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type === "PING") {
    sendResponse({ type: "PONG" });
    return true;
  }

  // Forward REQUEST_CAPTURED from devtools script → panel
  if (message.type === "REQUEST_CAPTURED") {
    // Broadcast to all extension pages (panel listens)
    chrome.runtime.sendMessage(message).catch(() => {
      // Panel might not be open — ignore
    });
    return false;
  }

  // Phase 3 stub: webhook alert rules
  if (message.type === "SET_ALERT_RULE") {
    chrome.alarms.create(`alert_${message.payload.id}`, {
      periodInMinutes: message.payload.intervalMinutes || 5,
    });
    sendResponse({ ok: true });
    return true;
  }
});

// Phase 3 stub: alarm fires → check diff → notify
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name.startsWith("alert_")) {
    console.log("[SW] Alarm fired (Phase 3 webhook stub):", alarm.name);
  }
});

console.log("[SW] API Diff Tracker service worker started");
