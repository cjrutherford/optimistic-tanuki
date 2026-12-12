# Signal House

`video-client` is the frontend for the workspace video platform. Its source lives under `apps/video-client/src/app` and it consumes the gateway plus video-oriented backend services.

## Local Development

Run it through the main repo stack:

```bash
pnpm run docker:dev
```

Primary local URL:

- `http://localhost:8086`

For direct Nx work:

```bash
pnpm exec nx serve video-client
```

## Repo Role

- browser frontend for the video product surface
- depends on the gateway plus video, asset, profile, and authentication flows
- included in the workspace deployment and e2e surface

## Nx Commands

```bash
pnpm exec nx serve video-client
pnpm exec nx build video-client
pnpm exec nx test video-client
```

## Features

### Authentication & User Management

- **Registration**: Create new accounts with email/password
- **Login**: Secure JWT-based authentication
- **Profile Management**: Create and manage multiple profiles
- **Session Management**: Automatic token storage and refresh

### Pages

#### Home Page (`/`)

- Displays recommended videos based on views and likes
- Shows trending videos from the last 7 days
- Responsive video grid layout
- Public access (no login required)

#### Watch Page (`/watch/:id`)

- Native video controls and inline playback. Focus the player and press K to play or pause, J or L to seek five seconds and M to toggle mute.
- A failed media request offers a retry. A buffering message appears while playback waits for data.
- Video metadata (views, date, likes)
- Like/unlike functionality
- Share video link (copy to clipboard)
- Signed-in viewers can subscribe to another creator’s channel
- View tracking (increments on play)
- Anyone may watch public and unlisted links. Only the owner may watch private videos.

#### Channel Page (`/channel/:id`)

- Channel header with banner and avatar
- Signed-in viewers can subscribe and unsubscribe. The server saves subscriptions per profile.
- Public videos appear in the grid. The owner also sees their unlisted and private videos.
- Channel description. The channel owner can see the subscriber count in Analytics.
- Public access

#### My Channel Page (`/my-channel`) - Protected

- Manage your own channel
- **Videos Tab**: View all your uploaded videos with upload button
- **Analytics Tab**: View channel statistics (total views, video count, subscribers)
- **Settings Tab**: Channel settings (coming soon)
- Create channel button if you don't have one

#### Upload Page (`/upload`) - Protected

- Video file upload (MP4, WebM, MOV up to 25 MiB and 10 minutes)
- Include visible captions in the video for speech and important sounds. The service does not generate captions or preserve separate subtitle tracks. A transcript can go in the description.
- Thumbnail upload (optional)
- Video metadata form (title, description)
- Channel selection
- Visibility settings (public/unlisted/private)
- Upload progress indicator
- Requires authentication

#### Profile Settings (`/profile`) - Protected

- View current profile
- Switch between profiles
- Profile avatar display
- Requires authentication

#### Watch History (`/history`) - Protected

- History is off by default. Turn it on to keep up to 20 distinct videos for the signed-in profile in this tab.
- Browser session storage holds video IDs and timestamps. The page checks current viewing access before showing titles and thumbnails.
- Turn history off to clear it. Opening a video starts playback from the beginning. History does not sync across devices.
- Requires authentication

#### Login Page (`/login`)

- Email/password login form
- Redirect to profile creation if needed
- Integration with auth-ui library

#### Register Page (`/register`)

- User registration form
- Email, password, name, and bio fields
- Automatic redirect to login after registration

### Navigation

#### App Bar (Top Navigation)

- Platform logo and title
- Theme toggle button (light/dark mode)
- Menu toggle for sidebar
- Responsive design

#### Sidebar Navigation (Collapsible)

**When Not Authenticated:**

- Home
- Login
- Register

**When Authenticated:**

- Home
- My Channel
- Upload
- History
- Profile
- Logout

### Components

All UI components follow the workspace theming patterns:

**From `@optimistic-tanuki/video-ui`:**

- `VideoPlayerComponent`: HTML5 video player with theme support
- `ChannelHeaderComponent`: Channel display with dynamic theme colors
- `VideoCardComponent`: Video thumbnail cards with theme-aware styling
- `VideoGridComponent`: Responsive grid layout

**From `@optimistic-tanuki/navigation-ui`:**

- `AppBarComponent`: Top navigation bar
- `NavSidebarComponent`: Collapsible sidebar menu

**From `@optimistic-tanuki/auth-ui`:**

- `LoginBlockComponent`: Login form
- `RegisterBlockComponent`: Registration form

### Services

#### VideoService

Handles all API calls to the video backend:

```typescript
// Video operations
getVideos(): Observable<VideoDto[]>
getVideo(id: string): Observable<VideoDto>
getRecommendedVideos(limit?: number): Observable<VideoDto[]>
getTrendingVideos(limit?: number): Observable<VideoDto[]>
getChannelVideos(channelId: string): Promise<VideoDto[]>
createVideo(video: CreateVideoDto): Observable<VideoDto>
incrementViewCount(videoId: string): Observable<void>
likeVideo(videoId: string): Observable<void>
unlikeVideo(videoId: string): Observable<void>

// Channel operations
getChannels(): Observable<ChannelDto[]>
getChannel(id: string): Observable<ChannelDto>
getUserChannels(userId: string): Observable<ChannelDto[]>
getMyChannels(): Promise<ChannelDto[]>
createChannel(channel: CreateChannelDto): Promise<ChannelDto>

// Subscription operations
subscribeToChannel(subscription: SubscribeDto): Observable<ChannelSubscriptionDto>
unsubscribeFromChannel(channelId: string, userId: string): Observable<void>
getUserSubscriptions(userId: string): Observable<ChannelSubscriptionDto[]>
getChannelSubscribers(channelId: string): Observable<ChannelSubscriptionDto[]>
```

#### AuthStateService

Manages authentication state and JWT tokens:

```typescript
login(loginRequest: LoginRequest): Promise<LoginResponse>
setToken(token: string): void
getToken(): string | null
logout(): void
isAuthenticated: boolean
getDecodedTokenValue(): DecodedToken | null
```

#### AuthenticationService

Handles user registration and account management:

```typescript
register(registerRequest: RegisterRequest): Observable<any>
confirmEmail(token: string): Observable<any>
forgotPassword(email: string): Observable<any>
resetPassword(token: string, newPassword: string): Observable<any>
```

#### ProfileService

Manages user profiles:

```typescript
getAllProfiles(): Promise<ProfileDto[]>
getProfileById(id: string): Promise<ProfileDto>
createProfile(profile: Partial<ProfileDto>): Promise<ProfileDto>
updateProfile(id: string, profile: Partial<ProfileDto>): Promise<ProfileDto>
selectProfile(profile: ProfileDto): void
getCurrentUserProfile(): ProfileDto | null
getCurrentUserProfiles(): ProfileDto[]
loadStoredProfile(): void
```

### Guards & Interceptors

#### AuthGuard

Protects routes that require authentication. Redirects to `/login` if not authenticated.

#### AuthInterceptor

Automatically adds JWT token to all HTTP requests in the `Authorization` header.

### Theme Integration

The video-client uses the `@optimistic-tanuki/theme-lib` with:

- **Default Palette**: "Sunset Vibes"
- **Theme Toggle**: Available in app bar
- **Dynamic Theming**: All video-ui components respond to theme changes
- **Persistent**: Theme preferences stored in localStorage

## Development

### Running Locally

```bash
pnpm exec nx serve video-client
pnpm exec nx build video-client --configuration=production
pnpm exec nx test video-client
pnpm exec nx lint video-client
```

The app will be available at `http://localhost:4200`

### API Proxy

The app uses a proxy configuration (`proxy.conf.json`) to forward API requests to the gateway:

```json
{
  "/api": {
    "target": "http://localhost:3000",
    "secure": false,
    "changeOrigin": true
  }
}
```

## Docker Deployment

### Build and Run

```bash
# Build the Docker image
docker build -t video-client -f apps/video-client/Dockerfile .

# Run the container
docker run -p 8089:4000 video-client

# Or use docker-compose
docker-compose up -d video-client
```

The app will be available at `http://localhost:8089`

### Environment Variables

- `PORT`: Server port (default: 4000)
- `NODE_ENV`: Environment mode (production/development)

## Architecture

### Server-Side Rendering (SSR)

The app uses Angular Universal for SSR:

- Faster initial page load
- Better SEO for public videos
- Social media preview support

### Routing

```
/                    → Home page (recommended videos)
/watch/:id           → Watch video page
/channel/:id         → Channel page
/upload              → Upload video page
```

### State Management

Currently using simple service-based state management:

- VideoService holds API logic
- Components manage local state
- Could be enhanced with NgRx or similar

## Integration

### Backend Services

The app integrates with:

1. **Gateway** (`http://localhost:3000/api`)

   - Routes all API requests
   - Handles authentication

2. **Videos Service** (via gateway)

   - Video CRUD operations
   - Channel management
   - Subscriptions
   - View tracking

3. **Asset Service** (via gateway)
   - Video file storage
   - Thumbnail storage
   - File streaming

## Future Enhancements

### Planned Features

- [ ] User authentication integration
- [ ] Search functionality
- [ ] Comments section (integrate with social service)
- [ ] Playlists
- [ ] Cross-device history and playback position, subject to consent and retention review
- [ ] Video editing (title, description, thumbnail)
- [ ] Analytics dashboard for creators
- [ ] Live streaming support
- [ ] Multiple quality options (360p, 720p, 1080p)

### Performance Optimizations

- [ ] Lazy loading for video grid
- [ ] Infinite scroll
- [ ] Image optimization
- [ ] Video preloading
- [ ] Service worker for offline support

## Testing

```bash
# Unit tests
pnpm exec nx test video-client

# E2E tests
pnpm exec nx e2e video-client-e2e

# Coverage
pnpm exec nx test video-client --coverage
```

## Contributing

When adding new features:

1. Follow Angular style guide
2. Use standalone components
3. Import from video-ui library when possible
4. Add TypeScript types
5. Write tests
6. Update this README

## Uploads and reporting

Each creator profile can store 2 GB of original uploads and custom thumbnails across all channels. Individual videos are limited to 25 MiB and ten minutes. Generated playback files are excluded. Space returns when stored assets are removed. Deleting a listing alone leaves its assets in storage. Signed-in viewers can report a video on its watch page. A reviewer can hide a video and revoke saved media links. A successful appeal restores the video privately. See the [launch gates and operator guide](../../docs/audits/evidence/2026-12-12-signal-house-operations/README.md).

## License

Part of the Optimistic Tanuki project.
