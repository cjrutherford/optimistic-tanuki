# Signal House E2E Tests

End-to-end tests for the video streaming platform using Playwright.

## Repo Role

- validates end-to-end video platform behavior across frontend and backend services
- expects Docker-backed real services for its main workflow

## Release check for upload and playback

Use a fresh, isolated Compose project. This needs Docker Compose with support for `!override`, system Chrome, and FFmpeg with libx264. Run from the repository root with localhost port 8093 free. This test creates a synthetic account and uploads a generated clip. Use only the local stack.

```bash
export NX_DAEMON=false NX_ISOLATE_PLUGINS=false NX_NO_CLOUD=true
export E2E_IMAGE_TAG="video-journey-$$"
video_stack() {
  docker compose -p "$E2E_IMAGE_TAG" -f e2e/docker-compose.e2e-stack.yaml -f e2e/video-journey.yaml "$@"
}
video_stack up -d --build video-client
curl --retry-all-errors --retry 30 --retry-delay 1 -fsS -o /dev/null http://localhost:8093/api/videos/channels
pnpm nx run video-client-e2e:e2e:journey
pnpm nx run video-client-e2e:e2e:visibility
# Only in this disposable project. The recovery suite interrupts running containers.
SIGNAL_HOUSE_RECOVERY_PROJECT="$E2E_IMAGE_TAG" pnpm nx run video-client-e2e:e2e:recovery
# Uses the isolated Videos container to run the operator CLI against test reports.
SIGNAL_HOUSE_RECOVERY_PROJECT="$E2E_IMAGE_TAG" pnpm nx run video-client-e2e:e2e:operations
# After collecting results, discard only the disposable project created above.
video_stack down --volumes
```

The journey requires successful browser registration, cookie login, channel creation, upload, processing, automatic watch navigation, decoded playback, seeking, reload, anonymous viewing and exact view-count readback. It uses no mocks or conditional skips. The separate `e2e:playback` configuration supplies simulated HTTP responses for isolated player tests.

The visibility suite uses two fresh accounts and a guest. It verifies original and processed files, all HLS segments, listings, scheduling and owner-only changes through deletion.

The capacity case in the recovery suite requires the video-journey project name above. It uses the two-job test ceiling, pauses the worker and starts a temporary second Videos process using the project Compose files. It verifies admission, PostgreSQL lock contention, asset counts and playback. Keep the project isolated and run the suite serially.

The recovery suite pauses, stops and starts the video worker and videos service. Run it serially on an isolated local project with the generated name and the video journey overlay. It checks retry authorization, competing retries, automatic recovery, staging cleanup, upload limits and invalid input. The dropped-transfer test aborts one browser request and retries with the same file. It does not test byte-offset resume.

## Viewing and keyboard checks

The journey target also registers an independent viewer. At 375 pixels wide it checks the homepage, watch page, channel and history. It exercises subscriptions, owner analytics, history opt-in and clearing, and denied requests for another profile.

Run the following from the repository root with system Chrome, Playwright Firefox and WebKit, FFmpeg, and working H.264 codecs for each engine. Linux WebKit needs the GStreamer libav and video parser plugins. The playback suite serves a generated clip and the built browser app through Playwright request interception. It does not need Docker.

```bash
export NX_DAEMON=false NX_ISOLATE_PLUGINS=false NX_NO_CLOUD=true
pnpm nx build video-client --configuration=development
pnpm nx run video-client-e2e:e2e:playback
```

## Legacy suite

The following older configuration uses a different stack. It can skip downstream scenarios and cannot establish release acceptance.

### Quick Start

```bash
# Run all e2e tests with Docker
pnpm exec nx run video-client-e2e:e2e-docker
```

### Manual Steps

```bash
# Start backend services
pnpm exec nx run video-client-e2e:up

# Wait for services (45 seconds)
sleep 45

# Run tests
pnpm exec nx run video-client-e2e:e2e

# Stop services
pnpm exec nx run video-client-e2e:down
```

## Overview

This test suite validates the complete video platform workflow including:

1. Creating a channel
2. Posting/uploading a video
3. Updating a video
4. Writing comments on videos and channels
5. Following/subscribing to channels
6. Playing videos
7. UI navigation and components

## Test Architecture

- **Framework**: Playwright
- **Backend**: Real services via Docker Compose
- **Frontend**: video-client Angular app
- **Pattern**: Integration tests with real API calls

### Individual Tests

```bash
# Run specific test file
pnpm exec playwright test apps/video-client-e2e/src/video-platform.spec.ts

# Run with UI
pnpm exec playwright test apps/video-client-e2e/src/video-platform.spec.ts --ui

# Run in debug mode
pnpm exec playwright test apps/video-client-e2e/src/video-platform.spec.ts --debug
```

## Test Workflows

### 1. Channel Creation

- Creates a test channel via API
- Verifies channel page loads
- Checks channel header displays

### 2. Video Upload

- Creates mock video asset
- Posts video to channel
- Verifies video appears on channel

### 3. Video Update

- Updates video metadata (title, description)
- Verifies changes are reflected

### 4. Video Playback

- Navigates to watch page
- Loads video player
- Checks for HTML5 video element
- Displays video metadata

### 5. Comments

- Posts comment on video (via social API)
- Posts comment on channel (via social API)
- Tests social integration

### 6. Subscriptions

- Subscribes to channel via API
- Verifies subscribe button on UI
- Tests channel subscription flow

### 7. Video Interactions

- Like/unlike videos
- Share video links
- View tracking

## Test Data

Tests use timestamped data to avoid conflicts:

```typescript
const testChannel = {
  name: `E2E Test Channel ${Date.now()}`,
  description: 'E2E test channel',
};

const testVideo = {
  title: `E2E Test Video ${Date.now()}`,
  description: 'E2E test video',
};
```

## Services Required

The e2e tests require these backend services:

- PostgreSQL database
- Authentication service
- Profile service
- Permissions service
- Asset service
- Social service
- Videos service
- Gateway
- Video-client (frontend)

All services are orchestrated via Docker Compose.

## Configuration

### Playwright Config

- Base URL: `http://localhost:8086`
- Browsers: Chromium, Firefox, WebKit
- Timeout: 10-15 seconds for most operations
- Retries: Configured in playwright.config.ts

### Docker Compose

- File: `e2e/docker-compose.video-client-e2e.yaml`
- Port: 8086 (video-client)
- Gateway: 3000
- Videos service: 3016

## Troubleshooting

### Tests Fail with Timeout

```bash
# Increase wait time in global-setup.ts
# Or manually wait longer before running tests
sleep 60
pnpm exec nx run video-client-e2e:e2e
```

### Backend Services Not Starting

```bash
# Check logs
docker compose -f e2e/docker-compose.video-client-e2e.yaml logs

# Rebuild specific service
docker compose -f e2e/docker-compose.video-client-e2e.yaml up -d --build gateway
```

### Database Issues

```bash
# Clean up and restart
pnpm exec nx run video-client-e2e:down
docker volume prune
pnpm exec nx run video-client-e2e:up
```

### Port Conflicts

```bash
# Check if ports are in use
lsof -i :8086
lsof -i :3000

# Kill conflicting processes or change ports in docker-compose
```

## Test Reports

After running tests:

```bash
# View HTML report
pnpm exec playwright show-report

# Report location
dist/.playwright/apps/video-client-e2e/playwright-report
```

## CI/CD Integration

For continuous integration:

```bash
# Set BASE_URL for deployed app
BASE_URL=https://video.example.com pnpm exec nx run video-client-e2e:e2e

# Or use CI configuration
pnpm exec nx run video-client-e2e:e2e:ci
```

## Nx Commands

```bash
pnpm exec nx e2e video-client-e2e
pnpm exec nx run video-client-e2e:e2e-docker
```

## Development

### Adding New Tests

1. Create test in `src/` directory
2. Follow naming: `*.spec.ts`
3. Use existing patterns from `video-platform.spec.ts`
4. Group related tests with `test.describe()`
5. Use serial mode for dependent tests

### Best Practices

- Use `test.describe.configure({ mode: 'serial' })` for dependent tests
- Wait for API responses with timeouts
- Handle both success and error cases
- Use meaningful test data
- Add console.log for debugging
- Clean up test data when possible

## Known Limitations

1. **Asset Upload**: Uses mock base64 content (real video upload not tested)
2. **Authentication**: Uses test user IDs (no real login flow)
3. **Comments Display**: Tests API integration but not UI rendering
4. **Video Playback**: Tests player loading but not actual video streaming

## Future Enhancements

- [ ] Test real video file upload
- [ ] Add authentication flow tests
- [ ] Test comment UI rendering
- [ ] Test video quality selection
- [ ] Test playlist functionality
- [ ] Test search and filtering
- [ ] Add performance tests
- [ ] Add accessibility tests
