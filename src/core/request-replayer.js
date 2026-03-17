/**
 * request-replayer.js — Replay captured requests, optionally swapping hostname.
 * Runs inside the DevTools panel page context (has access to fetch).
 */

/**
 * Replays a captured request.
 * @param {object} request — captured request from storage
 * @param {object} options
 *   @param {string|null} options.overrideHostname — swap hostname (e.g. "api.myapp.com")
 *   @param {object}      options.extraHeaders     — merge extra headers
 * @returns {Promise<{ status, headers, body, timing }>}
 */
async function replayRequest(request, options = {}) {
  const { overrideHostname = null, extraHeaders = {} } = options;

  // Build URL
  let targetUrl = request.url;
  if (overrideHostname) {
    try {
      const u = new URL(request.url);
      u.hostname = overrideHostname;
      targetUrl = u.toString();
    } catch { /* keep original */ }
  }

  // Build headers — merge original + extras
  const headers = {};
  if (Array.isArray(request.requestHeaders)) {
    request.requestHeaders.forEach((h) => {
      // Skip headers that browsers set automatically
      const skip = ['host', 'content-length', 'connection', 'transfer-encoding'];
      if (!skip.includes(h.name.toLowerCase())) {
        headers[h.name] = h.value;
      }
    });
  }
  Object.assign(headers, extraHeaders);

  const fetchOptions = {
    method: request.method,
    headers,
    credentials: 'include',
  };

  // Only add body for non-GET methods
  if (!['GET', 'HEAD'].includes(request.method.toUpperCase()) && request.requestBody) {
    fetchOptions.body = typeof request.requestBody === 'string'
      ? request.requestBody
      : JSON.stringify(request.requestBody);
  }

  const start = Date.now();
  const response = await fetch(targetUrl, fetchOptions);
  const timing = Date.now() - start;

  const responseText = await response.text();
  let body;
  try {
    body = JSON.parse(responseText);
  } catch {
    body = responseText;
  }

  // Collect response headers
  const responseHeaders = {};
  response.headers.forEach((value, name) => { responseHeaders[name] = value; });

  return {
    id: `req_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    url: targetUrl,
    method: request.method,
    status: response.status,
    requestHeaders: request.requestHeaders,
    responseHeaders: Object.entries(responseHeaders).map(([name, value]) => ({ name, value })),
    body,
    timing,
    timestamp: Date.now(),
    replayed: true,
    originalId: request.id,
  };
}

window.RequestReplayer = { replayRequest };
