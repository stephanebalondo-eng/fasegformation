import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import bcrypt from "bcryptjs";

export const sessionCookieName = "faseg_session";
export const csrfCookieName = "faseg_csrf";
export const passwordRounds = 12;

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

export function tokenExpiryMinutes() {
  const minutes = Number(process.env.PASSWORD_RESET_MINUTES || 30);
  return Math.min(Math.max(Number.isFinite(minutes) ? minutes : 30, 5), 120);
}

export async function hashPassword(password) {
  return bcrypt.hash(password, passwordRounds);
}

export async function verifyPassword(password, hash) {
  return bcrypt.compare(password, hash);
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
