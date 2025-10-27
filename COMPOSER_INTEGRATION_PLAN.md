# Composer Conversations Integration Plan

## Analysis Summary

### Current Application Architecture

**Backend (`server.js`)**:
- Express.js server serving static files
- Endpoint: `POST /api/scan` - Scans workspace storage directories
- Endpoint: `POST /api/query` - Queries workspace-specific SQLite databases (`state.vscdb`)
- Endpoint: `POST /api/query-all` - Queries all workspace databases
- Endpoint: `GET /api/detect-path` - Auto-detects Cursor installation path
- Uses `sql.js` to read SQLite databases
- Currently queries: `aiService.prompts`, `aiService.generations`, `workbench.panel.aichat.view.aichat.chatdata`

**Frontend (`public/app.js` + `index.html`)**:
- Workspace tree display with search/filter
- Timeline visualization for `aiService.generations`
- Shows user prompts merged with AI generations
- Export to HTML functionality

### New Discovery: Global State Database

**Location**: `/path/to/Cursor/User/globalStorage/state.vscdb`

**Key Tables**:
1. **`ItemTable`** - Standard VSCode global state (154 keys)
2. **`cursorDiskKV`** - **Cursor-specific data (3,588 keys!)** ⭐

**Critical Finding**: `cursorDiskKV` table contains:

#### 1. Composer Conversations (`composerData:*`)
- **Format**: `composerData:<UUID>` (e.g., `composerData:8d93ee17-0ef0-43d3-a042-2251963a9c14`)
- **Size**: Up to 7+ MB per conversation!
- **Count**: Hundreds of conversations stored

**Data Structure**:
```json
{
  "_v": 1,
  "composerId": "UUID",
  "richText": "JSON string with Lexical editor format",
  "text": "Plain text version of prompt",
  "conversation": [
    {
      "_v": 1,
      "type": 1,  // 1 = USER, 2 = ASSISTANT
      "bubbleId": "UUID",
      "richText": "User's prompt in Lexical format",
      "text": "User's prompt text",
      "response": "AI's FULL RESPONSE TEXT!",
      "suggestedCodeBlocks": [
        {
          "filePath": "path/to/file.js",
          "code": "actual code content",
          "language": "javascript"
        }
      ],
      "relevantFiles": ["file1.js", "file2.js"],
      "contextPieces": [...],
      "tokenCount": {"inputTokens": 0, "outputTokens": 0}
    }
  ],
  "status": "completed",
  "createdAt": 1716631966000,
  "lastUpdatedAt": 1716633232000,
  "tokenCount": {"inputTokens": 5000, "outputTokens": 3000},
  "isAgentic": true,
  "name": "Optional conversation name"
}
```

#### 2. Message Request Contexts (`messageRequestContext:*`)
- Request/response contexts for chat messages
- Typically 20-22 KB each

---

## Integration Strategy

### Goal
Add a new feature to view **full Composer conversations** with complete AI responses from the global state database.

### Approach Options

#### **Option 1: Separate Global View (Recommended)**
- Add a new "Global Conversations" section
- Shows ALL Composer conversations across all workspaces
- Includes full AI responses and code blocks
- Chronologically sorted with search/filter

**Pros**:
- Clear separation of concerns
- Easy to understand (global vs workspace-specific)
- Can show conversations that span multiple workspaces

**Cons**:
- Need to detect global state path separately

#### **Option 2: Integrated View**
- Show global conversations alongside workspace-specific data
- Try to match Composer IDs with workspace generations

**Pros**:
- Single unified view
- Can correlate workspace activity with conversations

**Cons**:
- More complex UI
- Harder to understand data relationships

---

## Implementation Plan

### Phase 1: Backend - Global State Support

#### 1.1 Add Global State Path Detection

```javascript
// Add to /api/detect-path endpoint
function detectGlobalStatePath() {
  const homeDir = os.homedir();
  const platform = process.platform;

  const paths = {
    win32: path.join(homeDir, 'AppData', 'Roaming', 'Cursor', 'User', 'globalStorage'),
    linux: path.join(homeDir, '.config', 'Cursor', 'User', 'globalStorage'),
    darwin: path.join(homeDir, 'Library', 'Application Support', 'Cursor', 'User', 'globalStorage')
  };

  const globalPath = paths[platform];
  const dbPath = path.join(globalPath, 'state.vscdb');

  return fs.existsSync(dbPath) ? dbPath : null;
}
```

#### 1.2 Create Composer Conversation Extractor

```javascript
async function extractComposerConversations(globalDbPath) {
  const SQL = await initSqlJs();
  const buffer = fs.readFileSync(globalDbPath);
  const db = new SQL.Database(buffer);

  // Get all composerData keys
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

        // Extract readable conversation
        const conversation = {
          composerId,
          name: data.name || 'Untitled',
          createdAt: data.createdAt,
          lastUpdatedAt: data.lastUpdatedAt,
          status: data.status,
          isAgentic: data.isAgentic,
          tokenCount: data.tokenCount,
          bubbles: extractBubbles(data.conversation)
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

function extractBubbles(conversation) {
  if (!Array.isArray(conversation)) return [];

  return conversation.map((bubble, index) => {
    const result = {
      bubbleNumber: index + 1,
      type: bubble.type === 1 ? 'USER' : 'ASSISTANT',
      bubbleId: bubble.bubbleId,
      userMessage: '',
      assistantResponse: '',
      codeBlocks: []
    };

    // Extract user message from richText
    if (bubble.richText) {
      try {
        const richTextData = JSON.parse(bubble.richText);
        result.userMessage = extractTextFromLexical(richTextData.root);
      } catch (e) {}
    }

    // Extract assistant response
    if (bubble.response) {
      result.assistantResponse = bubble.response;
    }

    // Extract code blocks
    if (bubble.suggestedCodeBlocks) {
      result.codeBlocks = bubble.suggestedCodeBlocks.map(block => ({
        filePath: block.filePath,
        code: block.code,
        language: block.language
      }));
    }

    // Extract thinking blocks
    if (bubble.allThinkingBlocks) {
      result.thinkingBlocks = bubble.allThinkingBlocks;
    }

    return result;
  });
}

function extractTextFromLexical(node) {
  if (!node) return '';
  if (node.text) return node.text;
  if (node.children) {
    return node.children.map(extractTextFromLexical).join('');
  }
  return '';
}
```

#### 1.3 Add New API Endpoints

```javascript
// Get global state info
app.get('/api/global-state', (req, res) => {
  const dbPath = detectGlobalStatePath();

  if (!dbPath) {
    return res.json({ success: false, message: 'Global state not found' });
  }

  res.json({
    success: true,
    path: dbPath,
    size: fs.statSync(dbPath).size
  });
});

// Get all composer conversations
app.get('/api/composer-conversations', async (req, res) => {
  try {
    const dbPath = detectGlobalStatePath();

    if (!dbPath) {
      return res.status(404).json({ error: 'Global state database not found' });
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

// Get single conversation by ID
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
      name: data.name || 'Untitled',
      createdAt: data.createdAt,
      lastUpdatedAt: data.lastUpdatedAt,
      status: data.status,
      isAgentic: data.isAgentic,
      tokenCount: data.tokenCount,
      bubbles: extractBubbles(data.conversation)
    };

    db.close();
    res.json({ success: true, conversation });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});
```

### Phase 2: Frontend - UI Components

#### 2.1 Add Global Conversations Tab

```html
<!-- Add to index.html -->
<div class="tabs">
  <button class="tab active" data-tab="workspaces">Workspaces</button>
  <button class="tab" data-tab="conversations">Composer Conversations</button>
</div>

<div id="workspaces-tab" class="tab-content active">
  <!-- Existing workspace content -->
</div>

<div id="conversations-tab" class="tab-content">
  <div class="conversations-header">
    <h2>Composer Conversations</h2>
    <button id="load-conversations-btn" class="btn">📂 Load Conversations</button>
  </div>

  <div class="conversations-stats"></div>
  <div class="conversations-filter">
    <input type="text" id="conversation-search" placeholder="Search conversations...">
    <select id="conversation-filter-status">
      <option value="all">All Statuses</option>
      <option value="completed">Completed</option>
      <option value="pending">Pending</option>
    </select>
  </div>

  <div id="conversations-list"></div>
</div>
```

#### 2.2 Conversation Display Component

```javascript
function displayConversation(conversation) {
  return `
    <div class="conversation-card" data-composer-id="${conversation.composerId}">
      <div class="conversation-header">
        <div class="conversation-title">
          <h3>${escapeHtml(conversation.name)}</h3>
          <span class="conversation-id">${conversation.composerId.substring(0, 8)}</span>
        </div>
        <div class="conversation-meta">
          <span class="conversation-date">${formatDate(conversation.createdAt)}</span>
          <span class="conversation-status status-${conversation.status}">${conversation.status}</span>
          ${conversation.isAgentic ? '<span class="agentic-badge">Agentic</span>' : ''}
        </div>
      </div>

      <div class="conversation-stats">
        <span>💬 ${conversation.bubbles.length} messages</span>
        <span>🔢 ${conversation.tokenCount.inputTokens + conversation.tokenCount.outputTokens} tokens</span>
      </div>

      <div class="conversation-preview">
        ${conversation.bubbles[0]?.userMessage?.substring(0, 150) || 'No content'}...
      </div>

      <button class="expand-conversation-btn" data-composer-id="${conversation.composerId}">
        👁️ View Full Conversation
      </button>
    </div>
  `;
}

function displayFullConversation(conversation) {
  const bubblesHtml = conversation.bubbles.map((bubble, index) => {
    if (bubble.type === 'USER') {
      return `
        <div class="bubble user-bubble">
          <div class="bubble-header">
            <span class="bubble-type">👤 USER</span>
            <span class="bubble-number">#${bubble.bubbleNumber}</span>
          </div>
          <div class="bubble-content">
            <pre>${escapeHtml(bubble.userMessage)}</pre>
          </div>
        </div>
      `;
    } else {
      return `
        <div class="bubble assistant-bubble">
          <div class="bubble-header">
            <span class="bubble-type">🤖 ASSISTANT</span>
            <span class="bubble-number">#${bubble.bubbleNumber}</span>
          </div>
          <div class="bubble-content">
            <div class="response-text">
              ${formatMarkdown(bubble.assistantResponse)}
            </div>
            ${bubble.codeBlocks.length > 0 ? `
              <div class="code-blocks">
                <h4>📝 Code Changes (${bubble.codeBlocks.length})</h4>
                ${bubble.codeBlocks.map(block => `
                  <div class="code-block">
                    <div class="code-block-header">
                      <span class="file-path">${block.filePath}</span>
                      <span class="language">${block.language}</span>
                    </div>
                    <pre><code class="language-${block.language}">${escapeHtml(block.code)}</code></pre>
                  </div>
                `).join('')}
              </div>
            ` : ''}
          </div>
        </div>
      `;
    }
  }).join('');

  return `
    <div class="full-conversation">
      <div class="conversation-full-header">
        <h2>${escapeHtml(conversation.name)}</h2>
        <button class="close-btn">✕</button>
      </div>
      <div class="conversation-bubbles">
        ${bubblesHtml}
      </div>
    </div>
  `;
}
```

### Phase 3: Styling

```css
/* Conversations Tab */
.tabs {
  display: flex;
  gap: 10px;
  margin-bottom: 20px;
  border-bottom: 1px solid #e5e5e5;
}

.tab {
  padding: 10px 20px;
  background: none;
  border: none;
  border-bottom: 2px solid transparent;
  cursor: pointer;
  font-size: 14px;
  color: #737373;
  transition: all 0.2s;
}

.tab.active {
  color: #171717;
  border-bottom-color: #171717;
}

.tab-content {
  display: none;
}

.tab-content.active {
  display: block;
}

/* Conversation Card */
.conversation-card {
  background: white;
  border: 1px solid #e5e5e5;
  border-radius: 8px;
  padding: 20px;
  margin-bottom: 15px;
  transition: all 0.2s;
}

.conversation-card:hover {
  border-color: #171717;
  box-shadow: 0 2px 8px rgba(0,0,0,0.05);
}

.conversation-title {
  display: flex;
  align-items: center;
  gap: 10px;
}

.conversation-id {
  font-family: monospace;
  font-size: 12px;
  color: #737373;
  background: #f5f5f5;
  padding: 2px 8px;
  border-radius: 4px;
}

/* Bubbles */
.bubble {
  margin-bottom: 20px;
  padding: 15px;
  border-radius: 8px;
}

.user-bubble {
  background: #f5f5f5;
  border-left: 3px solid #171717;
}

.assistant-bubble {
  background: white;
  border: 1px solid #e5e5e5;
  border-left: 3px solid #737373;
}

.code-blocks {
  margin-top: 15px;
}

.code-block {
  background: #fafafa;
  border: 1px solid #e5e5e5;
  border-radius: 6px;
  margin-bottom: 10px;
  overflow: hidden;
}

.code-block-header {
  background: #f5f5f5;
  padding: 8px 12px;
  display: flex;
  justify-content: space-between;
  border-bottom: 1px solid #e5e5e5;
}

.code-block pre {
  margin: 0;
  padding: 15px;
  overflow-x: auto;
}
```

---

## Benefits of This Approach

1. **Complete AI Responses**: Access full LLM responses, not just summaries
2. **Code Visibility**: See all code blocks and changes suggested by AI
3. **Context Understanding**: View conversation with all context, files, and thinking blocks
4. **Search & Filter**: Find specific conversations quickly
5. **Export Capability**: Can export full conversations with responses
6. **Token Tracking**: See exact token usage per conversation

---

## Next Steps

1. ✅ Create this implementation plan
2. ⏳ Update `server.js` with new endpoints
3. ⏳ Update frontend UI with conversations tab
4. ⏳ Add styling for conversation display
5. ⏳ Test with real global state database
6. ⏳ Add export functionality for conversations
