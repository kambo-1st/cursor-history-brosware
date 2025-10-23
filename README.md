# Cursor History Browser

A Node.js web application to browse and visualize Cursor/VSCode workspace storage data.

## Features

- 📂 Scans workspace storage directories and reads workspace.json files
- 🌳 Organizes workspaces into a hierarchical tree structure
- 🔍 Groups MD5 hash folders by their actual workspace paths
- 🗄️ Queries SQLite databases (state.vscdb) for AI chat history and prompts
- 🎨 Beautiful, interactive web interface with filtering capabilities
- 📊 Visual display of database query results with JSON formatting

## Installation

```bash
npm install
```

## Usage

1. Start the server:
```bash
npm start
```

2. Open your browser and navigate to:
```
http://localhost:3001
```

3. Enter your workspace storage path:
   - Windows: `H:\temp\workspaceStorage`
   - WSL/Linux: `/mnt/h/temp/workspaceStorage`

4. Click "Scan Workspaces" to load the workspace tree

5. Use the interface to:
   - Browse workspaces organized by their paths
   - Filter workspaces using the search box
   - Query individual databases by clicking "Query DB" buttons
   - Query all databases at once with "Query All Databases"

## How It Works

### Workspace Storage Structure

VS Code/Cursor stores workspace data in directories named with MD5 hashes:
- Each workspace folder has a unique MD5 hash
- The hash is generated from: `MD5(workspace_path + inode/ctime)`
- Each contains:
  - `workspace.json` - Maps hash to actual folder path
  - `state.vscdb` - SQLite database with workspace state
  - Extension-specific subdirectories

### Database Queries

The application queries the following keys from `state.vscdb`:
- `aiService.prompts` - AI service prompts history
- `workbench.panel.aichat.view.aichat.chatdata` - AI chat data

You can modify these keys in the code to query other data.

## Project Structure

```
cursor-history-browser/
├── server.js           # Express server with API endpoints
├── public/
│   ├── index.html      # Main HTML interface
│   ├── style.css       # Styling
│   └── app.js          # Frontend JavaScript
├── package.json        # Dependencies
└── README.md          # This file
```

## API Endpoints

### POST /api/scan
Scans workspace storage directory and returns workspace tree structure.

**Request:**
```json
{
  "workspaceStoragePath": "H:\\temp\\workspaceStorage"
}
```

**Response:**
```json
{
  "success": true,
  "workspaces": { ... },
  "treeData": { ... },
  "scannedPath": "/mnt/h/temp/workspaceStorage"
}
```

### POST /api/query
Queries a single workspace database.

**Request:**
```json
{
  "dbPath": "/path/to/workspace/state.vscdb",
  "keys": ["aiService.prompts", "workbench.panel.aichat.view.aichat.chatdata"]
}
```

**Response:**
```json
{
  "results": [
    {
      "rowid": 1,
      "key": "aiService.prompts",
      "value": "..."
    }
  ]
}
```

### POST /api/query-all
Queries all workspace databases.

**Request:**
```json
{
  "workspaceStoragePath": "H:\\temp\\workspaceStorage",
  "keys": ["aiService.prompts", "workbench.panel.aichat.view.aichat.chatdata"]
}
```

**Response:**
```json
{
  "success": true,
  "results": {
    "md5hash1": {
      "workspace": "/path/to/workspace",
      "results": [ ... ]
    }
  }
}
```

## Technologies Used

- **Backend:** Node.js, Express
- **Database:** sql.js (JavaScript SQLite library)
- **Frontend:** Vanilla JavaScript, HTML5, CSS3
- **Styling:** Modern gradient design with responsive layout

## Development

To run in development mode with auto-reload:

```bash
npm run dev
```

## License

MIT
