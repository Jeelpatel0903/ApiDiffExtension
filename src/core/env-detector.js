/**
 * env-detector.js — Maps request URLs to configured environments.
 * Supports wildcard patterns like "*.staging.*" or "staging.myapp.com".
 */

/** Built-in default environment patterns. */
const BUILT_IN_PATTERNS = [
  { id: 'builtin_local',   name: 'Local',   urlPattern: 'localhost',         color: '#a78bfa' },
  { id: 'builtin_local2',  name: 'Local',   urlPattern: '127.0.0.1',         color: '#a78bfa' },
  { id: 'builtin_staging', name: 'Staging', urlPattern: '*.staging.*',       color: '#fbbf24' },
  { id: 'builtin_staging2',name: 'Staging', urlPattern: '*-staging.*',        color: '#fbbf24' },
  { id: 'builtin_preview', name: 'Preview', urlPattern: '*.vercel.app',       color: '#60a5fa' },
  { id: 'builtin_preview2',name: 'Preview', urlPattern: '*.netlify.app',      color: '#60a5fa' },
  { id: 'builtin_dev',     name: 'Dev',     urlPattern: '*.dev.*',            color: '#34d399' },
];

/**
 * Converts a glob-style wildcard pattern to a RegExp.
 * Supports * as wildcard.
 */
function patternToRegex(pattern) {
  const escaped = pattern
    .replace(/[.+^${}()|[\]\\]/g, '\\$&') // Escape regex special chars except *
    .replace(/\*/g, '.*');                  // * → .*
  return new RegExp(escaped, 'i');
}

/**
 * Detects the environment for a given URL using user environments + built-ins.
 * @param {string} url
 * @param {Array} userEnvironments — environments from chrome.storage.local
 * @returns {{ id, name, urlPattern, color } | null}
 */
export function detectEnvironment(url, userEnvironments = []) {
  const allEnvs = [...userEnvironments, ...BUILT_IN_PATTERNS];

  for (const env of allEnvs) {
    try {
      const hostname = new URL(url).hostname;
      const regex = patternToRegex(env.urlPattern);
      if (regex.test(hostname)) {
        return env;
      }
    } catch {
      // Invalid URL — skip
    }
  }
  return null;
}

/**
 * Replaces the base URL of a request with a target environment's base URL.
 * Used for request replay across environments.
 * @param {string} originalUrl
 * @param {string} targetPattern — e.g. "api.myapp.com"
 * @returns {string}
 */
export function swapEnvironmentUrl(originalUrl, targetPattern) {
  try {
    const url = new URL(originalUrl);
    // If target pattern has no wildcard, replace hostname directly
    if (!targetPattern.includes('*')) {
      url.hostname = targetPattern;
      return url.toString();
    }
    return originalUrl; // Wildcard targets can't be swapped reliably
  } catch {
    return originalUrl;
  }
}

export { BUILT_IN_PATTERNS };
