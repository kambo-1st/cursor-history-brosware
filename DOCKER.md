# Docker Deployment Guide

This guide explains how to run the Cursor History Browser in a Docker container.

## Prerequisites

- Docker installed ([Get Docker](https://docs.docker.com/get-docker/))
- Docker Compose installed (usually included with Docker Desktop)

## Quick Start

### Using Docker Compose (Recommended)

1. **Edit the volume path** in `docker-compose.yml`:
```yaml
volumes:
  - /your/path/to/workspaceStorage:/workspace:ro
```

2. **Start the container:**
```bash
docker-compose up -d
```

3. **Access the application:**
   Open your browser to `http://localhost:3001`

4. **View logs:**
```bash
docker-compose logs -f
```

5. **Stop the container:**
```bash
docker-compose down
```

## Manual Docker Commands

### Build the Image

```bash
docker build -t cursor-history-browser .
```

### Run the Container

**Linux/macOS:**
```bash
docker run -d \
  --name cursor-history-browser \
  -p 3001:3001 \
  -v ~/.config/Cursor/User/workspaceStorage:/workspace:ro \
  --restart unless-stopped \
  cursor-history-browser
```

**Windows (PowerShell):**
```powershell
docker run -d `
  --name cursor-history-browser `
  -p 3001:3001 `
  -v C:\Users\YourUser\AppData\Roaming\Cursor\User\workspaceStorage:/workspace:ro `
  --restart unless-stopped `
  cursor-history-browser
```

**WSL:**
```bash
docker run -d \
  --name cursor-history-browser \
  -p 3001:3001 \
  -v /mnt/c/Users/YourUser/AppData/Roaming/Cursor/User/workspaceStorage:/workspace:ro \
  --restart unless-stopped \
  cursor-history-browser
```

### Container Management

**View logs:**
```bash
docker logs cursor-history-browser
docker logs -f cursor-history-browser  # Follow logs in real-time
```

**Check status:**
```bash
docker ps
```

**Restart container:**
```bash
docker restart cursor-history-browser
```

**Stop container:**
```bash
docker stop cursor-history-browser
```

**Remove container:**
```bash
docker rm cursor-history-browser
```

**Remove image:**
```bash
docker rmi cursor-history-browser
```

## Configuration

### Port Mapping

By default, the container exposes port 3001. To use a different port:

```bash
docker run -d \
  --name cursor-history-browser \
  -p 8080:3001 \  # Map host port 8080 to container port 3001
  -v /path/to/workspaceStorage:/workspace:ro \
  cursor-history-browser
```

Then access at `http://localhost:8080`

### Volume Mounting

The workspace storage path should be mounted as read-only (`:ro`) for safety:

```bash
-v /host/path:/workspace:ro
```

**Important:** The container will auto-detect databases in `/workspace`.

### Environment Variables

Set environment variables with `-e`:

```bash
docker run -d \
  --name cursor-history-browser \
  -p 3001:3001 \
  -e NODE_ENV=production \
  -v /path/to/workspaceStorage:/workspace:ro \
  cursor-history-browser
```

## Health Checks

The Docker image includes health checks to monitor container status:

```bash
# Check health status
docker inspect --format='{{.State.Health.Status}}' cursor-history-browser
```

Health check runs every 30 seconds and verifies the application responds on port 3001.

## Troubleshooting

### Container won't start

**Check logs:**
```bash
docker logs cursor-history-browser
```

**Common issues:**
- Port 3001 already in use on host
- Volume path doesn't exist
- Insufficient permissions to read workspace storage

### Can't access the application

1. **Verify container is running:**
```bash
docker ps
```

2. **Check port mapping:**
```bash
docker port cursor-history-browser
```

3. **Test from inside container:**
```bash
docker exec cursor-history-browser wget -qO- http://localhost:3001
```

### Database not found

**Verify volume mount:**
```bash
docker exec cursor-history-browser ls -la /workspace
```

The workspace storage files should be visible.

### Permission denied errors

Ensure the mounted volume has read permissions:
```bash
# On host
chmod -R +r /path/to/workspaceStorage
```

## Advanced Usage

### Custom Network

Create a custom network for the container:

```bash
docker network create cursor-network
docker run -d \
  --name cursor-history-browser \
  --network cursor-network \
  -p 3001:3001 \
  -v /path/to/workspaceStorage:/workspace:ro \
  cursor-history-browser
```

### Resource Limits

Limit CPU and memory usage:

```bash
docker run -d \
  --name cursor-history-browser \
  -p 3001:3001 \
  -v /path/to/workspaceStorage:/workspace:ro \
  --memory="512m" \
  --cpus="1.0" \
  cursor-history-browser
```

### Multi-platform Build

Build for multiple architectures:

```bash
docker buildx build \
  --platform linux/amd64,linux/arm64 \
  -t cursor-history-browser:latest \
  --push \
  .
```

## Docker Compose Advanced

### Custom `docker-compose.yml`

```yaml
version: '3.8'

services:
  cursor-history-browser:
    build:
      context: .
      dockerfile: Dockerfile
    container_name: cursor-history-browser
    ports:
      - "3001:3001"
    volumes:
      # Linux/macOS
      - ~/.config/Cursor/User/workspaceStorage:/workspace:ro
      # Windows (uncomment and adjust)
      # - C:\Users\YourUser\AppData\Roaming\Cursor\User\workspaceStorage:/workspace:ro
    environment:
      - NODE_ENV=production
    restart: unless-stopped
    healthcheck:
      test: ["CMD", "wget", "--quiet", "--tries=1", "--spider", "http://localhost:3001"]
      interval: 30s
      timeout: 10s
      retries: 3
      start_period: 5s
    logging:
      driver: "json-file"
      options:
        max-size: "10m"
        max-file: "3"
```

### Using Pre-built Image

If the image is available on Docker Hub or a registry:

```yaml
version: '3.8'

services:
  cursor-history-browser:
    image: your-registry/cursor-history-browser:latest
    ports:
      - "3001:3001"
    volumes:
      - /path/to/workspaceStorage:/workspace:ro
    restart: unless-stopped
```

## Production Deployment

### Behind a Reverse Proxy (Nginx)

```nginx
server {
    listen 80;
    server_name cursor-history.yourdomain.com;

    location / {
        proxy_pass http://localhost:3001;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_cache_bypass $http_upgrade;
    }
}
```

### With SSL (Traefik)

```yaml
version: '3.8'

services:
  cursor-history-browser:
    image: cursor-history-browser
    labels:
      - "traefik.enable=true"
      - "traefik.http.routers.cursor.rule=Host(`cursor.yourdomain.com`)"
      - "traefik.http.routers.cursor.tls=true"
      - "traefik.http.routers.cursor.tls.certresolver=letsencrypt"
    volumes:
      - /path/to/workspaceStorage:/workspace:ro
```

## Image Details

**Base Image:** `node:18-alpine`
- Lightweight Alpine Linux base
- Node.js 18 LTS included
- Small image size (~150-200MB)

**Exposed Ports:**
- 3001 (HTTP)

**Volumes:**
- `/workspace` - Mount your workspace storage here

**Health Check:**
- Endpoint: `http://localhost:3001`
- Interval: 30s
- Timeout: 3s
- Retries: 3

## Security Best Practices

1. **Read-only volume mounts:**
   ```bash
   -v /path:/workspace:ro
   ```

2. **Run as non-root user** (add to Dockerfile):
   ```dockerfile
   USER node
   ```

3. **Limit container capabilities:**
   ```bash
   docker run --cap-drop=ALL ...
   ```

4. **Use specific version tags:**
   ```yaml
   image: cursor-history-browser:1.0.0
   ```

## FAQ

**Q: Can I run multiple instances?**
A: Yes, use different ports and container names:
```bash
docker run -d --name cursor-1 -p 3001:3001 ...
docker run -d --name cursor-2 -p 3002:3001 ...
```

**Q: How do I update to a new version?**
```bash
docker-compose down
docker-compose pull
docker-compose up -d
```

**Q: Can I access from another machine?**
A: Yes, expose on all interfaces:
```bash
-p 0.0.0.0:3001:3001
```

**Q: How do I backup the data?**
A: The container is stateless. Just backup your workspace storage directory.

## Support

For issues with Docker deployment, check:
- Container logs: `docker logs cursor-history-browser`
- Docker health: `docker inspect cursor-history-browser`
- Application endpoint: `curl http://localhost:3001`
