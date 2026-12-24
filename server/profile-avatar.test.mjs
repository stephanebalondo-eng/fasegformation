import assert from "node:assert/strict";
import { test } from "node:test";
import { detectProfileAvatarMimeType, profileAvatarExtension } from "./profile-avatar.mjs";

test("recognizes supported avatar image signatures", () => {
  assert.equal(detectProfileAvatarMimeType(Buffer.from([0xff, 0xd8, 0xff, 0x00])), "image/jpeg");
  assert.equal(
    detectProfileAvatarMimeType(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
    "image/png",
  );
  assert.equal(detectProfileAvatarMimeType(Buffer.from("RIFF1234WEBP", "ascii")), "image/webp");
});

test("rejects non-image signatures and maps supported MIME types", () => {
  assert.equal(detectProfileAvatarMimeType(Buffer.from("<svg/>")), null);
  assert.equal(profileAvatarExtension("image/jpeg"), "jpg");
  assert.equal(profileAvatarExtension("image/gif"), null);
});
