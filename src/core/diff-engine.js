/**
 * diff-engine.js — JSON comparison core using jsondiffpatch.
 * Loaded as a classic script in panel.html (not ES module) because
 * jsondiffpatch is a UMD bundle accessed via window.jsondiffpatch.
 */

// ── jsondiffpatch instance ─────────────────────────────────────────────────

function createPatcher() {
  return window.jsondiffpatch.create({
    arrays: { detectMove: true, includeValueOnMove: false },
    textDiff: { minLength: 60 },
  });
}

// ── Utility helpers ────────────────────────────────────────────────────────

/** Deletes a dot-separated path from an object (mutates). */
function deletePath(obj, path) {
  if (!obj || typeof obj !== 'object') return;
  const parts = path.split('.');
  let cur = obj;
  for (let i = 0; i < parts.length - 1; i++) {
    if (cur[parts[i]] === undefined) return;
    cur = cur[parts[i]];
  }
  delete cur[parts[parts.length - 1]];
}

/** Simple JSONPath accessor — supports $.key.nested and $.arr[*].key */
function applyJsonPath(obj, path) {
  // Very lightweight subset — handles dot-notation and [*] array spread
  path = path.replace(/^\$\.?/, '');
  if (!path) return obj;

  const parts = path.split(/\.|\[(\*|\d+)\]/).filter(Boolean);
  let cur = obj;
  for (const part of parts) {
    if (cur === undefined || cur === null) return undefined;
    if (part === '*') {
      // Spread array
      if (Array.isArray(cur)) return cur.map((item) => applyJsonPath(item, parts.slice(parts.indexOf(part) + 1).join('.')));
      return undefined;
    }
    cur = cur[part];
  }
  return cur;
}

/** Recursively counts changed/added/removed in a jsondiffpatch delta. */
function walkDelta(delta, counts = { added: 0, removed: 0, changed: 0 }) {
  if (!delta) return counts;

  for (const key of Object.keys(delta)) {
    if (key === '_t') continue; // Array marker
    const val = delta[key];

    if (Array.isArray(val)) {
      if (val.length === 1) counts.added++;
      else if (val.length === 3 && val[2] === 0) counts.removed++;
      else if (val.length === 2) counts.changed++;
    } else if (typeof val === 'object' && val !== null) {
      walkDelta(val, counts);
    }
  }
  return counts;
}

/** Detects schema-level drift between two JSON objects (keys + types). */
function detectSchemaDrift(left, right, path = '') {
  const issues = [];
  if (typeof left !== 'object' || typeof right !== 'object' || !left || !right) {
    if (typeof left !== typeof right) {
      issues.push({ path: path || 'root', issue: 'type_change', from: typeof left, to: typeof right });
    }
    return issues;
  }

  const leftKeys = new Set(Object.keys(left));
  const rightKeys = new Set(Object.keys(right));

  for (const k of leftKeys) {
    if (!rightKeys.has(k)) {
      issues.push({ path: path ? `${path}.${k}` : k, issue: 'removed' });
    } else {
      const childIssues = detectSchemaDrift(left[k], right[k], path ? `${path}.${k}` : k);
      issues.push(...childIssues);
    }
  }
  for (const k of rightKeys) {
    if (!leftKeys.has(k)) {
      issues.push({ path: path ? `${path}.${k}` : k, issue: 'added' });
    }
  }
  return issues;
}

// ── Main API ───────────────────────────────────────────────────────────────

/**
 * Computes diff between two JSON objects.
 * @param {any} left   — staging / baseline
 * @param {any} right  — production / comparison
 * @param {object} options
 *   @param {string[]} options.ignorePaths  — dot-path keys to strip before diff
 *   @param {string}   options.jsonPath     — JSONPath to scope diff (e.g. "$.data")
 * @returns {{ delta, html, summary, hasDiff, schemaDrift }}
 */
function computeDiff(left, right, options = {}) {
  const { ignorePaths = [], jsonPath = '' } = options;

  // Deep clone so we don't mutate originals
  let l = JSON.parse(JSON.stringify(left  ?? {}));
  let r = JSON.parse(JSON.stringify(right ?? {}));

  // Apply JSONPath scoping
  if (jsonPath) {
    l = applyJsonPath(l, jsonPath) ?? l;
    r = applyJsonPath(r, jsonPath) ?? r;
  }

  // Strip ignored paths
  ignorePaths.forEach((p) => { deletePath(l, p); deletePath(r, p); });

  const patcher = createPatcher();
  const delta = patcher.diff(l, r);

  let html = '';
  try {
    window.jsondiffpatch.formatters.html.hideUnchanged();
    html = window.jsondiffpatch.formatters.html.format(delta, l);
  } catch (e) {
    html = '<pre>' + JSON.stringify(delta, null, 2) + '</pre>';
  }

  const summary  = walkDelta(delta);
  const schemaDrift = detectSchemaDrift(l, r);

  return {
    delta,
    html,
    summary,
    hasDiff: delta !== undefined,
    schemaDrift,
    left: l,
    right: r,
  };
}

window.DiffEngine = { computeDiff, detectSchemaDrift, applyJsonPath };
