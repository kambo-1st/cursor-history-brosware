const express = require('express');
const fs = require('fs');
const path = require('path');
const initSqlJs = require('sql.js');
const cors = require('cors');

const app = express();
const PORT = 3001;

app.use(cors());
app.use(express.json());
app.use(express.static('public'));

// Function to scan workspace storage directory
function scanWorkspaceStorage(workspaceStoragePath) {
  const workspaces = {};
  const treeData = {};

  try {
    const dirs = fs.readdirSync(workspaceStoragePath);

    for (const dir of dirs) {
      const dirPath = path.join(workspaceStoragePath, dir);
      const stat = fs.statSync(dirPath);

      if (!stat.isDirectory()) continue;

      // Read workspace.json
      const workspaceJsonPath = path.join(dirPath, 'workspace.json');

      if (fs.existsSync(workspaceJsonPath)) {
        try {
          const workspaceJson = JSON.parse(fs.readFileSync(workspaceJsonPath, 'utf-8'));
          const folderPath = workspaceJson.folder || 'Unknown';

          // Decode URI if needed
          let decodedPath = folderPath;
          try {
            decodedPath = decodeURIComponent(folderPath.replace('file:///', ''));
          } catch (e) {
            // Keep original if decode fails
          }

          if (!treeData[decodedPath]) {
            treeData[decodedPath] = [];
          }

          treeData[decodedPath].push({
            md5: dir,
            fullPath: dirPath,
            workspacePath: decodedPath,
            originalUri: folderPath
          });

          workspaces[dir] = {
            md5: dir,
            fullPath: dirPath,
            workspacePath: decodedPath,
            originalUri: folderPath
          };
        } catch (error) {
          console.error(`Error reading workspace.json for ${dir}:`, error.message);
        }
      }
    }
  } catch (error) {
    console.error('Error scanning workspace storage:', error.message);
  }

  return { workspaces, treeData };
}

// Function to query SQLite database
async function queryWorkspaceDb(dbPath, keys) {
  const results = [];

  if (!fs.existsSync(dbPath)) {
    return { error: 'Database file not found' };
  }

  try {
    const SQL = await initSqlJs();
    const buffer = fs.readFileSync(dbPath);
    const db = new SQL.Database(buffer);

    const placeholders = keys.map(() => '?').join(', ');
    const query = `SELECT rowid, [key], value FROM ItemTable WHERE [key] IN (${placeholders})`;

    const stmt = db.prepare(query);
    stmt.bind(keys);

    while (stmt.step()) {
      const row = stmt.getAsObject();
      results.push({
        rowid: row.rowid,
        key: row.key,
        value: row.value
      });
    }

    stmt.free();
    db.close();
    return { results };
  } catch (error) {
    return { error: error.message };
  }
}

// API endpoint to get workspace tree
app.post('/api/scan', (req, res) => {
  const { workspaceStoragePath } = req.body;

  if (!workspaceStoragePath) {
    return res.status(400).json({ error: 'workspaceStoragePath is required' });
  }

  // Convert Windows path if needed
  let normalizedPath = workspaceStoragePath;
  if (process.platform === 'linux' && workspaceStoragePath.match(/^[A-Z]:\\/i)) {
    // Convert Windows path to WSL path (e.g., H:\temp -> /mnt/h/temp)
    normalizedPath = workspaceStoragePath.replace(/^([A-Z]):\\/i, (match, drive) => {
      return `/mnt/${drive.toLowerCase()}/`;
    }).replace(/\\/g, '/');
  }

  const { workspaces, treeData } = scanWorkspaceStorage(normalizedPath);

  res.json({
    success: true,
    workspaces,
    treeData,
    scannedPath: normalizedPath
  });
});

// API endpoint to query database
app.post('/api/query', async (req, res) => {
  const { dbPath, keys } = req.body;

  if (!dbPath) {
    return res.status(400).json({ error: 'dbPath is required' });
  }

  const defaultKeys = [
    'aiService.prompts',
    'workbench.panel.aichat.view.aichat.chatdata'
  ];

  const queryKeys = keys && keys.length > 0 ? keys : defaultKeys;
  const result = await queryWorkspaceDb(dbPath, queryKeys);

  res.json(result);
});

// API endpoint to query all workspaces
app.post('/api/query-all', async (req, res) => {
  const { workspaceStoragePath, keys } = req.body;

  if (!workspaceStoragePath) {
    return res.status(400).json({ error: 'workspaceStoragePath is required' });
  }

  // Convert Windows path if needed
  let normalizedPath = workspaceStoragePath;
  if (process.platform === 'linux' && workspaceStoragePath.match(/^[A-Z]:\\/i)) {
    normalizedPath = workspaceStoragePath.replace(/^([A-Z]):\\/i, (match, drive) => {
      return `/mnt/${drive.toLowerCase()}/`;
    }).replace(/\\/g, '/');
  }

  const { workspaces } = scanWorkspaceStorage(normalizedPath);
  const allResults = {};

  const defaultKeys = [
    'aiService.prompts',
    'workbench.panel.aichat.view.aichat.chatdata'
  ];

  const queryKeys = keys && keys.length > 0 ? keys : defaultKeys;

  for (const [md5, workspace] of Object.entries(workspaces)) {
    const dbPath = path.join(workspace.fullPath, 'state.vscdb');
    const result = await queryWorkspaceDb(dbPath, queryKeys);

    allResults[md5] = {
      workspace: workspace.workspacePath,
      originalUri: workspace.originalUri,
      ...result
    };
  }

  res.json({ success: true, results: allResults });
});

app.listen(PORT, () => {
  console.log(`🚀 Cursor History Browser running at http://localhost:${PORT}`);
  console.log(`📁 Ready to browse workspace storage!`);
});
