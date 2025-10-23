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
      <span class="workspace-count">${treeData[workspacePath].length} workspace(s)</span>
    `;

    header.addEventListener('click', () => {
      workspaceGroup.classList.toggle('collapsed');
    });

    const items = document.createElement('div');
    items.className = 'workspace-items';

    for (const workspace of treeData[workspacePath]) {
      const item = document.createElement('div');
      item.className = 'workspace-item';
      item.innerHTML = `
        <span class="md5-hash">${workspace.md5}</span>
        <button class="query-btn" data-path="${escapeHtml(workspace.fullPath)}">
          🔎 Query DB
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
        keys: ['aiService.prompts', 'workbench.panel.aichat.view.aichat.chatdata']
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
        keys: ['aiService.prompts', 'workbench.panel.aichat.view.aichat.chatdata']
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

        // Try to format JSON if possible
        let displayValue = record.value;
        try {
          const parsed = JSON.parse(record.value);
          displayValue = JSON.stringify(parsed, null, 2);
        } catch (e) {
          // Not JSON, display as-is
        }

        valueDiv.textContent = displayValue;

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

function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}
