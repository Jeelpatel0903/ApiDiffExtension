/**
 * export-engine.js — JSON / Markdown / PDF export for diff reports.
 * Depends on: html2pdf.js (window.html2pdf)
 */

/** Triggers a browser download. */
function download(content, filename, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.href     = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { document.body.removeChild(a); URL.revokeObjectURL(url); }, 500);
}

/** Formats timestamp as "YYYY-MM-DD_HH-MM-SS". */
function fmtTimestamp(ts) {
  return new Date(ts).toISOString().replace(/:/g, '-').replace('T', '_').slice(0, 19);
}

// ── JSON Export ────────────────────────────────────────────────────────────

function exportJSON(diffResult, meta = {}) {
  const report = {
    exportedAt: new Date().toISOString(),
    ...meta,
    summary: diffResult.summary,
    schemaDrift: diffResult.schemaDrift,
    delta: diffResult.delta,
    left:  diffResult.left,
    right: diffResult.right,
  };
  download(JSON.stringify(report, null, 2), `api-diff_${fmtTimestamp(Date.now())}.json`, 'application/json');
}

// ── Markdown Export ────────────────────────────────────────────────────────

function exportMarkdown(diffResult, meta = {}) {
  const { summary, schemaDrift = [] } = diffResult;
  const { leftLabel = 'Left', rightLabel = 'Right', endpoint = '' } = meta;
  const ts = new Date().toISOString();

  let md = `# API Diff Report\n\n`;
  md += `**Endpoint:** \`${endpoint || 'N/A'}\`  \n`;
  md += `**Compared:** ${leftLabel} vs ${rightLabel}  \n`;
  md += `**Generated:** ${ts}  \n\n`;

  md += `## Summary\n\n`;
  md += `| Change Type | Count |\n|-------------|-------|\n`;
  md += `| ✅ Added    | ${summary.added}   |\n`;
  md += `| ❌ Removed  | ${summary.removed} |\n`;
  md += `| ✏️ Changed  | ${summary.changed} |\n\n`;

  if (schemaDrift.length > 0) {
    md += `## Schema Drift\n\n`;
    md += `| Field Path | Issue |\n|-----------|-------|\n`;
    schemaDrift.forEach((d) => {
      const issue = d.issue === 'type_change'
        ? `Type changed: \`${d.from}\` → \`${d.to}\``
        : d.issue.charAt(0).toUpperCase() + d.issue.slice(1);
      md += `| \`${d.path}\` | ${issue} |\n`;
    });
    md += '\n';
  }

  md += `## Raw Delta\n\n\`\`\`json\n${JSON.stringify(diffResult.delta, null, 2)}\n\`\`\`\n`;

  download(md, `api-diff_${fmtTimestamp(Date.now())}.md`, 'text/markdown');
}

// ── PDF Export ─────────────────────────────────────────────────────────────

async function exportPDF(diffResult, meta = {}, diffHtmlElement) {
  if (!window.html2pdf) {
    alert('html2pdf not loaded. PDF export unavailable.');
    return;
  }

  const { leftLabel = 'Left', rightLabel = 'Right', endpoint = '' } = meta;
  const { summary, schemaDrift = [] } = diffResult;

  // Build print-friendly HTML
  const container = document.createElement('div');
  container.style.cssText = 'font-family: monospace; padding: 20px; color: #000; background: #fff;';
  container.innerHTML = `
    <h1 style="font-family:sans-serif;border-bottom:2px solid #333">API Diff Report</h1>
    <p><strong>Endpoint:</strong> ${endpoint || 'N/A'}</p>
    <p><strong>Compared:</strong> ${leftLabel} vs ${rightLabel}</p>
    <p><strong>Generated:</strong> ${new Date().toISOString()}</p>
    <h2 style="font-family:sans-serif">Summary</h2>
    <table border="1" cellpadding="6" style="border-collapse:collapse;margin-bottom:16px">
      <tr><th>Type</th><th>Count</th></tr>
      <tr><td>✅ Added</td><td>${summary.added}</td></tr>
      <tr><td>❌ Removed</td><td>${summary.removed}</td></tr>
      <tr><td>✏️ Changed</td><td>${summary.changed}</td></tr>
    </table>
    ${schemaDrift.length > 0 ? `<h2 style="font-family:sans-serif">Schema Drift</h2>
    <ul>${schemaDrift.map(d => `<li><code>${d.path}</code> — ${d.issue}</li>`).join('')}</ul>` : ''}
    <h2 style="font-family:sans-serif">Visual Diff</h2>
    ${diffHtmlElement ? diffHtmlElement.innerHTML : '<pre>' + JSON.stringify(diffResult.delta, null, 2) + '</pre>'}
  `;

  await window.html2pdf().set({
    margin: 10,
    filename: `api-diff_${fmtTimestamp(Date.now())}.pdf`,
    html2canvas: { scale: 2 },
    jsPDF: { unit: 'mm', format: 'a4', orientation: 'portrait' },
  }).from(container).save();
}

// ── Clipboard ──────────────────────────────────────────────────────────────

async function copyToClipboard(text) {
  await navigator.clipboard.writeText(text);
}

window.ExportEngine = { exportJSON, exportMarkdown, exportPDF, copyToClipboard };
