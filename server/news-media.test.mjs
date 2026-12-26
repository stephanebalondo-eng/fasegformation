import assert from "node:assert/strict";
import test from "node:test";
import {
  isSupportedNewsMedia,
  MAX_NEWS_MEDIA_BYTES,
  newsMediaExtension,
} from "./news-media.mjs";

test("supports professional news photo and video formats", () => {
  assert.equal(newsMediaExtension("image/jpeg"), "jpg");
  assert.equal(newsMediaExtension("image/gif"), "gif");
  assert.equal(newsMediaExtension("video/mp4"), "mp4");
  assert.equal(newsMediaExtension("video/quicktime"), "mov");
  assert.equal(isSupportedNewsMedia("image/png", 1024), true);
  assert.equal(isSupportedNewsMedia("video/webm", MAX_NEWS_MEDIA_BYTES), true);
});

test("rejects unsupported news media formats and oversized files", () => {
  assert.equal(newsMediaExtension("application/pdf"), null);
  assert.equal(isSupportedNewsMedia("application/pdf", 1024), false);
  assert.equal(isSupportedNewsMedia("image/jpeg", MAX_NEWS_MEDIA_BYTES + 1), false);
});
