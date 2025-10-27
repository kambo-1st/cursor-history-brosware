const express = require('express');
const fs = require('fs');
const path = require('path');
const initSqlJs = require('sql.js');
const cors = require('cors');

const app = express();
// Use port 4001 on Windows, 3001 on Linux/macOS
const PORT = process.platform === 'win32' ? 4001 : 3001;

// Detect if running as packaged executable
const isPackaged = typeof process.pkg !== 'undefined';

// Set correct path for static files
const publicPath = isPackaged
  ? path.join(__dirname, 'public')  // pkg bundles files into __dirname
  : path.join(__dirname, 'public');

app.use(cors());
app.use(express.json());
app.use(express.static(publicPath));

// Log the public path for debugging
console.log(`📂 Serving static files from: ${isPackaged ? 'bundled assets' : publicPath}`);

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

    // Merge prompts with generations if both exist
    const generationsResult = results.find(r => r.key === 'aiService.generations');
    const promptsResult = results.find(r => r.key === 'aiService.prompts');

    if (generationsResult && promptsResult) {
      try {
        const generations = JSON.parse(generationsResult.value);
        const prompts = JSON.parse(promptsResult.value);

        // Merge prompts into generations
        const merged = mergePromptsWithGenerations(generations, prompts);
        generationsResult.value = JSON.stringify(merged);
        generationsResult.merged = true;
      } catch (e) {
        // If merge fails, keep original data
        console.error('Failed to merge prompts with generations:', e.message);
      }
    }

    db.close();
    return { results };
  } catch (error) {
    return { error: error.message };
  }
}

// Merge prompts with generations
function mergePromptsWithGenerations(generations, prompts) {
  if (!Array.isArray(generations) || !Array.isArray(prompts)) {
    return generations;
  }

  // Create a map of prompts by approximate timestamp
  // Prompts don't have timestamps, so we'll match by index for now
  // This assumes prompts and generations are roughly in the same order

  const merged = generations.map((gen, index) => {
    // Try to find matching prompt
    // Strategy 1: Match by index (simple)
    let matchingPrompt = prompts[index];

    // Strategy 2: If textDescription exists, try to find prompt with similar text
    if (!matchingPrompt && gen.textDescription) {
      matchingPrompt = prompts.find(p =>
        p.text && gen.textDescription.toLowerCase().includes(p.text.toLowerCase().substring(0, 50))
      );
    }

    // Strategy 3: Match composer types with commandType 4
    if (!matchingPrompt && gen.type === 'composer') {
      const composerPrompts = prompts.filter(p => p.commandType === 4);
      const composerIndex = generations.filter((g, i) => i <= index && g.type === 'composer').length - 1;
      matchingPrompt = composerPrompts[composerIndex];
    }

    return {
      ...gen,
      prompt: matchingPrompt ? matchingPrompt.text : null,
      commandType: matchingPrompt ? matchingPrompt.commandType : null
    };
  });

  return merged;
}

// API endpoint to detect Cursor workspace storage path
app.get('/api/detect-path', (req, res) => {
  const os = require('os');
  const possiblePaths = [];

  // Get home directory
  const homeDir = os.homedir();
  const platform = process.platform;

  // Common Cursor workspace storage locations
  if (platform === 'win32') {
    // Windows paths
    possiblePaths.push(
      path.join(homeDir, 'AppData', 'Roaming', 'Cursor', 'User', 'workspaceStorage')
    );
  } else if (platform === 'linux') {
    // Linux paths (including WSL)
    possiblePaths.push(
      path.join(homeDir, '.config', 'Cursor', 'User', 'workspaceStorage')
    );
  } else if (platform === 'darwin') {
    // macOS paths
    possiblePaths.push(
      path.join(homeDir, 'Library', 'Application Support', 'Cursor', 'User', 'workspaceStorage')
    );
  }

  // Check each path
  for (const testPath of possiblePaths) {
    try {
      if (fs.existsSync(testPath)) {
        const stat = fs.statSync(testPath);
        if (stat.isDirectory()) {
          return res.json({
            success: true,
            path: testPath,
            detected: true
          });
        }
      }
    } catch (e) {
      // Continue to next path
    }
  }

  // No path found, return fallback
  res.json({
    success: true,
    path: platform === 'linux' ? '/mnt/h/temp/workspaceStorage' : 'H:\\temp\\workspaceStorage',
    detected: false
  });
});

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
    'aiService.generations',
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
    'aiService.generations',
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

// New endpoint to query all databases for a specific workspace path
app.post('/api/query-workspace-timeline', async (req, res) => {
  const { workspaceStoragePath, targetWorkspace, md5Hashes } = req.body;

  if (!workspaceStoragePath || !md5Hashes) {
    return res.status(400).json({ error: 'workspaceStoragePath and md5Hashes are required' });
  }

  // Convert Windows path if needed
  let normalizedPath = workspaceStoragePath;
  if (process.platform === 'linux' && workspaceStoragePath.match(/^[A-Z]:\\/i)) {
    normalizedPath = workspaceStoragePath.replace(/^([A-Z]):\\/i, (match, drive) => {
      return `/mnt/${drive.toLowerCase()}/`;
    }).replace(/\\/g, '/');
  }

  const results = [];
  const keys = ['aiService.prompts', 'aiService.generations'];

  // Query each MD5 hash database
  for (const md5Info of md5Hashes) {
    const dbPath = path.join(md5Info.fullPath, 'state.vscdb');
    const result = await queryWorkspaceDb(dbPath, keys);

    if (result.results && result.results.length > 0) {
      results.push({
        md5: md5Info.md5,
        ...result
      });
    }
  }

  // Combine all generations from all databases
  let allGenerations = [];
  for (const result of results) {
    const genRecord = result.results?.find(r => r.key === 'aiService.generations');
    if (genRecord && genRecord.value) {
      try {
        const generations = JSON.parse(genRecord.value);
        if (Array.isArray(generations)) {
          allGenerations = allGenerations.concat(generations);
        }
      } catch (e) {
        console.error('Error parsing generations:', e);
      }
    }
  }

  // Sort by timestamp
  allGenerations.sort((a, b) => a.unixMs - b.unixMs);

  res.json({
    success: true,
    workspace: targetWorkspace,
    totalDatabases: md5Hashes.length,
    totalGenerations: allGenerations.length,
    generations: allGenerations
  });
});

// ========================================
// GLOBAL STATE / COMPOSER CONVERSATIONS
// ========================================

// Function to detect global state database path
function detectGlobalStatePath() {
  // Hardcoded path for testing
  const hardcodedPath = '/mnt/h/temp/globalStorage/state.vscdb';
  if (fs.existsSync(hardcodedPath)) {
    return hardcodedPath;
  }

  const os = require('os');
  const homeDir = os.homedir();
  const platform = process.platform;

  const paths = {
    win32: path.join(homeDir, 'AppData', 'Roaming', 'Cursor', 'User', 'globalStorage'),
    linux: path.join(homeDir, '.config', 'Cursor', 'User', 'globalStorage'),
    darwin: path.join(homeDir, 'Library', 'Application Support', 'Cursor', 'User', 'globalStorage')
  };

  const globalPath = paths[platform];
  if (!globalPath) return null;

  const dbPath = path.join(globalPath, 'state.vscdb');
  return fs.existsSync(dbPath) ? dbPath : null;
}

// Extract text from Lexical editor format
function extractTextFromLexical(node) {
  if (!node) return '';
  if (node.text) return node.text;
  if (node.children) {
    return node.children.map(extractTextFromLexical).join('');
  }
  return '';
}

// Extract workspace information from conversation bubbles
function extractWorkspaceInfo(conversation) {
  if (!Array.isArray(conversation) || conversation.length === 0) {
    return { workspaces: [], files: [] };
  }

  const workspaceSet = new Set();
  const filesSet = new Set();

  for (const bubble of conversation) {
    // Extract from relevantFiles
    if (bubble.relevantFiles && Array.isArray(bubble.relevantFiles)) {
      bubble.relevantFiles.forEach(file => {
        filesSet.add(file);
        // Extract workspace name from path (first part before /)
        const parts = file.split('/');
        if (parts.length > 1) {
          workspaceSet.add(parts[0]);
        }
      });
    }

    // Extract from contextPieces
    if (bubble.contextPieces && Array.isArray(bubble.contextPieces)) {
      bubble.contextPieces.forEach(piece => {
        if (piece.uri) {
          filesSet.add(piece.uri);
          const parts = piece.uri.split('/');
          if (parts.length > 1) {
            workspaceSet.add(parts[0]);
          }
        }
      });
    }
  }

  return {
    workspaces: Array.from(workspaceSet),
    files: Array.from(filesSet).slice(0, 20) // Limit to first 20 files
  };
}

// Extract conversation bubbles from composer data
function extractBubbles(conversation) {
  if (!Array.isArray(conversation)) return [];

  return conversation.map((bubble, index) => {
    const result = {
      bubbleNumber: index + 1,
      type: bubble.type === 1 ? 'USER' : 'ASSISTANT',
      bubbleId: bubble.bubbleId,
      userMessage: '',
      assistantResponse: '',
      codeBlocks: [],
      tokenCount: bubble.tokenCount || null
    };

    if (bubble.type === 1) {
      // USER bubble - extract user message
      if (bubble.richText) {
        try {
          const richTextData = JSON.parse(bubble.richText);
          result.userMessage = extractTextFromLexical(richTextData.root).trim();
        } catch (e) {
          result.userMessage = bubble.text || '';
        }
      } else if (bubble.text) {
        result.userMessage = bubble.text;
      }
    } else {
      // ASSISTANT bubble - extract assistant response from text field
      if (bubble.text) {
        result.assistantResponse = bubble.text;
      } else if (bubble.richText) {
        try {
          const richTextData = JSON.parse(bubble.richText);
          result.assistantResponse = extractTextFromLexical(richTextData.root).trim();
        } catch (e) {
          result.assistantResponse = '';
        }
      }
    }

    // Extract code blocks
    if (bubble.suggestedCodeBlocks && Array.isArray(bubble.suggestedCodeBlocks)) {
      result.codeBlocks = bubble.suggestedCodeBlocks.map(block => ({
        filePath: block.filePath || 'Unknown',
        code: block.code || '',
        language: block.language || 'plaintext'
      }));
    }

    return result;
  });
}

// Extract all composer conversations from global state
async function extractComposerConversations(globalDbPath) {
  const SQL = await initSqlJs();
  const buffer = fs.readFileSync(globalDbPath);
  const db = new SQL.Database(buffer);

  const query = `
    SELECT key, value, length(value) as size
    FROM cursorDiskKV
    WHERE key LIKE 'composerData:%'
    ORDER BY key DESC
  `;

  const conversations = [];
  const result = db.exec(query);

  if (result.length > 0 && result[0].values) {
    for (const [key, value, size] of result[0].values) {
      try {
        const data = JSON.parse(value.toString());
        const composerId = key.replace('composerData:', '');

        // Extract workspace information
        const workspaceInfo = extractWorkspaceInfo(data.conversation);

        const conversation = {
          composerId,
          name: data.name || 'Untitled Conversation',
          createdAt: data.createdAt,
          lastUpdatedAt: data.lastUpdatedAt,
          status: data.status || 'unknown',
          isAgentic: data.isAgentic || false,
          tokenCount: data.tokenCount || { inputTokens: 0, outputTokens: 0 },
          bubbles: extractBubbles(data.conversation),
          workspaces: workspaceInfo.workspaces,
          files: workspaceInfo.files,
          size: Math.round(size / 1024) // Size in KB
        };

        conversations.push(conversation);
      } catch (e) {
        console.error(`Failed to parse ${key}:`, e.message);
      }
    }
  }

  db.close();
  return conversations;
}

// API endpoint: Get global state info
app.get('/api/global-state', (req, res) => {
  try {
    const dbPath = detectGlobalStatePath();

    if (!dbPath) {
      return res.json({
        success: false,
        message: 'Global state database not found'
      });
    }

    const stats = fs.statSync(dbPath);

    res.json({
      success: true,
      path: dbPath,
      size: stats.size,
      sizeFormatted: `${(stats.size / 1024 / 1024).toFixed(2)} MB`
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// API endpoint: Get all composer conversations
app.get('/api/composer-conversations', async (req, res) => {
  try {
    const dbPath = detectGlobalStatePath();

    if (!dbPath) {
      return res.status(404).json({
        error: 'Global state database not found',
        hint: 'Make sure Cursor is installed and has been used'
      });
    }

    const conversations = await extractComposerConversations(dbPath);

    res.json({
      success: true,
      count: conversations.length,
      conversations
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// API endpoint: Get single conversation by ID
app.get('/api/composer-conversations/:composerId', async (req, res) => {
  try {
    const { composerId } = req.params;
    const dbPath = detectGlobalStatePath();

    if (!dbPath) {
      return res.status(404).json({ error: 'Global state database not found' });
    }

    const SQL = await initSqlJs();
    const buffer = fs.readFileSync(dbPath);
    const db = new SQL.Database(buffer);

    const query = `
      SELECT value
      FROM cursorDiskKV
      WHERE key = ?
    `;

    const result = db.exec(query, [`composerData:${composerId}`]);

    if (result.length === 0 || !result[0].values || result[0].values.length === 0) {
      db.close();
      return res.status(404).json({ error: 'Conversation not found' });
    }

    const data = JSON.parse(result[0].values[0][0].toString());
    const conversation = {
      composerId,
      name: data.name || 'Untitled Conversation',
      createdAt: data.createdAt,
      lastUpdatedAt: data.lastUpdatedAt,
      status: data.status || 'unknown',
      isAgentic: data.isAgentic || false,
      tokenCount: data.tokenCount || { inputTokens: 0, outputTokens: 0 },
      bubbles: extractBubbles(data.conversation)
    };

    db.close();
    res.json({ success: true, conversation });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// API endpoint: Get conversations grouped by workspace
app.get('/api/workspaces-with-conversations', async (req, res) => {
  try {
    const dbPath = detectGlobalStatePath();

    if (!dbPath) {
      return res.status(404).json({ error: 'Global state database not found' });
    }

    const conversations = await extractComposerConversations(dbPath);

    // Group conversations by workspace
    const workspaceMap = {};

    conversations.forEach(conv => {
      if (conv.workspaces && conv.workspaces.length > 0) {
        conv.workspaces.forEach(workspace => {
          if (!workspaceMap[workspace]) {
            workspaceMap[workspace] = {
              name: workspace,
              conversations: [],
              totalConversations: 0,
              totalMessages: 0,
              lastActivity: 0
            };
          }

          // Add conversation summary (not full bubbles to reduce size)
          workspaceMap[workspace].conversations.push({
            composerId: conv.composerId,
            name: conv.name,
            createdAt: conv.createdAt,
            lastUpdatedAt: conv.lastUpdatedAt,
            status: conv.status,
            isAgentic: conv.isAgentic,
            bubbleCount: conv.bubbles.length,
            tokenCount: conv.tokenCount,
            files: conv.files.slice(0, 5) // First 5 files
          });

          workspaceMap[workspace].totalConversations++;
          workspaceMap[workspace].totalMessages += conv.bubbles.length;
          workspaceMap[workspace].lastActivity = Math.max(
            workspaceMap[workspace].lastActivity,
            conv.lastUpdatedAt || conv.createdAt || 0
          );
        });
      }
    });

    // Add "Unknown" workspace for conversations without workspace info
    const unknownConvs = conversations.filter(c => !c.workspaces || c.workspaces.length === 0);
    if (unknownConvs.length > 0) {
      workspaceMap['Unknown'] = {
        name: 'Unknown',
        conversations: unknownConvs.map(conv => ({
          composerId: conv.composerId,
          name: conv.name,
          createdAt: conv.createdAt,
          lastUpdatedAt: conv.lastUpdatedAt,
          status: conv.status,
          isAgentic: conv.isAgentic,
          bubbleCount: conv.bubbles.length,
          tokenCount: conv.tokenCount,
          files: []
        })),
        totalConversations: unknownConvs.length,
        totalMessages: unknownConvs.reduce((sum, c) => sum + c.bubbles.length, 0),
        lastActivity: Math.max(...unknownConvs.map(c => c.lastUpdatedAt || c.createdAt || 0))
      };
    }

    // Convert to array and sort by last activity
    const workspaces = Object.values(workspaceMap)
      .sort((a, b) => b.lastActivity - a.lastActivity);

    res.json({
      success: true,
      count: workspaces.length,
      workspaces
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Function to find an available port
function findAvailablePort(startPort, maxAttempts = 10) {
  return new Promise((resolve, reject) => {
    let currentPort = startPort;
    let attempts = 0;

    const tryPort = () => {
      if (attempts >= maxAttempts) {
        reject(new Error(`Could not find available port after ${maxAttempts} attempts`));
        return;
      }

      const server = app.listen(currentPort)
        .on('listening', () => {
          resolve({ server, port: currentPort });
        })
        .on('error', (err) => {
          if (err.code === 'EADDRINUSE') {
            attempts++;
            currentPort++;
            console.log(`⚠️  Port ${currentPort - 1} is in use, trying port ${currentPort}...`);
            tryPort();
          } else {
            reject(err);
          }
        });
    };

    tryPort();
  });
}

// Start server with automatic port detection
findAvailablePort(PORT)
  .then(({ server, port }) => {
    console.log(`🚀 Cursor History Browser running at http://localhost:${port}`);
    console.log(`📁 Ready to browse workspace storage!`);

    if (port !== PORT) {
      console.log(`ℹ️  Note: Default port ${PORT} was in use, using port ${port} instead`);
    }
  })
  .catch((err) => {
    console.error('❌ Failed to start server:', err.message);
    process.exit(1);
  });
