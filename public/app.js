const API_URL = 'http://localhost:3001';

let currentWorkspaces = null;
let currentTreeData = null;

// DOM Elements
const workspacePathInput = document.getElementById('workspace-path');
const scanBtn = document.getElementById('scan-btn');
const queryAllBtn = document.getElementById('query-all-btn');
const loading = document.getElementById('loading');
const results = document.getElementById('results');
const dbResults = document.getElementById('db-results');
const tree = document.getElementById('tree');
const dbContent = document.getElementById('db-content');
const filterInput = document.getElementById('filter-input');

// Stats elements
const totalWorkspacesEl = document.getElementById('total-workspaces');
const uniquePathsEl = document.getElementById('unique-paths');
const totalRecordsEl = document.getElementById('total-records');

// Event listeners
scanBtn.addEventListener('click', scanWorkspaces);
queryAllBtn.addEventListener('click', queryAllDatabases);
filterInput.addEventListener('input', filterTree);

// Auto-detect workspace path on load
window.addEventListener('DOMContentLoaded', detectWorkspacePath);

async function detectWorkspacePath() {
  try {
    const response = await fetch(`${API_URL}/api/detect-path`);
    const data = await response.json();

    if (data.success && data.path) {
      workspacePathInput.value = data.path;

      // Add visual indicator
      const inputGroup = workspacePathInput.parentElement;
      const label = inputGroup.querySelector('label');

      if (data.detected) {
        label.innerHTML = 'Workspace Storage Path: <span style="color: #171717; font-weight: 600;">✓ Auto-detected</span>';
      } else {
        label.innerHTML = 'Workspace Storage Path: <span style="color: #737373; font-weight: 400;">⚠ Default fallback (edit if needed)</span>';
      }
    }
  } catch (error) {
    console.error('Error detecting workspace path:', error);
    // Keep default value if detection fails
  }
}

async function scanWorkspaces() {
  const workspacePath = workspacePathInput.value.trim();

  if (!workspacePath) {
    alert('Please enter a workspace storage path');
    return;
  }

  loading.classList.remove('hidden');
  results.classList.add('hidden');
  dbResults.classList.add('hidden');

  try {
    const response = await fetch(`${API_URL}/api/scan`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ workspaceStoragePath: workspacePath }),
    });

    const data = await response.json();

    if (data.success) {
      currentWorkspaces = data.workspaces;
      currentTreeData = data.treeData;
      displayResults(data);
    } else {
      alert('Error scanning workspaces: ' + (data.error || 'Unknown error'));
    }
  } catch (error) {
    alert('Error: ' + error.message);
  } finally {
    loading.classList.add('hidden');
  }
}

function displayResults(data) {
  const workspaceCount = Object.keys(data.workspaces).length;
  const uniquePathCount = Object.keys(data.treeData).length;

  totalWorkspacesEl.textContent = workspaceCount;
  uniquePathsEl.textContent = uniquePathCount;
  totalRecordsEl.textContent = '0';

  renderTree(data.treeData);
  results.classList.remove('hidden');
}

function renderTree(treeData, filter = '') {
  tree.innerHTML = '';

  const sortedPaths = Object.keys(treeData).sort();
  let visibleCount = 0;

  for (const workspacePath of sortedPaths) {
    if (filter && !workspacePath.toLowerCase().includes(filter.toLowerCase())) {
      continue;
    }

    visibleCount++;
    const workspaceGroup = document.createElement('div');
    workspaceGroup.className = 'workspace-group';

    const header = document.createElement('div');
    header.className = 'workspace-header';
    header.innerHTML = `
      <div class="workspace-path">
        <span class="toggle-icon">▼</span> ${escapeHtml(workspacePath)}
      </div>
      <div class="workspace-header-actions">
        <span class="workspace-count">${treeData[workspacePath].length} workspace(s)</span>
        <button class="btn-list-all" data-workspace="${escapeHtml(workspacePath)}">📋 List all</button>
      </div>
    `;

    header.addEventListener('click', (e) => {
      // Don't toggle if clicking the List all button
      if (e.target.closest('.btn-list-all')) {
        return;
      }
      workspaceGroup.classList.toggle('collapsed');
    });

    // Add event listener for List all button
    const listAllBtn = header.querySelector('.btn-list-all');
    listAllBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const workspacePath = listAllBtn.getAttribute('data-workspace');
      queryWorkspaceTimeline(workspacePath, treeData[workspacePath]);
    });

    const items = document.createElement('div');
    items.className = 'workspace-items';

    for (const workspace of treeData[workspacePath]) {
      const item = document.createElement('div');
      item.className = 'workspace-item';
      item.innerHTML = `
        <span class="md5-hash">${workspace.md5}</span>
        <button class="query-btn" data-path="${escapeHtml(workspace.fullPath)}">
          📂 Load
        </button>
      `;

      const queryBtn = item.querySelector('.query-btn');
      queryBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        queryDatabase(workspace.fullPath, workspace.md5, workspace.workspacePath);
      });

      items.appendChild(item);
    }

    workspaceGroup.appendChild(header);
    workspaceGroup.appendChild(items);
    tree.appendChild(workspaceGroup);
  }

  if (visibleCount === 0 && filter) {
    tree.innerHTML = '<p class="no-results">No workspaces match your filter.</p>';
  }
}

async function queryDatabase(fullPath, md5, workspacePath) {
  const dbPath = `${fullPath}/state.vscdb`;

  loading.classList.remove('hidden');

  try {
    const response = await fetch(`${API_URL}/api/query`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        dbPath: dbPath,
        keys: ['aiService.prompts', 'aiService.generations', 'workbench.panel.aichat.view.aichat.chatdata']
      }),
    });

    const data = await response.json();

    displayDbResults({
      [md5]: {
        workspace: workspacePath,
        ...data
      }
    });

    dbResults.classList.remove('hidden');
    dbResults.scrollIntoView({ behavior: 'smooth' });
  } catch (error) {
    alert('Error querying database: ' + error.message);
  } finally {
    loading.classList.add('hidden');
  }
}

async function queryAllDatabases() {
  const workspacePath = workspacePathInput.value.trim();

  if (!workspacePath) {
    alert('Please scan workspaces first');
    return;
  }

  loading.classList.remove('hidden');
  dbResults.classList.add('hidden');

  try {
    const response = await fetch(`${API_URL}/api/query-all`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        workspaceStoragePath: workspacePath,
        keys: ['aiService.prompts', 'aiService.generations', 'workbench.panel.aichat.view.aichat.chatdata']
      }),
    });

    const data = await response.json();

    if (data.success) {
      displayDbResults(data.results);
      dbResults.classList.remove('hidden');
      dbResults.scrollIntoView({ behavior: 'smooth' });

      // Update total records count
      let totalRecords = 0;
      for (const result of Object.values(data.results)) {
        if (result.results) {
          totalRecords += result.results.length;
        }
      }
      totalRecordsEl.textContent = totalRecords;
    } else {
      alert('Error querying databases: ' + (data.error || 'Unknown error'));
    }
  } catch (error) {
    alert('Error: ' + error.message);
  } finally {
    loading.classList.add('hidden');
  }
}

function displayDbResults(results) {
  dbContent.innerHTML = '';

  const sortedMd5s = Object.keys(results).sort((a, b) => {
    const workspaceA = results[a].workspace || '';
    const workspaceB = results[b].workspace || '';
    return workspaceA.localeCompare(workspaceB);
  });

  for (const md5 of sortedMd5s) {
    const result = results[md5];
    const workspaceDiv = document.createElement('div');
    workspaceDiv.className = 'db-workspace';

    const header = document.createElement('div');
    header.className = 'db-workspace-header';
    header.innerHTML = `
      📁 ${escapeHtml(result.workspace)}<br>
      <small style="color: #6c757d; font-weight: normal;">MD5: ${md5}</small>
    `;
    workspaceDiv.appendChild(header);

    if (result.error) {
      const errorDiv = document.createElement('div');
      errorDiv.className = 'db-error';
      errorDiv.textContent = `Error: ${result.error}`;
      workspaceDiv.appendChild(errorDiv);
    } else if (result.results && result.results.length > 0) {
      for (const record of result.results) {
        const recordDiv = document.createElement('div');
        recordDiv.className = 'db-record';

        const keyDiv = document.createElement('div');
        keyDiv.className = 'db-key';
        keyDiv.innerHTML = `
          <span class="db-key-badge">Row ${record.rowid}</span>
          ${escapeHtml(record.key)}
        `;

        const valueDiv = document.createElement('div');
        valueDiv.className = 'db-value';

        // Special formatting for aiService.generations
        if (record.key === 'aiService.generations') {
          try {
            const parsed = JSON.parse(record.value);
            if (Array.isArray(parsed)) {
              valueDiv.className = 'db-value-timeline';
              valueDiv.innerHTML = formatGenerationsTimeline(parsed);
            } else {
              valueDiv.textContent = JSON.stringify(parsed, null, 2);
            }
          } catch (e) {
            valueDiv.textContent = record.value;
          }
        } else {
          // Try to format JSON if possible
          let displayValue = record.value;
          try {
            const parsed = JSON.parse(record.value);
            displayValue = JSON.stringify(parsed, null, 2);
          } catch (e) {
            // Not JSON, display as-is
          }
          valueDiv.textContent = displayValue;
        }

        recordDiv.appendChild(keyDiv);
        recordDiv.appendChild(valueDiv);
        workspaceDiv.appendChild(recordDiv);
      }
    } else {
      const noResults = document.createElement('div');
      noResults.className = 'no-results';
      noResults.textContent = 'No matching records found in database';
      workspaceDiv.appendChild(noResults);
    }

    dbContent.appendChild(workspaceDiv);
  }
}

function filterTree() {
  const filter = filterInput.value;
  if (currentTreeData) {
    renderTree(currentTreeData, filter);
  }
}

async function queryWorkspaceTimeline(workspacePath, md5Hashes) {
  const storagePathInput = workspacePathInput.value.trim();

  if (!storagePathInput) {
    alert('Workspace storage path is required');
    return;
  }

  // Find all buttons for this workspace and set loading state
  const buttons = document.querySelectorAll(`[data-workspace="${workspacePath}"]`);
  buttons.forEach(btn => {
    btn.classList.add('loading');
    btn.disabled = true;
    btn.innerHTML = '⏳ Loading...';
  });

  loading.classList.remove('hidden');

  try {
    const response = await fetch(`${API_URL}/api/query-workspace-timeline`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        workspaceStoragePath: storagePathInput,
        targetWorkspace: workspacePath,
        md5Hashes: md5Hashes
      }),
    });

    const data = await response.json();

    if (data.success) {
      displayWorkspaceTimeline(data);
      dbResults.classList.remove('hidden');
      dbResults.scrollIntoView({ behavior: 'smooth' });
    } else {
      alert('Error querying workspace timeline: ' + (data.error || 'Unknown error'));
    }
  } catch (error) {
    alert('Error: ' + error.message);
  } finally {
    loading.classList.add('hidden');
    // Reset button state
    buttons.forEach(btn => {
      btn.classList.remove('loading');
      btn.disabled = false;
      btn.innerHTML = '📋 List all';
    });
  }
}

function displayWorkspaceTimeline(data) {
  dbContent.innerHTML = '';

  const workspaceDiv = document.createElement('div');
  workspaceDiv.className = 'db-workspace';

  const header = document.createElement('div');
  header.className = 'db-workspace-header';
  header.innerHTML = `
    <div>
      📁 ${escapeHtml(data.workspace)}<br>
      <small style="color: #737373; font-weight: normal;">
        ${data.totalDatabases} database(s) • ${data.totalGenerations} generation(s)
      </small>
    </div>
    <button class="btn-export-timeline" onclick="exportTimelineToHTML()">
      💾 Export HTML
    </button>
  `;
  workspaceDiv.appendChild(header);

  // Store current timeline data globally for export
  window.currentTimelineData = data;

  if (data.generations && data.generations.length > 0) {
    const recordDiv = document.createElement('div');
    recordDiv.className = 'db-record';

    const keyDiv = document.createElement('div');
    keyDiv.className = 'db-key';
    keyDiv.innerHTML = `
      <span class="db-key-badge">Timeline</span>
      Combined AI Generations Timeline
    `;

    const valueDiv = document.createElement('div');
    valueDiv.className = 'db-value-timeline';
    valueDiv.innerHTML = formatGenerationsTimeline(data.generations);

    recordDiv.appendChild(keyDiv);
    recordDiv.appendChild(valueDiv);
    workspaceDiv.appendChild(recordDiv);
  } else {
    const noResults = document.createElement('div');
    noResults.className = 'no-results';
    noResults.textContent = 'No AI generations found in this workspace';
    workspaceDiv.appendChild(noResults);
  }

  dbContent.appendChild(workspaceDiv);
}

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

function formatGenerationsTimeline(generations) {
  if (!Array.isArray(generations) || generations.length === 0) {
    return '<div class="timeline-empty">No generations found</div>';
  }

  // Sort by timestamp
  const sorted = [...generations].sort((a, b) => a.unixMs - b.unixMs);

  // Count by type
  const typeCounts = {};
  sorted.forEach(gen => {
    typeCounts[gen.type] = (typeCounts[gen.type] || 0) + 1;
  });

  let html = '<div class="timeline-container">';

  // Add statistics header
  html += '<div class="timeline-stats">';
  html += `<div class="timeline-stat">📊 Total: ${sorted.length}</div>`;
  Object.entries(typeCounts).forEach(([type, count]) => {
    const icon = type === 'composer' ? '✏️' : type === 'chat' ? '💬' : '✅';
    html += `<div class="timeline-stat">${icon} ${type}: ${count}</div>`;
  });

  // Add expand/collapse all button
  html += '<div class="timeline-stat timeline-expand-all-container">';
  html += '<button class="timeline-expand-all-btn" id="expandAllBtn" onclick="toggleAllPrompts()">';
  html += '<span id="expandAllText">📖 Expand All</span>';
  html += '</button>';
  html += '</div>';

  html += '</div>';

  // Add timeline entries
  html += '<div class="timeline-entries">';

  sorted.forEach((gen, idx) => {
    const date = new Date(gen.unixMs);
    const timeStr = date.toLocaleString();
    const relativeTime = getRelativeTime(gen.unixMs);

    const typeClass = `timeline-type-${gen.type}`;
    const typeIcon = gen.type === 'composer' ? '✏️' : gen.type === 'chat' ? '💬' : '✅';

    html += `<div class="timeline-entry ${typeClass}">`;
    html += `<div class="timeline-header">`;
    html += `<span class="timeline-icon">${typeIcon}</span>`;
    html += `<span class="timeline-type">${gen.type.toUpperCase()}</span>`;
    html += `<span class="timeline-time" title="${timeStr}">${relativeTime}</span>`;
    html += `</div>`;

    // Show full prompt if available (prioritize over textDescription)
    if (gen.prompt) {
      const promptLines = gen.prompt.split('\n');
      const isLong = promptLines.length > 5;
      const promptId = `prompt-${gen.generationUUID}`;

      html += `<div class="timeline-prompt">`;
      html += `<div class="timeline-prompt-label">💬 Prompt:</div>`;

      if (isLong) {
        const first5Lines = promptLines.slice(0, 5).join('\n');
        const remainingLines = promptLines.slice(5).join('\n');

        html += `<div class="timeline-prompt-text timeline-prompt-collapsible" id="${promptId}">`;
        html += `<div class="timeline-prompt-preview">${escapeHtml(first5Lines)}</div>`;
        html += `<div class="timeline-prompt-full" style="display: none;">${escapeHtml(remainingLines)}</div>`;
        html += `<button class="timeline-prompt-toggle" onclick="togglePrompt('${promptId}')">`;
        html += `<span class="toggle-more">▼ Show more (${promptLines.length - 5} more lines)</span>`;
        html += `<span class="toggle-less" style="display: none;">▲ Show less</span>`;
        html += `</button>`;
        html += `</div>`;
      } else {
        html += `<div class="timeline-prompt-text">${escapeHtml(gen.prompt)}</div>`;
      }

      html += `</div>`;
    } else if (gen.textDescription) {
      html += `<div class="timeline-description">${escapeHtml(gen.textDescription)}</div>`;
    }

    html += `<div class="timeline-uuid">${gen.generationUUID}</div>`;
    html += `</div>`;
  });

  html += '</div>';
  html += '</div>';

  return html;
}

function getRelativeTime(unixMs) {
  const now = Date.now();
  const diff = now - unixMs;

  const seconds = Math.floor(diff / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);
  const months = Math.floor(days / 30);

  if (months > 0) return `${months} month${months > 1 ? 's' : ''} ago`;
  if (days > 0) return `${days} day${days > 1 ? 's' : ''} ago`;
  if (hours > 0) return `${hours} hour${hours > 1 ? 's' : ''} ago`;
  if (minutes > 0) return `${minutes} minute${minutes > 1 ? 's' : ''} ago`;
  return `${seconds} second${seconds > 1 ? 's' : ''} ago`;
}

function togglePrompt(promptId) {
  const container = document.getElementById(promptId);
  if (!container) return;

  const fullText = container.querySelector('.timeline-prompt-full');
  const toggleMore = container.querySelector('.toggle-more');
  const toggleLess = container.querySelector('.toggle-less');

  if (fullText.style.display === 'none') {
    // Expand
    fullText.style.display = 'block';
    toggleMore.style.display = 'none';
    toggleLess.style.display = 'inline';
  } else {
    // Collapse
    fullText.style.display = 'none';
    toggleMore.style.display = 'inline';
    toggleLess.style.display = 'none';
  }
}

function toggleAllPrompts() {
  const allCollapsible = document.querySelectorAll('.timeline-prompt-collapsible');
  const expandAllBtn = document.getElementById('expandAllText');

  if (allCollapsible.length === 0) return;

  // Check if any are collapsed
  let anyCollapsed = false;
  allCollapsible.forEach(container => {
    const fullText = container.querySelector('.timeline-prompt-full');
    if (fullText && fullText.style.display === 'none') {
      anyCollapsed = true;
    }
  });

  // If any collapsed, expand all. Otherwise, collapse all.
  allCollapsible.forEach(container => {
    const fullText = container.querySelector('.timeline-prompt-full');
    const toggleMore = container.querySelector('.toggle-more');
    const toggleLess = container.querySelector('.toggle-less');

    if (!fullText || !toggleMore || !toggleLess) return;

    if (anyCollapsed) {
      // Expand all
      fullText.style.display = 'block';
      toggleMore.style.display = 'none';
      toggleLess.style.display = 'inline';
    } else {
      // Collapse all
      fullText.style.display = 'none';
      toggleMore.style.display = 'inline';
      toggleLess.style.display = 'none';
    }
  });

  // Update button text
  if (expandAllBtn) {
    expandAllBtn.textContent = anyCollapsed ? '📕 Collapse All' : '📖 Expand All';
  }
}

function exportTimelineToHTML() {
  if (!window.currentTimelineData) {
    alert('No timeline data available to export');
    return;
  }

  const data = window.currentTimelineData;
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-').substring(0, 19);
  const filename = `timeline-${data.workspace.replace(/[^a-z0-9]/gi, '_')}-${timestamp}.html`;

  // Generate timeline HTML (all prompts expanded)
  const timelineHTML = generateTimelineHTMLForExport(data.generations);

  // Create complete HTML document
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>AI Timeline - ${escapeHtml(data.workspace)}</title>
  <style>
    * {
      margin: 0;
      padding: 0;
      box-sizing: border-box;
    }
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', 'Inter', Roboto, sans-serif;
      background: #fafafa;
      color: #171717;
      line-height: 1.5;
      font-size: 14px;
      padding: 24px;
    }
    .container {
      max-width: 1200px;
      margin: 0 auto;
      background: white;
      border: 1px solid #e5e5e5;
    }
    header {
      background: white;
      padding: 24px 32px;
      border-bottom: 1px solid #e5e5e5;
    }
    header h1 {
      font-size: 20px;
      font-weight: 600;
      margin-bottom: 8px;
      color: #171717;
    }
    header .meta {
      color: #737373;
      font-size: 13px;
    }
    .timeline-container {
      padding: 24px 32px;
    }
    .timeline-stats {
      display: flex;
      gap: 12px;
      margin-bottom: 20px;
      padding-bottom: 16px;
      border-bottom: 1px solid #e5e5e5;
      flex-wrap: wrap;
    }
    .timeline-stat {
      background: white;
      color: #171717;
      padding: 6px 12px;
      border-radius: 4px;
      font-size: 12px;
      font-weight: 500;
      border: 1px solid #e5e5e5;
    }
    .timeline-entries {
      display: flex;
      flex-direction: column;
      gap: 16px;
    }
    .timeline-entry {
      background: white;
      border: 1px solid #e5e5e5;
      border-left: 3px solid #171717;
      padding: 20px;
    }
    .timeline-entry:hover {
      background: #fafafa;
    }
    .timeline-type-composer {
      border-left-color: #171717;
    }
    .timeline-type-chat {
      border-left-color: #737373;
    }
    .timeline-type-apply {
      border-left-color: #a3a3a3;
    }
    .timeline-header {
      display: flex;
      align-items: center;
      gap: 12px;
      margin-bottom: 8px;
    }
    .timeline-icon {
      font-size: 1.2em;
    }
    .timeline-type {
      font-weight: 600;
      color: #171717;
      font-size: 11px;
      letter-spacing: 0.05em;
      text-transform: uppercase;
    }
    .timeline-time {
      margin-left: auto;
      color: #a3a3a3;
      font-size: 11px;
    }
    .timeline-description {
      background: #fafafa;
      padding: 12px;
      margin-bottom: 8px;
      color: #171717;
      line-height: 1.5;
      font-size: 13px;
      border: 1px solid #e5e5e5;
    }
    .timeline-prompt {
      background: #fafafa;
      padding: 16px;
      margin-bottom: 12px;
      border: 1px solid #e5e5e5;
    }
    .timeline-prompt-label {
      font-weight: 600;
      color: #737373;
      font-size: 11px;
      margin-bottom: 8px;
      text-transform: uppercase;
      letter-spacing: 0.05em;
    }
    .timeline-prompt-text {
      background: white;
      padding: 12px;
      color: #171717;
      line-height: 1.6;
      font-size: 13px;
      border: 1px solid #e5e5e5;
      border-left: 2px solid #171717;
      white-space: pre-wrap;
      word-break: break-word;
    }
    .timeline-uuid {
      font-family: 'SF Mono', Monaco, 'Courier New', monospace;
      font-size: 11px;
      color: #a3a3a3;
      margin-top: 12px;
    }
    @media print {
      body {
        background: white;
        padding: 0;
      }
      .container {
        border: none;
      }
      .timeline-entry {
        page-break-inside: avoid;
      }
    }
  </style>
</head>
<body>
  <div class="container">
    <header>
      <h1>📁 AI Conversation Timeline</h1>
      <div class="meta">
        Workspace: ${escapeHtml(data.workspace)}<br>
        Databases: ${data.totalDatabases} • Generations: ${data.totalGenerations}<br>
        Exported: ${new Date().toLocaleString()}
      </div>
    </header>
    <div class="timeline-container">
      ${timelineHTML}
    </div>
  </div>
</body>
</html>`;

  // Create download link
  const blob = new Blob([html], { type: 'text/html' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function generateTimelineHTMLForExport(generations) {
  if (!Array.isArray(generations) || generations.length === 0) {
    return '<div class="timeline-empty">No generations found</div>';
  }

  // Sort by timestamp
  const sorted = [...generations].sort((a, b) => a.unixMs - b.unixMs);

  // Count by type
  const typeCounts = {};
  sorted.forEach(gen => {
    typeCounts[gen.type] = (typeCounts[gen.type] || 0) + 1;
  });

  let html = '';

  // Add statistics header
  html += '<div class="timeline-stats">';
  html += `<div class="timeline-stat">📊 Total: ${sorted.length}</div>`;
  Object.entries(typeCounts).forEach(([type, count]) => {
    const icon = type === 'composer' ? '✏️' : type === 'chat' ? '💬' : '✅';
    html += `<div class="timeline-stat">${icon} ${type}: ${count}</div>`;
  });
  html += '</div>';

  // Add timeline entries
  html += '<div class="timeline-entries">';

  sorted.forEach((gen) => {
    const date = new Date(gen.unixMs);
    const timeStr = date.toLocaleString();

    const typeClass = `timeline-type-${gen.type}`;
    const typeIcon = gen.type === 'composer' ? '✏️' : gen.type === 'chat' ? '💬' : '✅';

    html += `<div class="timeline-entry ${typeClass}">`;
    html += `<div class="timeline-header">`;
    html += `<span class="timeline-icon">${typeIcon}</span>`;
    html += `<span class="timeline-type">${gen.type.toUpperCase()}</span>`;
    html += `<span class="timeline-time">${timeStr}</span>`;
    html += `</div>`;

    // Show full prompt if available (always expanded in export)
    if (gen.prompt) {
      html += `<div class="timeline-prompt">`;
      html += `<div class="timeline-prompt-label">💬 Prompt:</div>`;
      html += `<div class="timeline-prompt-text">${escapeHtml(gen.prompt)}</div>`;
      html += `</div>`;
    } else if (gen.textDescription) {
      html += `<div class="timeline-description">${escapeHtml(gen.textDescription)}</div>`;
    }

    html += `<div class="timeline-uuid">${gen.generationUUID}</div>`;
    html += `</div>`;
  });

  html += '</div>';

  return html;
}

// ====================================
// Composer Conversations Tab
// ====================================

// Tab switching
const tabs = document.querySelectorAll('.tab');
const tabContents = document.querySelectorAll('.tab-content');

tabs.forEach(tab => {
  tab.addEventListener('click', () => {
    const tabName = tab.getAttribute('data-tab');

    // Update active tab
    tabs.forEach(t => t.classList.remove('active'));
    tab.classList.add('active');

    // Update active content
    tabContents.forEach(content => {
      content.classList.remove('active');
    });
    document.getElementById(`${tabName}-tab`).classList.add('active');
  });
});

// Load conversations button
const loadConversationsBtn = document.getElementById('load-conversations-btn');
const conversationsLoading = document.getElementById('conversations-loading');
const conversationsStats = document.getElementById('conversations-stats');
const conversationsFilter = document.getElementById('conversations-filter');
const conversationsList = document.getElementById('conversations-list');
const conversationSearch = document.getElementById('conversation-search');
const conversationFilterStatus = document.getElementById('conversation-filter-status');

let allConversations = [];

loadConversationsBtn.addEventListener('click', loadConversations);

async function loadConversations() {
  loadConversationsBtn.disabled = true;
  loadConversationsBtn.innerHTML = '⏳ Loading...';
  conversationsLoading.classList.remove('hidden');
  conversationsList.innerHTML = '';
  conversationsStats.classList.add('hidden');
  conversationsFilter.classList.add('hidden');

  try {
    const response = await fetch(`${API_URL}/api/composer-conversations`);
    const data = await response.json();

    if (data.success) {
      allConversations = data.conversations;
      displayConversationsStats(allConversations);
      displayConversations(allConversations);
      conversationsStats.classList.remove('hidden');
      conversationsFilter.classList.remove('hidden');
    } else {
      conversationsList.innerHTML = `<div class="error-message">❌ Error: ${data.error || 'Failed to load conversations'}</div>`;
    }
  } catch (error) {
    conversationsList.innerHTML = `<div class="error-message">❌ Error: ${error.message}</div>`;
  } finally {
    conversationsLoading.classList.add('hidden');
    loadConversationsBtn.disabled = false;
    loadConversationsBtn.innerHTML = '📂 Load Conversations';
  }
}

function displayConversationsStats(conversations) {
  if (!conversations || conversations.length === 0) {
    conversationsStats.innerHTML = '<div class="no-results">No conversations found</div>';
    return;
  }

  const totalBubbles = conversations.reduce((sum, conv) => sum + conv.bubbles.length, 0);
  const totalTokens = conversations.reduce((sum, conv) => {
    const tokens = conv.tokenCount || { inputTokens: 0, outputTokens: 0 };
    return sum + tokens.inputTokens + tokens.outputTokens;
  }, 0);
  const completedCount = conversations.filter(c => c.status === 'completed').length;
  const agenticCount = conversations.filter(c => c.isAgentic).length;

  conversationsStats.innerHTML = `
    <div class="stats">
      <div class="stat-card">
        <div class="stat-value">${conversations.length}</div>
        <div class="stat-label">Total Conversations</div>
      </div>
      <div class="stat-card">
        <div class="stat-value">${totalBubbles}</div>
        <div class="stat-label">Total Messages</div>
      </div>
      <div class="stat-card">
        <div class="stat-value">${Math.round(totalTokens / 1000)}K</div>
        <div class="stat-label">Total Tokens</div>
      </div>
      <div class="stat-card">
        <div class="stat-value">${completedCount}</div>
        <div class="stat-label">Completed</div>
      </div>
      <div class="stat-card">
        <div class="stat-value">${agenticCount}</div>
        <div class="stat-label">Agentic</div>
      </div>
    </div>
  `;
}

function displayConversations(conversations) {
  if (!conversations || conversations.length === 0) {
    conversationsList.innerHTML = '<div class="no-results">No conversations found</div>';
    return;
  }

  // Sort by lastUpdatedAt descending
  const sorted = [...conversations].sort((a, b) => b.lastUpdatedAt - a.lastUpdatedAt);

  conversationsList.innerHTML = sorted.map(conv => createConversationCard(conv)).join('');

  // Add click handlers for view buttons
  document.querySelectorAll('.expand-conversation-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const composerId = btn.getAttribute('data-composer-id');
      const conversation = allConversations.find(c => c.composerId === composerId);
      if (conversation) {
        showFullConversation(conversation);
      }
    });
  });
}

function createConversationCard(conversation) {
  const date = new Date(conversation.lastUpdatedAt);
  const dateStr = date.toLocaleString();
  const relativeTime = getRelativeTime(conversation.lastUpdatedAt);

  const tokens = conversation.tokenCount || { inputTokens: 0, outputTokens: 0 };
  const totalTokens = tokens.inputTokens + tokens.outputTokens;

  // Get first user message as preview
  const firstUserBubble = conversation.bubbles.find(b => b.type === 'USER');
  const preview = firstUserBubble?.userMessage || 'No content';
  const previewText = preview.length > 200 ? preview.substring(0, 200) + '...' : preview;

  return `
    <div class="conversation-card" data-composer-id="${conversation.composerId}">
      <div class="conversation-header">
        <div class="conversation-title">
          <h3>${escapeHtml(conversation.name || 'Untitled Conversation')}</h3>
          <span class="conversation-id">${conversation.composerId.substring(0, 8)}</span>
        </div>
        <div class="conversation-meta">
          <span class="conversation-date" title="${dateStr}">${relativeTime}</span>
          <span class="conversation-status status-${conversation.status}">${conversation.status}</span>
          ${conversation.isAgentic ? '<span class="agentic-badge">🤖 Agentic</span>' : ''}
        </div>
      </div>

      <div class="conversation-stats-row">
        <span class="conversation-stat">💬 ${conversation.bubbles.length} messages</span>
        <span class="conversation-stat">🔢 ${Math.round(totalTokens / 1000)}K tokens</span>
        <span class="conversation-stat">⏰ ${dateStr}</span>
      </div>

      <div class="conversation-preview">${escapeHtml(previewText)}</div>

      <button class="expand-conversation-btn" data-composer-id="${conversation.composerId}">
        👁️ View Full Conversation
      </button>
    </div>
  `;
}

function showFullConversation(conversation) {
  const bubblesHtml = conversation.bubbles.map((bubble, index) => {
    if (bubble.type === 'USER') {
      return `
        <div class="bubble user-bubble">
          <div class="bubble-header">
            <span class="bubble-type">👤 USER</span>
            <span class="bubble-number">#${bubble.bubbleNumber}</span>
          </div>
          <div class="bubble-content">
            <pre class="bubble-text">${escapeHtml(bubble.userMessage)}</pre>
          </div>
        </div>
      `;
    } else {
      const hasResponse = bubble.assistantResponse && bubble.assistantResponse.trim().length > 0;
      const hasCodeBlocks = bubble.codeBlocks && bubble.codeBlocks.length > 0;

      return `
        <div class="bubble assistant-bubble">
          <div class="bubble-header">
            <span class="bubble-type">🤖 ASSISTANT</span>
            <span class="bubble-number">#${bubble.bubbleNumber}</span>
            ${bubble.tokenCount ? `<span class="bubble-tokens">${bubble.tokenCount.inputTokens + bubble.tokenCount.outputTokens} tokens</span>` : ''}
          </div>
          <div class="bubble-content">
            ${hasResponse ? `
              <div class="response-text">
                <div class="response-label">Response:</div>
                <pre class="bubble-text">${escapeHtml(bubble.assistantResponse)}</pre>
              </div>
            ` : '<div class="no-response">No response recorded</div>'}

            ${hasCodeBlocks ? `
              <div class="code-blocks">
                <h4 class="code-blocks-header">📝 Code Changes (${bubble.codeBlocks.length})</h4>
                ${bubble.codeBlocks.map(block => `
                  <div class="code-block">
                    <div class="code-block-header">
                      <span class="file-path">${escapeHtml(block.filePath)}</span>
                      <span class="language-badge">${escapeHtml(block.language)}</span>
                    </div>
                    <pre class="code-content"><code>${escapeHtml(block.code)}</code></pre>
                  </div>
                `).join('')}
              </div>
            ` : ''}
          </div>
        </div>
      `;
    }
  }).join('');

  const tokens = conversation.tokenCount || { inputTokens: 0, outputTokens: 0 };
  const date = new Date(conversation.lastUpdatedAt);

  const overlay = document.createElement('div');
  overlay.className = 'full-conversation-overlay';
  overlay.innerHTML = `
    <div class="full-conversation">
      <div class="full-conversation-header">
        <div class="full-conversation-title">
          <h2>${escapeHtml(conversation.name || 'Untitled Conversation')}</h2>
          <div class="full-conversation-meta">
            <span class="conversation-id">${conversation.composerId}</span>
            <span class="conversation-status status-${conversation.status}">${conversation.status}</span>
            ${conversation.isAgentic ? '<span class="agentic-badge">🤖 Agentic</span>' : ''}
          </div>
        </div>
        <button class="close-conversation-btn">✕</button>
      </div>

      <div class="full-conversation-stats">
        <span>💬 ${conversation.bubbles.length} messages</span>
        <span>🔢 ${tokens.inputTokens + tokens.outputTokens} tokens (${tokens.inputTokens} in / ${tokens.outputTokens} out)</span>
        <span>⏰ ${date.toLocaleString()}</span>
      </div>

      <div class="conversation-bubbles">
        ${bubblesHtml}
      </div>
    </div>
  `;

  document.body.appendChild(overlay);

  // Close handlers
  const closeBtn = overlay.querySelector('.close-conversation-btn');
  closeBtn.addEventListener('click', () => {
    document.body.removeChild(overlay);
  });

  overlay.addEventListener('click', (e) => {
    if (e.target === overlay) {
      document.body.removeChild(overlay);
    }
  });

  // ESC key to close
  const handleEsc = (e) => {
    if (e.key === 'Escape') {
      document.body.removeChild(overlay);
      document.removeEventListener('keydown', handleEsc);
    }
  };
  document.addEventListener('keydown', handleEsc);
}

// Search and filter handlers
conversationSearch.addEventListener('input', filterConversations);
conversationFilterStatus.addEventListener('change', filterConversations);

function filterConversations() {
  const searchTerm = conversationSearch.value.toLowerCase().trim();
  const statusFilter = conversationFilterStatus.value;

  let filtered = allConversations;

  // Filter by status
  if (statusFilter !== 'all') {
    filtered = filtered.filter(conv => conv.status === statusFilter);
  }

  // Filter by search term
  if (searchTerm) {
    filtered = filtered.filter(conv => {
      const name = (conv.name || '').toLowerCase();
      const composerId = conv.composerId.toLowerCase();
      const hasMatchingBubble = conv.bubbles.some(bubble => {
        const userMsg = (bubble.userMessage || '').toLowerCase();
        const assistantMsg = (bubble.assistantResponse || '').toLowerCase();
        return userMsg.includes(searchTerm) || assistantMsg.includes(searchTerm);
      });

      return name.includes(searchTerm) || composerId.includes(searchTerm) || hasMatchingBubble;
    });
  }

  displayConversations(filtered);
}

// ====================================
// By Workspace Tab
// ====================================

const loadWorkspacesBtn = document.getElementById('load-workspaces-btn');
const workspacesLoading = document.getElementById('workspaces-loading');
const workspacesStats = document.getElementById('workspaces-stats');
const workspacesFilter = document.getElementById('workspaces-filter');
const workspacesList = document.getElementById('workspaces-list');
const workspaceSearch = document.getElementById('workspace-search');

let allWorkspaces = [];

loadWorkspacesBtn.addEventListener('click', loadWorkspaces);

async function loadWorkspaces() {
  loadWorkspacesBtn.disabled = true;
  loadWorkspacesBtn.innerHTML = '⏳ Loading...';
  workspacesLoading.classList.remove('hidden');
  workspacesList.innerHTML = '';
  workspacesStats.classList.add('hidden');
  workspacesFilter.classList.add('hidden');

  try {
    const response = await fetch(`${API_URL}/api/workspaces-with-conversations`);
    const data = await response.json();

    if (data.success) {
      allWorkspaces = data.workspaces;
      displayWorkspacesStats(allWorkspaces);
      displayWorkspaces(allWorkspaces);
      workspacesStats.classList.remove('hidden');
      workspacesFilter.classList.remove('hidden');
    } else {
      workspacesList.innerHTML = `<div class="error-message">❌ Error: ${data.error || 'Failed to load workspaces'}</div>`;
    }
  } catch (error) {
    workspacesList.innerHTML = `<div class="error-message">❌ Error: ${error.message}</div>`;
  } finally {
    workspacesLoading.classList.add('hidden');
    loadWorkspacesBtn.disabled = false;
    loadWorkspacesBtn.innerHTML = '📂 Load Workspaces';
  }
}

function displayWorkspacesStats(workspaces) {
  if (!workspaces || workspaces.length === 0) {
    workspacesStats.innerHTML = '<div class="no-results">No workspaces found</div>';
    return;
  }

  const totalConversations = workspaces.reduce((sum, ws) => sum + ws.totalConversations, 0);
  const totalMessages = workspaces.reduce((sum, ws) => sum + ws.totalMessages, 0);

  workspacesStats.innerHTML = `
    <div class="stats">
      <div class="stat-card">
        <div class="stat-value">${workspaces.length}</div>
        <div class="stat-label">Workspaces</div>
      </div>
      <div class="stat-card">
        <div class="stat-value">${totalConversations}</div>
        <div class="stat-label">Total Conversations</div>
      </div>
      <div class="stat-card">
        <div class="stat-value">${totalMessages}</div>
        <div class="stat-label">Total Messages</div>
      </div>
    </div>
  `;
}

function displayWorkspaces(workspaces) {
  if (!workspaces || workspaces.length === 0) {
    workspacesList.innerHTML = '<div class="no-results">No workspaces found</div>';
    return;
  }

  console.log('Displaying', workspaces.length, 'workspaces');
  console.log('First workspace:', workspaces[0]);

  workspacesList.innerHTML = workspaces.map(ws => createWorkspaceCard(ws)).join('');

  console.log('HTML rendered, adding event listeners...');

  // Add click handlers for expand buttons
  document.querySelectorAll('.expand-workspace-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const workspaceName = btn.getAttribute('data-workspace');
      console.log('Expand clicked for workspace:', workspaceName);
      const workspace = allWorkspaces.find(w => w.name === workspaceName);
      if (workspace) {
        toggleWorkspaceExpand(workspaceName);
      }
    });
  });

  // Add click handlers for view conversation buttons
  document.querySelectorAll('.view-workspace-conversation-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const composerId = btn.getAttribute('data-composer-id');
      // Fetch and show full conversation
      fetch(`${API_URL}/api/composer-conversations/${composerId}`)
        .then(res => res.json())
        .then(data => {
          if (data.success) {
            showFullConversation(data.conversation);
          }
        });
    });
  });
}

function createWorkspaceCard(workspace) {
  const lastActivity = new Date(workspace.lastActivity);
  const relativeTime = getRelativeTime(workspace.lastActivity);

  return `
    <div class="workspace-card" data-workspace="${escapeHtml(workspace.name)}">
      <div class="workspace-header">
        <div class="workspace-title">
          <h3>📁 ${escapeHtml(workspace.name)}</h3>
        </div>
        <div class="workspace-meta">
          <span class="workspace-stat">${workspace.totalConversations} conversations</span>
          <span class="workspace-stat">${workspace.totalMessages} messages</span>
          <span class="workspace-date" title="${lastActivity.toLocaleString()}">${relativeTime}</span>
        </div>
      </div>

      <button class="expand-workspace-btn" data-workspace="${escapeHtml(workspace.name)}">
        <span class="expand-icon">▼</span> Show Conversations
      </button>

      <div class="workspace-conversations hidden" id="workspace-${escapeHtml(workspace.name).replace(/[^a-z0-9]/gi, '_')}">
        ${workspace.conversations.map(conv => `
          <div class="workspace-conversation-item">
            <div class="workspace-conversation-title">${escapeHtml(conv.name || 'Untitled')}</div>
            <div class="workspace-conversation-meta">
              <span>${conv.bubbleCount} messages</span>
              ${conv.isAgentic ? '<span class="agentic-badge">🤖 Agentic</span>' : ''}
              <span>${new Date(conv.lastUpdatedAt || conv.createdAt).toLocaleDateString()}</span>
            </div>
            <button class="view-workspace-conversation-btn" data-composer-id="${conv.composerId}">
              👁️ View
            </button>
          </div>
        `).join('')}
      </div>
    </div>
  `;
}

function toggleWorkspaceExpand(workspaceName) {
  const safeWorkspaceName = workspaceName.replace(/[^a-z0-9]/gi, '_');
  const conversationsDiv = document.getElementById(`workspace-${safeWorkspaceName}`);
  const button = document.querySelector(`.expand-workspace-btn[data-workspace="${workspaceName}"]`);

  if (!conversationsDiv || !button) {
    console.error('Could not find elements for workspace:', workspaceName);
    return;
  }

  if (conversationsDiv.classList.contains('hidden')) {
    conversationsDiv.classList.remove('hidden');
    button.innerHTML = '<span class="expand-icon">▲</span> Hide Conversations';
  } else {
    conversationsDiv.classList.add('hidden');
    button.innerHTML = '<span class="expand-icon">▼</span> Show Conversations';
  }
}

// Search handler for workspaces
workspaceSearch.addEventListener('input', filterWorkspaces);

function filterWorkspaces() {
  const searchTerm = workspaceSearch.value.toLowerCase().trim();

  let filtered = allWorkspaces;

  if (searchTerm) {
    filtered = filtered.filter(ws => {
      const name = ws.name.toLowerCase();
      const hasMatchingConv = ws.conversations.some(conv =>
        (conv.name || '').toLowerCase().includes(searchTerm)
      );
      return name.includes(searchTerm) || hasMatchingConv;
    });
  }

  displayWorkspaces(filtered);
}
