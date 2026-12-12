// Video Service Commands
export const VideoCommands = {
  FENCE_ACCOUNT_DELETION: 'videos.deletion.fence',
  ERASE_ACCOUNT_DELETION: 'videos.deletion.erase',
  READBACK_ACCOUNT_DELETION: 'videos.deletion.readback',
  OPEN_ACCOUNT_EXPORT_CAPTURE: 'video.export.open',
  READ_ACCOUNT_EXPORT_CAPTURE: 'video.export.read',
  RELEASE_ACCOUNT_EXPORT_CAPTURE: 'video.export.release',
  AUTHORIZE_MEDIA: 'video.authorize-media',
  // Video commands
  CREATE_VIDEO: 'create-video',
  FIND_ALL_VIDEOS: 'find-all-videos',
  FIND_ONE_VIDEO: 'find-one-video',
  UPDATE_VIDEO: 'update-video',
  DELETE_VIDEO: 'delete-video',
  FIND_VIDEOS_BY_CHANNEL: 'find-videos-by-channel',
  FIND_RECOMMENDED_VIDEOS: 'find-recommended-videos',
  FIND_TRENDING_VIDEOS: 'find-trending-videos',
  INCREMENT_VIEW_COUNT: 'increment-view-count',
  INCREMENT_LIKE_COUNT: 'increment-like-count',
  DECREMENT_LIKE_COUNT: 'decrement-like-count',
  MARK_VIDEO_PROCESSING: 'mark-video-processing',
  COMPLETE_VIDEO_PROCESSING: 'complete-video-processing',
  FAIL_VIDEO_PROCESSING: 'fail-video-processing',
  GET_VIDEO_PROCESSING_OVERVIEW: 'get-video-processing-overview',
  RETRY_VIDEO_PROCESSING: 'retry-video-processing',
  RETRY_FAILED_VIDEO_PROCESSING: 'retry-failed-video-processing',

  // Channel commands
  CREATE_CHANNEL: 'create-channel',
  FIND_ALL_CHANNELS: 'find-all-channels',
  FIND_ONE_CHANNEL: 'find-one-channel',
  FIND_CHANNEL_BY_SLUG_OR_ID: 'find-channel-by-slug-or-id',
  UPDATE_CHANNEL: 'update-channel',
  DELETE_CHANNEL: 'delete-channel',
  FIND_CHANNELS_BY_USER: 'find-channels-by-user',

  // Channel subscription commands
  SUBSCRIBE_TO_CHANNEL: 'subscribe-to-channel',
  UNSUBSCRIBE_FROM_CHANNEL: 'unsubscribe-from-channel',
  FIND_USER_SUBSCRIPTIONS: 'find-user-subscriptions',
  FIND_CHANNEL_SUBSCRIBERS: 'find-channel-subscribers',

  // Feed and scheduling commands
  GET_CHANNEL_FEED: 'get-channel-feed',
  GET_CHANNEL_SCHEDULE: 'get-channel-schedule',
  CREATE_PROGRAM_BLOCK: 'create-program-block',
  UPDATE_PROGRAM_BLOCK: 'update-program-block',
  DELETE_PROGRAM_BLOCK: 'delete-program-block',
  START_LIVE_SESSION: 'start-live-session',
  STOP_LIVE_SESSION: 'stop-live-session',

  // Video view commands
  RECORD_VIDEO_VIEW: 'record-video-view',
  FIND_VIDEO_VIEWS: 'find-video-views',
};

export const VIDEOS_ACCOUNT_EXPORT_CAPTURE_SOURCES = [
  'channel',
  'video',
  'channelSubscription',
  'videoView',
  'channelFeed',
  'programBlock',
  'liveSession',
] as const;
