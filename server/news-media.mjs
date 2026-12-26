export const NEWS_MEDIA_BUCKET = "faseg-news-media";
export const MAX_NEWS_MEDIA_BYTES = 100 * 1024 * 1024;

const mediaExtensions = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "video/mp4": "mp4",
  "video/webm": "webm",
  "video/quicktime": "mov",
};

export function newsMediaExtension(mimeType) {
  return mediaExtensions[mimeType] || null;
}

export function isSupportedNewsMedia(mimeType, size) {
  return Boolean(newsMediaExtension(mimeType))
    && Number.isFinite(size)
    && size > 0
    && size <= MAX_NEWS_MEDIA_BYTES;
}
