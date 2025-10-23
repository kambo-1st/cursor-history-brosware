# Release Guide

This guide explains how to create a new release of the Cursor History Browser.

## Quick Release Process

### 1. Prepare the Release

Ensure all changes are committed and tested:

```bash
# Make sure everything is committed
git status

# Run tests (if any)
npm test

# Test build locally
npm run build
```

### 2. Create Version Tag

Create and push a version tag following semantic versioning:

```bash
# Create a new tag (e.g., v1.0.0, v1.2.3, v2.0.0)
git tag v1.0.0

# Push the tag to GitHub
git push origin v1.0.0
```

### 3. Automatic Build & Release

GitHub Actions will automatically:
- ✅ Build executables for Linux, Windows, and macOS
- ✅ Create a GitHub Release
- ✅ Upload all executables as release assets
- ✅ Generate release notes

**Watch the progress:**
- Go to your GitHub repository → Actions tab
- You'll see the "Build and Release" workflow running
- Build takes approximately 5-10 minutes

### 4. Verify the Release

Once complete:
1. Go to your repository → Releases
2. Verify all three executables are attached:
   - `cursor-history-browser-linux`
   - `cursor-history-browser-win.exe`
   - `cursor-history-browser-macos`
3. Check that release notes are properly formatted

## Semantic Versioning

Follow [semantic versioning](https://semver.org/) (MAJOR.MINOR.PATCH):

- **MAJOR** (v2.0.0) - Breaking changes, incompatible API changes
- **MINOR** (v1.1.0) - New features, backwards compatible
- **PATCH** (v1.0.1) - Bug fixes, backwards compatible

### Examples

```bash
# First release
git tag v1.0.0

# Bug fix release
git tag v1.0.1

# New feature release
git tag v1.1.0

# Breaking changes release
git tag v2.0.0
```

## Release Workflow Details

The GitHub Actions workflow (`.github/workflows/release.yml`) performs these steps:

### Build Stage (Parallel)
1. **Linux Build** (ubuntu-latest)
   - Checkout code
   - Setup Node.js 18
   - Install dependencies
   - Build Linux executable
   - Upload artifact

2. **Windows Build** (windows-latest)
   - Same steps as Linux
   - Build Windows .exe

3. **macOS Build** (macos-latest)
   - Same steps as Linux
   - Build macOS executable

### Release Stage
1. Download all build artifacts
2. Create GitHub Release with tag name
3. Generate release notes
4. Upload all three executables as release assets

## Troubleshooting

### Build Failed

**Check the GitHub Actions logs:**
1. Go to Actions tab
2. Click on the failed workflow
3. Check which job failed
4. Read the error logs

**Common issues:**
- Missing dependencies → Run `npm install` locally
- Build script errors → Test with `npm run build` locally
- Node version mismatch → Ensure Node 18 compatibility

### Tag Already Exists

If you accidentally created a tag:

```bash
# Delete local tag
git tag -d v1.0.0

# Delete remote tag
git push origin :refs/tags/v1.0.0

# Create new tag
git tag v1.0.0
git push origin v1.0.0
```

### Need to Update a Release

GitHub doesn't allow updating release assets automatically. Options:

**Option 1: Create a new patch version**
```bash
git tag v1.0.1
git push origin v1.0.1
```

**Option 2: Manual update (not recommended)**
1. Delete the release on GitHub
2. Delete the tag locally and remotely
3. Create new tag with same version

## Pre-release and Draft Releases

### Pre-release

For beta or RC versions, use pre-release tags:

```bash
git tag v1.0.0-beta.1
git push origin v1.0.0-beta.1
```

To mark as pre-release, edit `.github/workflows/release.yml`:
```yaml
prerelease: true  # Change from false to true
```

### Draft Release

To create a draft release for review before publishing:

Edit `.github/workflows/release.yml`:
```yaml
draft: true  # Change from false to true
```

Draft releases won't be visible to users until you manually publish them on GitHub.

## Release Checklist

Before creating a release:

- [ ] All changes committed and pushed
- [ ] Tests passing (if applicable)
- [ ] Version number follows semantic versioning
- [ ] CHANGELOG updated (if you maintain one)
- [ ] README up to date
- [ ] Local build successful (`npm run build`)
- [ ] No pending issues that should be fixed first

After release is published:

- [ ] Verify all executables are downloadable
- [ ] Test at least one executable
- [ ] Check release notes are accurate
- [ ] Update documentation if needed
- [ ] Announce release (if applicable)

## Rollback

If you need to rollback a release:

1. **Create a new release** with the previous working version:
   ```bash
   git checkout <previous-commit>
   git tag v1.0.2
   git push origin v1.0.2
   ```

2. **Delete the problematic release** (optional):
   - Go to GitHub → Releases
   - Delete the problematic release
   - Users can still download the new fixed version

## Continuous Deployment Options

### Auto-release on every push to main

Edit `.github/workflows/release.yml`:
```yaml
on:
  push:
    branches:
      - main
```

### Auto-increment version

Consider using tools like:
- [semantic-release](https://github.com/semantic-release/semantic-release)
- [standard-version](https://github.com/conventional-changelog/standard-version)

## Resources

- [GitHub Actions Documentation](https://docs.github.com/en/actions)
- [Creating Releases](https://docs.github.com/en/repositories/releasing-projects-on-github/managing-releases-in-a-repository)
- [Semantic Versioning](https://semver.org/)
- [pkg Documentation](https://github.com/vercel/pkg)

## Support

For issues with the release process:
1. Check GitHub Actions logs
2. Verify your repository settings (Actions enabled, write permissions)
3. Test the build locally with `npm run build`
4. Check that all required files exist (server.js, public/, package.json)
