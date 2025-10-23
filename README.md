# Cursor History Browser

A Node.js web application to browse and visualize Cursor/VSCode workspace storage data.

## Features

- 📂 Scans workspace storage directories and reads workspace.json files
- 🌳 Organizes workspaces into a hierarchical tree structure
- 🔍 Groups MD5 hash folders by their actual workspace paths
- 🗄️ Queries SQLite databases (state.vscdb) for AI chat history and prompts
- 🎨 Beautiful, interactive web interface with filtering capabilities
- 📊 Visual display of database query results with JSON formatting
- 📅 **Timeline Visualization** for `aiService.generations` - displays AI interactions as a conversation timeline with:
  - **Full prompt text display** - Shows your actual questions/prompts to the AI
  - **Collapsible long prompts** - Automatically collapses prompts longer than 5 lines with "Show more" button
  - **Expand All / Collapse All** - Master button to expand or collapse all long prompts at once
  - **Smart prompt merging** - Automatically matches prompts with their corresponding generations
  - Color-coded generation types (Composer, Chat, Apply)
  - Relative timestamps ("2 hours ago")
  - Statistics breakdown by type
  - Hover effects and smooth animations
  - Prominent visual distinction for prompts vs descriptions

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
   - **Linux/macOS:** `http://localhost:3001`
   - **Windows:** `http://localhost:4001`

   **Note:** If the default port is already in use, the server will automatically find the next available port (e.g., 3002, 3003, or 4002, 4003) and display the actual URL in the console.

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
- `aiService.generations` - AI generation timeline (displayed as interactive timeline)
  - **Composer** (✏️) - Multi-file editing requests
  - **Chat** (💬) - AI chat interactions
  - **Apply** (✅) - Code application actions
- `workbench.panel.aichat.view.aichat.chatdata` - AI chat data

The `aiService.generations` data is automatically formatted as a beautiful conversation timeline with statistics, timestamps, and color-coded entries.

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

## Running with Docker

### Quick Start with Docker Compose

1. Edit `docker-compose.yml` and update the volume path to your workspace storage location:
```yaml
volumes:
  - /your/path/to/workspaceStorage:/workspace:ro
```

2. Start the container:
```bash
docker-compose up -d
```

3. Access the application at `http://localhost:3001`

4. Stop the container:
```bash
docker-compose down
```

### Manual Docker Build and Run

**Build the image:**
```bash
docker build -t cursor-history-browser .
```

**Run the container:**
```bash
docker run -d \
  --name cursor-history-browser \
  -p 3001:3001 \
  -v /mnt/h/temp/workspaceStorage:/workspace:ro \
  cursor-history-browser
```

**View logs:**
```bash
docker logs cursor-history-browser
```

**Stop and remove:**
```bash
docker stop cursor-history-browser
docker rm cursor-history-browser
```

### Docker Notes

- The container exposes port 3001
- Mount your workspace storage as a volume (read-only recommended)
- The application auto-detects the workspace path inside the container
- Health checks are configured to monitor container status
- Restart policy: `unless-stopped` (in docker-compose)

## Releases

### Download Pre-built Executables

The easiest way to get started is to download pre-built executables from the [Releases](../../releases) page:

1. Go to the [Releases](../../releases) page
2. Download the executable for your platform:
   - **Windows**: `cursor-history-browser-win.exe`
   - **Linux**: `cursor-history-browser-linux`
   - **macOS**: `cursor-history-browser-macos`
3. Run the executable directly (no installation required)

**All web interface files are bundled inside the executable - no additional files needed!**

### Building Standalone Executables

You can also build standalone executables yourself using `pkg`. These executables bundle Node.js and all dependencies, so they can run without requiring Node.js to be installed.

#### Build for all platforms:

```bash
npm run build
```

This creates standalone executables in the `dist/` folder:
- `cursor-history-browser-linux` (Linux x64)
- `cursor-history-browser-win.exe` (Windows x64)
- `cursor-history-browser-macos` (macOS x64)

See [BUILD.md](BUILD.md) for detailed build instructions.

### Automated Releases

This project uses GitHub Actions to automatically build and publish executables:

1. **Create a version tag:**
   ```bash
   git tag v1.0.0
   git push origin v1.0.0
   ```

2. **GitHub Actions automatically:**
   - Builds executables for all platforms
   - Creates a GitHub Release
   - Uploads executables as release assets

See [RELEASE.md](RELEASE.md) for detailed release instructions.

## License

MIT
