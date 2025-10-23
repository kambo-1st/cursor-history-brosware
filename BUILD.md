# Building Standalone Executables

This guide explains how to build standalone executables for the Cursor History Browser.

## Prerequisites

- Node.js 18+ installed
- npm installed
- All dependencies installed (`npm install`)

## Quick Start

### Build for all platforms at once:

```bash
npm run build
```

This will create three executables in the `dist/` folder:
- `cursor-history-browser-linux` (Linux x64)
- `cursor-history-browser-win.exe` (Windows x64)
- `cursor-history-browser-macos` (macOS x64)

## Platform-Specific Builds

### Linux (x64)

```bash
npm run build:linux
```

Output: `dist/cursor-history-browser-linux`

**To run:**
```bash
chmod +x dist/cursor-history-browser-linux
./dist/cursor-history-browser-linux
```

### Windows (x64)

```bash
npm run build:win
```

Output: `dist/cursor-history-browser-win.exe`

**To run:**
```cmd
dist\cursor-history-browser-win.exe
```

### macOS (x64)

```bash
npm run build:macos
```

Output: `dist/cursor-history-browser-macos`

**To run:**
```bash
chmod +x dist/cursor-history-browser-macos
./dist/cursor-history-browser-macos
```

## What Gets Bundled

The `pkg` tool bundles the following into the executable:

1. **Node.js runtime** - No need to install Node.js separately
2. **All npm dependencies** - express, sql.js, cors
3. **Server code** - server.js
4. **Frontend assets** - All files in `public/` folder
5. **SQL.js WebAssembly** - Required for SQLite database access

## Build Configuration

The build is configured in `package.json`:

```json
{
  "bin": "server.js",
  "pkg": {
    "assets": [
      "public/**/*",
      "node_modules/sql.js/dist/*.wasm"
    ],
    "outputPath": "dist"
  }
}
```

### Build Targets

The default builds target Node.js 18 for x64 architecture:
- `node18-linux-x64`
- `node18-win-x64`
- `node18-macos-x64`

### Customizing Targets

You can modify the targets in `package.json` scripts. Available targets:
- **Platforms:** linux, win, macos
- **Architectures:** x64, arm64
- **Node versions:** node14, node16, node18, node20

Example for ARM64 Linux:
```json
"build:linux-arm": "pkg . --targets node18-linux-arm64 --output dist/cursor-history-browser-linux-arm64"
```

## Distribution

### File Sizes

Typical executable sizes:
- Linux: ~50-60 MB
- Windows: ~55-65 MB
- macOS: ~55-65 MB

### Distribution Checklist

When distributing the executables:

1. ✅ Test the executable on the target platform
2. ✅ Include README or usage instructions
3. ✅ Verify auto-detection works for typical Cursor installations
4. ✅ Note that the executable needs network access (binds to port 3001)
5. ✅ Mention that a browser is required to access the web interface

### Licensing

Ensure all bundled dependencies comply with their licenses:
- express: MIT
- sql.js: MIT
- cors: MIT

## Troubleshooting

### Build fails with "Cannot find module"

Ensure all dependencies are installed:
```bash
npm install
```

### Executable won't run on target platform

Check that you're using the correct target platform:
- Built on Windows → Works on any Windows x64
- Built on Linux → Works on any Linux x64
- Built on macOS → May need code signing for distribution

### Missing assets in executable

If web assets are missing, verify the `pkg.assets` configuration in `package.json` includes the correct paths.

### SQL.js WASM file not found

Make sure the pkg configuration includes:
```json
"assets": [
  "node_modules/sql.js/dist/*.wasm"
]
```

## Advanced Usage

### Custom Build Script

Create a custom build script for specific needs:

```bash
# Build for Linux ARM64
npx pkg . --targets node18-linux-arm64 --output dist/cursor-history-browser-linux-arm64

# Build with compression
npx pkg . --targets node18-linux-x64 --output dist/cursor-history-browser-linux --compress Brotli

# Build with different Node version
npx pkg . --targets node20-linux-x64 --output dist/cursor-history-browser-linux-node20
```

### Debugging Builds

Enable verbose output:
```bash
npx pkg . --targets node18-linux-x64 --output dist/test --debug
```

## CI/CD Integration

### Automatic Releases with GitHub Actions

This project includes a GitHub Actions workflow that automatically builds and publishes executables when you create a new version tag.

**To create a new release:**

1. **Commit your changes:**
   ```bash
   git add .
   git commit -m "Your commit message"
   ```

2. **Create and push a version tag:**
   ```bash
   git tag v1.0.0
   git push origin v1.0.0
   ```

3. **GitHub Actions will automatically:**
   - Build executables for Linux, Windows, and macOS
   - Create a GitHub Release with the tag name
   - Upload all three executables as release assets
   - Include installation instructions in the release notes

**Tag naming convention:**
- Use semantic versioning: `v1.0.0`, `v1.2.3`, `v2.0.0`
- The workflow triggers on tags matching `v*.*.*`

**View your releases:**
- Go to your GitHub repository → Releases tab
- Users can download executables directly from the release page

### Workflow Details

The workflow is defined in `.github/workflows/release.yml` and includes:

1. **Build job** - Runs on all three platforms in parallel:
   - Ubuntu (builds Linux executable)
   - Windows (builds Windows executable)
   - macOS (builds macOS executable)

2. **Release job** - Creates GitHub release with:
   - Automatic release notes
   - All three executables attached
   - Installation instructions
   - Feature highlights

### Manual CI/CD Example

If you want to build on every push (not just tags):

```yaml
name: Build Executables

on: [push]

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '18'
      - run: npm install
      - run: npm run build
      - uses: actions/upload-artifact@v4
        with:
          name: executables
          path: dist/
```

## Resources

- [pkg Documentation](https://github.com/vercel/pkg)
- [Node.js Binary Compatibility](https://nodejs.org/en/download/)
- [SQLite WASM](https://github.com/sql-js/sql.js)
