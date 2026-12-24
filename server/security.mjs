import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

export const sessionCookieName = "faseg_session";
export const refreshCookieName = "faseg_refresh";
export const csrfCookieName = "faseg_csrf";

export function digest(value) {
  return createHash("sha256").update(value).digest("hex");
}

export function createOpaqueToken() {
  return randomBytes(32).toString("base64url");
}

export function isEqualSecret(left, right) {
  if (typeof left !== "string" || typeof right !== "string") return false;
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);
  return leftBuffer.length === rightBuffer.length && timingSafeEqual(leftBuffer, rightBuffer);
}

export function sessionDurationSeconds() {
  const hours = Number(process.env.SESSION_HOURS || 12);
  return Math.min(Math.max(Number.isFinite(hours) ? hours : 12, 1), 24 * 14) * 60 * 60;
}

export function publicUser(row) {
  return {
    id: row.id,
    email: row.email,
    nom: row.nom,
    postnom: row.postnom,
    prenom: row.prenom,
    telephone: row.telephone,
    role: row.role,
    status: row.status,
    avatarUrl: row.avatar_path
      ? `/api/account/avatar?v=${encodeURIComponent(String(row.updated_at || ""))}`
      : null,
  };
}

export function cookieOptions(maxAge, httpOnly = true) {
  return {
    httpOnly,
    maxAge,
    path: "/",
    sameSite: "strict",
    secure: process.env.NODE_ENV === "production",
  };
}
