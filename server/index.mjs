import "dotenv/config";
import bcrypt from "bcryptjs";
import cookieParser from "cookie-parser";
import express from "express";
import { rateLimit } from "express-rate-limit";
import helmet from "helmet";
import nodemailer from "nodemailer";
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { db } from "./database.mjs";
import {
  cookieOptions,
  createOpaqueToken,
  csrfCookieName,
  digest,
  isEqualSecret,
  publicUser,
  sessionCookieName,
  sessionDurationSeconds,
  tokenExpiryMinutes,
  hashPassword,
  verifyPassword,
} from "./security.mjs";

const app = express();
const isProduction = process.env.NODE_ENV === "production";
const configuredAppOrigin = process.env.APP_ORIGIN || process.env.RENDER_EXTERNAL_URL;
if (isProduction && !configuredAppOrigin) {
  throw new Error("APP_ORIGIN or RENDER_EXTERNAL_URL must be set to the public site origin in production.");
}
const appOrigin = new URL(configuredAppOrigin || "http://127.0.0.1:5173").origin;
const port = Number(process.env.PORT || 8787);
const projectDirectory = resolve(fileURLToPath(new URL("..", import.meta.url)));
const roles = [
  "ministre",
  "vice_ministre",
  "dircab",
  "secretaire",
  "charge_formation",
  "formateur",
  "communication",
  "tresorier",
  "responsable_pedagogique",
  "responsable_technique",
];
const fallbackPasswordHash = bcrypt.hashSync("non-existent-faseg-login", 12);
const roleLabels = {
  ministre: "Ministre",
  vice_ministre: "Vice-ministre",
  dircab: "Directeur de cabinet",
  secretaire: "Secrétaire",
  charge_formation: "Chargé de formation",
  formateur: "Formateur",
  communication: "Communication",
  tresorier: "Trésorier",
  responsable_pedagogique: "Responsable pédagogique",
  responsable_technique: "Responsable technique",
};

class HttpError extends Error {
  constructor(status, message, code = "REQUEST_FAILED") {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function assertValid(schema, value) {
  const parsed = schema.safeParse(value);
  if (!parsed.success) {
    const message = parsed.error.issues[0]?.message || "Les informations fournies sont invalides.";
    throw new HttpError(400, message, "VALIDATION_FAILED");
  }
  return parsed.data;
}

function createLimiter(windowMs, limit, message) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { error: message },
  });
}

const loginLimiter = createLimiter(15 * 60 * 1000, 8, "Trop de tentatives. Veuillez réessayer plus tard.");
const requestLimiter = createLimiter(60 * 60 * 1000, 5, "Trop de demandes. Veuillez réessayer plus tard.");
const enrollmentLimiter = createLimiter(60 * 60 * 1000, 8, "Trop de demandes de préinscription. Veuillez réessayer plus tard.");
const resetLimiter = createLimiter(15 * 60 * 1000, 8, "Trop de tentatives. Veuillez réessayer plus tard.");

app.disable("x-powered-by");
if (isProduction) app.set("trust proxy", 1);
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      baseUri: ["'self'"],
      connectSrc: ["'self'"],
      fontSrc: ["'self'", "https://fonts.gstatic.com", "data:"],
      formAction: ["'self'"],
      frameAncestors: ["'none'"],
      imgSrc: ["'self'", "data:"],
      objectSrc: ["'none'"],
      scriptSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
      upgradeInsecureRequests: isProduction ? [] : null,
    },
  },
  crossOriginEmbedderPolicy: false,
}));
app.use(express.json({ limit: "64kb" }));
app.use(cookieParser());

app.use("/api", (request, response, next) => {
  if (["GET", "HEAD", "OPTIONS"].includes(request.method)) return next();

  const origin = request.get("origin");
  let originAllowed = !isProduction && !origin;
  try {
    originAllowed = origin ? new URL(origin).origin === appOrigin : originAllowed;
  } catch {
    originAllowed = false;
  }
  if (!originAllowed) {
    return response.status(403).json({ error: "Origine de requête non autorisée.", code: "ORIGIN_DENIED" });
  }

  const cookieToken = request.cookies[csrfCookieName];
  const headerToken = request.get("x-csrf-token");
  if (!isEqualSecret(cookieToken, headerToken)) {
    return response.status(403).json({ error: "La vérification de sécurité a échoué. Actualisez la page.", code: "CSRF_FAILED" });
  }
  return next();
});

app.use("/api", (request, response, next) => {
  request.sessionToken = request.cookies[sessionCookieName] || "";
  request.sessionHash = request.sessionToken ? digest(request.sessionToken) : "";
  next();
});

function clearSessionCookie(response) {
  response.clearCookie(sessionCookieName, cookieOptions(0));
}

function requireAuth(request, response, next) {
  if (!request.sessionHash) return response.status(401).json({ error: "Connectez-vous pour continuer.", code: "AUTH_REQUIRED" });

  const row = db.prepare(`
    SELECT s.expires_at, u.*
    FROM sessions s
    JOIN administrative_users u ON u.id = s.user_id
    WHERE s.token_hash = ?
  `).get(request.sessionHash);

  if (!row || row.expires_at <= Math.floor(Date.now() / 1000)) {
    if (request.sessionHash) db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(request.sessionHash);
    clearSessionCookie(response);
    return response.status(401).json({ error: "Votre session a expiré. Reconnectez-vous.", code: "SESSION_EXPIRED" });
  }
  if (row.status !== "active" || !row.role) {
    db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(request.sessionHash);
    clearSessionCookie(response);
    return response.status(403).json({ error: "Ce compte n’est plus autorisé à accéder au portail.", code: "ACCOUNT_NOT_ACTIVE" });
  }
  request.user = row;
  return next();
}

function requireRoles(...allowedRoles) {
  return (request, response, next) => {
    if (!request.user) return response.status(401).json({ error: "Connectez-vous pour continuer.", code: "AUTH_REQUIRED" });
    if (!allowedRoles.includes(request.user.role)) {
      return response.status(403).json({ error: "Votre rôle ne permet pas cette opération.", code: "ROLE_FORBIDDEN" });
    }
    return next();
  };
}

function recordAudit(actorId, action, entity, entityId, metadata = {}) {
  db.prepare(`
    INSERT INTO audit_events (id, actor_id, action, entity, entity_id, metadata_json)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(randomUUID(), actorId || null, action, entity, entityId || null, JSON.stringify(metadata));
}

const publicProgramCode = "FASEG-INFO-01";
const publicProgramModules = [
  { category: "Bureautique", items: ["Word", "Excel", "PowerPoint"] },
  { category: "Programmation & données", items: ["Algorithmique", "Programmation web", "VB.Net", "Bases de données"] },
];

if (!db.prepare("SELECT id FROM formations WHERE code = ?").get(publicProgramCode)) {
  db.prepare(`
    INSERT INTO formations
      (id, code, title, description, capacity, fee_cents, registration_fee_cents, currency, duration_text, schedule_text, location, delivery_mode, modules_json, status)
    VALUES (?, ?, ?, ?, 0, ?, ?, 'CDF', ?, ?, 'UNIKIN', 'in_person', ?, 'published')
  `).run(
    randomUUID(),
    publicProgramCode,
    "Série de formations en informatique",
    "Ne subissez plus le numérique, maîtrisez-le. Une formation ouverte à tous pour développer des compétences concrètes en bureautique, programmation et gestion des données.",
    500000,
    500000,
    "Durée communiquée après la préinscription.",
    "Calendrier communiqué après la préinscription.",
    JSON.stringify(publicProgramModules),
  );
}

function csrfToken(response) {
  const token = createOpaqueToken();
  response.cookie(csrfCookieName, token, cookieOptions(12 * 60 * 60 * 1000, false));
  return token;
}

const normalizedEmailSchema = z.string().trim().max(254).pipe(z.email()).transform((email) => email.toLowerCase());

const registrationSchema = z.object({
  nom: z.string().trim().min(1).max(100),
  postnom: z.string().trim().min(1).max(100),
  prenom: z.string().trim().min(1).max(100),
  email: normalizedEmailSchema,
  telephone: z.string().trim().min(6).max(40),
  password: z.string().min(12).max(128),
});

const loginSchema = z.object({
  email: normalizedEmailSchema,
  password: z.string().min(1).max(128),
});

const passwordSchema = z.object({
  token: z.string().min(32).max(128),
  password: z.string().min(12).max(128),
});

const enrollmentStatusSchema = z.object({
  status: z.enum(["pending", "confirmed", "cancelled"]),
});

const publicEnrollmentSchema = z.object({
  formationId: z.uuid(),
  selectedModule: z.string().trim().min(1).max(120),
  name: z.string().trim().min(2).max(200),
  email: normalizedEmailSchema,
  phone: z.string().trim().min(6).max(40),
  consent: z.literal(true),
  website: z.string().max(0).optional().default(""),
});

const formationSchema = z.object({
  code: z.string().trim().min(2).max(30).transform((value) => value.toUpperCase()),
  title: z.string().trim().min(3).max(160),
  description: z.string().trim().max(4000).default(""),
  startsOn: z.string().date().nullable().default(null),
  endsOn: z.string().date().nullable().default(null),
  capacity: z.number().int().min(0).max(100000),
  feeCents: z.number().int().min(0).max(100000000000),
  registrationFeeCents: z.number().int().min(0).max(100000000000).default(0),
  currency: z.enum(["CDF", "USD"]),
  durationText: z.string().trim().max(160).default(""),
  scheduleText: z.string().trim().max(240).default(""),
  location: z.string().trim().max(200).default(""),
  deliveryMode: z.enum(["in_person", "online", "hybrid"]).default("in_person"),
  modules: z.array(z.object({
    category: z.string().trim().min(1).max(100),
    items: z.array(z.string().trim().min(1).max(120)).max(20),
  })).max(12).default([]),
  status: z.enum(["draft", "published", "archived"]),
});

const formationPatchSchema = formationSchema.partial().refine((value) => Object.keys(value).length > 0, "Aucune modification à enregistrer.");

const paymentSchema = z.object({
  enrollmentId: z.string().uuid(),
  amountCents: z.number().int().positive().max(100000000000),
  currency: z.enum(["CDF", "USD"]),
  method: z.enum(["cash", "bank_transfer", "mobile_money", "other"]),
  reference: z.string().trim().max(120).default(""),
});

const profileSchema = z.object({
  nom: z.string().trim().min(1).max(100),
  postnom: z.string().trim().min(1).max(100),
  prenom: z.string().trim().min(1).max(100),
  telephone: z.string().trim().min(6).max(40),
});

const changePasswordSchema = z.object({
  currentPassword: z.string().min(1).max(128),
  password: z.string().min(12).max(128),
});

const createUserSchema = z.object({
  nom: z.string().trim().min(1).max(100),
  postnom: z.string().trim().min(1).max(100),
  prenom: z.string().trim().min(1).max(100),
  email: normalizedEmailSchema,
  telephone: z.string().trim().min(6).max(40),
  password: z.string().min(12).max(128),
  role: z.enum(roles),
});

app.get("/api/health", (_request, response) => response.json({ status: "ok" }));

app.get("/api/auth/csrf", (_request, response) => {
  response.set("Cache-Control", "no-store");
  response.json({ csrfToken: csrfToken(response) });
});

app.post("/api/auth/register", requestLimiter, async (request, response) => {
  const input = assertValid(registrationSchema, request.body);
  const id = randomUUID();
  const passwordHash = await hashPassword(input.password);
  try {
    db.prepare(`
      INSERT INTO administrative_users (id, email, nom, postnom, prenom, telephone, password_hash, status, role)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', NULL)
    `).run(id, input.email, input.nom, input.postnom, input.prenom, input.telephone, passwordHash);
  } catch (error) {
    if (error.code === "SQLITE_CONSTRAINT_UNIQUE") {
      throw new HttpError(409, "Une demande associée à ces informations existe déjà.", "REQUEST_EXISTS");
    }
    throw error;
  }
  recordAudit(id, "access.requested", "administrative_user", id);
  response.status(201).json({ message: "Votre demande a été enregistrée. L’accès sera activé après vérification par l’administration." });
});

app.post("/api/auth/login", loginLimiter, async (request, response) => {
  const input = assertValid(loginSchema, request.body);
  const user = db.prepare("SELECT * FROM administrative_users WHERE email = ? COLLATE NOCASE").get(input.email);
  const passwordMatches = await verifyPassword(input.password, user?.password_hash || fallbackPasswordHash);
  if (!user || !passwordMatches) {
    throw new HttpError(401, "Adresse e-mail ou mot de passe incorrect.", "INVALID_CREDENTIALS");
  }
  if (user.status !== "active" || !user.role) {
    throw new HttpError(403, "Votre compte est en attente d’approbation ou a été désactivé.", "ACCOUNT_NOT_ACTIVE");
  }

  const token = createOpaqueToken();
  const expiresAt = Math.floor(Date.now() / 1000) + sessionDurationSeconds();
  db.prepare("INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)").run(digest(token), user.id, expiresAt);
  response.cookie(sessionCookieName, token, cookieOptions(sessionDurationSeconds() * 1000));
  response.set("Cache-Control", "no-store");
  response.json({ user: publicUser(user) });
});

app.post("/api/auth/logout", requireAuth, (request, response) => {
  db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(request.sessionHash);
  clearSessionCookie(response);
  response.status(204).end();
});

app.get("/api/auth/me", requireAuth, (request, response) => {
  response.set("Cache-Control", "no-store");
  response.json({ user: publicUser(request.user) });
});

const smtpConfigured = Boolean(process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS && process.env.SMTP_FROM);
const mailTransport = smtpConfigured
  ? nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: process.env.SMTP_SECURE === "true",
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    })
  : null;

app.post("/api/auth/forgot-password", requestLimiter, async (request, response) => {
  const input = assertValid(z.object({ email: normalizedEmailSchema }), request.body);
  response.set("Cache-Control", "no-store");
  const genericResponse = { message: "Si un compte correspondant existe, un e-mail avec les instructions de réinitialisation sera envoyé." };
  const user = db.prepare("SELECT id, email, prenom, status FROM administrative_users WHERE email = ? COLLATE NOCASE").get(input.email);
  if (!user || user.status !== "active" || !mailTransport) {
    if (!mailTransport) console.warn("Password recovery is unavailable until SMTP is configured.");
    return response.json(genericResponse);
  }

  const rawToken = createOpaqueToken();
  const expiresAt = Math.floor(Date.now() / 1000) + tokenExpiryMinutes() * 60;
  db.prepare("DELETE FROM password_reset_tokens WHERE user_id = ?").run(user.id);
  db.prepare("INSERT INTO password_reset_tokens (token_hash, user_id, expires_at) VALUES (?, ?, ?)").run(digest(rawToken), user.id, expiresAt);

  const resetUrl = new URL(`/reset-password?token=${encodeURIComponent(rawToken)}`, appOrigin).href;
  try {
    await mailTransport.sendMail({
      from: process.env.SMTP_FROM,
      to: user.email,
      subject: "Réinitialisation de votre accès — FASEG Entrepreneuriat",
      text: `Bonjour ${user.prenom},\n\nUtilisez ce lien avant son expiration pour créer un nouveau mot de passe :\n${resetUrl}\n\nSi vous n'êtes pas à l'origine de cette demande, ignorez cet e-mail.`,
    });
  } catch (error) {
    db.prepare("DELETE FROM password_reset_tokens WHERE token_hash = ?").run(digest(rawToken));
    console.error("Could not send password recovery email", error instanceof Error ? error.message : "Unknown mail error");
  }
  response.json(genericResponse);
});

app.post("/api/auth/reset-password", resetLimiter, async (request, response) => {
  const input = assertValid(passwordSchema, request.body);
  const tokenHash = digest(input.token);
  const reset = db.prepare(`
    SELECT p.user_id, p.expires_at
    FROM password_reset_tokens p
    JOIN administrative_users u ON u.id = p.user_id
    WHERE p.token_hash = ? AND u.status = 'active'
  `).get(tokenHash);
  if (!reset || reset.expires_at <= Math.floor(Date.now() / 1000)) {
    db.prepare("DELETE FROM password_reset_tokens WHERE token_hash = ?").run(tokenHash);
    throw new HttpError(400, "Ce lien est invalide ou a expiré. Demandez un nouveau lien.", "RESET_LINK_INVALID");
  }

  const passwordHash = await hashPassword(input.password);
  const transaction = db.transaction(() => {
    db.prepare("UPDATE administrative_users SET password_hash = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?").run(passwordHash, reset.user_id);
    db.prepare("DELETE FROM password_reset_tokens WHERE user_id = ?").run(reset.user_id);
    db.prepare("DELETE FROM sessions WHERE user_id = ?").run(reset.user_id);
    recordAudit(reset.user_id, "password.reset", "administrative_user", reset.user_id);
  });
  transaction();
  clearSessionCookie(response);
  response.json({ message: "Mot de passe modifié. Vous pouvez maintenant vous connecter." });
});

app.get("/api/dashboard/summary", requireAuth, (request, response) => {
  const isFinance = ["ministre", "tresorier"].includes(request.user.role);
  const canViewEnrollmentDetails = [
    "ministre",
    "vice_ministre",
    "secretaire",
    "charge_formation",
    "formateur",
    "responsable_pedagogique",
    "responsable_technique",
  ].includes(request.user.role);
  const summary = db.prepare(`
    SELECT
      (SELECT COUNT(*) FROM formations WHERE status != 'archived') AS formations,
      (SELECT COUNT(*) FROM administrative_users WHERE status = 'pending') AS pending_access,
      (SELECT COUNT(*) FROM enrollments WHERE status = 'pending') AS pending_enrollments,
      (SELECT COUNT(*) FROM enrollments) AS total_enrollments,
      (SELECT COUNT(*) FROM payments WHERE status = 'paid') AS paid_transactions
  `).get();
  const revenue = isFinance
    ? db.prepare("SELECT currency, SUM(amount_cents) AS total_cents FROM payments WHERE status = 'paid' GROUP BY currency").all()
    : [];
  const recent = canViewEnrollmentDetails ? db.prepare(`
    SELECT e.id, e.participant_name, e.status, e.created_at, f.title AS formation_title
    FROM enrollments e
    JOIN formations f ON f.id = e.formation_id
    ORDER BY e.created_at DESC
    LIMIT 6
  `).all() : [];
  const monthlyCounts = db.prepare(`
    SELECT strftime('%Y-%m', created_at) AS month, COUNT(*) AS count
    FROM enrollments
    WHERE created_at >= date('now', 'start of month', '-5 months')
    GROUP BY month
    ORDER BY month
  `).all();
  const monthlyCountsByMonth = new Map(monthlyCounts.map((row) => [row.month, row.count]));
  const monthCursor = new Date();
  monthCursor.setUTCDate(1);
  monthCursor.setUTCHours(0, 0, 0, 0);
  monthCursor.setUTCMonth(monthCursor.getUTCMonth() - 5);
  const enrollmentTrend = Array.from({ length: 6 }, () => {
    const month = `${monthCursor.getUTCFullYear()}-${String(monthCursor.getUTCMonth() + 1).padStart(2, "0")}`;
    const count = monthlyCountsByMonth.get(month) || 0;
    monthCursor.setUTCMonth(monthCursor.getUTCMonth() + 1);
    return { month, count };
  });
  const kinshasaDateParts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "Africa/Kinshasa",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(new Date()).map(({ type, value }) => [type, value]),
  );
  const today = `${kinshasaDateParts.year}-${kinshasaDateParts.month}-${kinshasaDateParts.day}`;
  const todayStart = new Date(Date.UTC(
    Number(kinshasaDateParts.year),
    Number(kinshasaDateParts.month) - 1,
    Number(kinshasaDateParts.day),
  ) - 60 * 60 * 1000);
  const hourlyCounts = db.prepare(`
    SELECT CAST(strftime('%H', created_at, '+1 hour') AS INTEGER) AS hour, COUNT(*) AS count
    FROM enrollments
    WHERE created_at >= ? AND created_at < ?
    GROUP BY hour
    ORDER BY hour
  `).all(todayStart.toISOString(), new Date(todayStart.getTime() + 24 * 60 * 60 * 1000).toISOString());
  const hourlyCountsByHour = new Map(hourlyCounts.map((row) => [row.hour, row.count]));
  const enrollmentToday = {
    date: today,
    currentHour: Number(new Intl.DateTimeFormat("en-GB", {
      timeZone: "Africa/Kinshasa",
      hour: "2-digit",
      hourCycle: "h23",
    }).format(new Date())),
    hours: Array.from({ length: 24 }, (_, hour) => ({
      hour: String(hour).padStart(2, "0"),
      count: hourlyCountsByHour.get(hour) || 0,
    })),
  };
  const enrollmentStatuses = db.prepare(`
    SELECT status, COUNT(*) AS count
    FROM enrollments
    GROUP BY status
  `).all();
  const popularModules = db.prepare(`
    SELECT selected_module AS module, COUNT(*) AS count
    FROM enrollments
    WHERE trim(selected_module) != ''
    GROUP BY selected_module
    ORDER BY count DESC, module COLLATE NOCASE
    LIMIT 5
  `).all();
  response.json({ summary, revenue, recent, enrollmentTrend, enrollmentToday, enrollmentStatuses, popularModules, canViewFinance: isFinance });
});

const accessReaders = requireRoles("ministre", "dircab", "responsable_technique");
const accessManagers = requireRoles("ministre", "responsable_technique");
const pedagogicalRoles = requireRoles(
  "ministre",
  "vice_ministre",
  "responsable_technique",
  "responsable_pedagogique",
  "secretaire",
  "charge_formation",
  "formateur",
);
const enrollmentManagers = requireRoles(
  "ministre",
  "vice_ministre",
  "responsable_technique",
  "responsable_pedagogique",
  "secretaire",
  "charge_formation",
);
const trainingManagers = requireRoles(
  "ministre",
  "vice_ministre",
  "responsable_technique",
  "responsable_pedagogique",
  "charge_formation",
);
const financeRoles = requireRoles("ministre", "tresorier");
const administrativeRoles = requireRoles("ministre", "responsable_technique");

app.get("/api/admin/users", requireAuth, accessReaders, (request, response) => {
  const status = request.query.status;
  const query = typeof status === "string" && ["pending", "active", "disabled"].includes(status)
    ? db.prepare("SELECT id, email, nom, postnom, prenom, telephone, role, status, created_at, approved_at FROM administrative_users WHERE status = ? ORDER BY created_at DESC").all(status)
    : db.prepare("SELECT id, email, nom, postnom, prenom, telephone, role, status, created_at, approved_at FROM administrative_users ORDER BY created_at DESC").all();
  response.json({ users: query });
});

app.post("/api/admin/users", requireAuth, requireRoles("ministre"), async (request, response) => {
  const input = assertValid(createUserSchema, request.body);
  const id = randomUUID();
  const passwordHash = await hashPassword(input.password);
  try {
    db.prepare(`
      INSERT INTO administrative_users
        (id, email, nom, postnom, prenom, telephone, password_hash, role, status, approved_at, approved_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active', strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), ?)
    `).run(id, input.email, input.nom, input.postnom, input.prenom, input.telephone, passwordHash, input.role, request.user.id);
  } catch (error) {
    if (error.code === "SQLITE_CONSTRAINT_UNIQUE") {
      throw new HttpError(409, "Un compte utilise déjà cette adresse e-mail.", "EMAIL_ALREADY_EXISTS");
    }
    throw error;
  }
  recordAudit(request.user.id, "access.created", "administrative_user", id, { role: input.role });
  response.status(201).json({ message: "Le compte est actif. Son titulaire peut se connecter avec son adresse e-mail et son mot de passe.", id });
});

app.patch("/api/admin/users/:id", requireAuth, accessManagers, (request, response) => {
  const input = assertValid(z.object({
    status: z.enum(["pending", "active", "disabled"]).optional(),
    role: z.enum(roles).nullable().optional(),
  }).refine((value) => value.status !== undefined || value.role !== undefined, "Indiquez le statut ou le rôle à modifier."), request.body);

  const target = db.prepare("SELECT id, role, status FROM administrative_users WHERE id = ?").get(request.params.id);
  if (!target) throw new HttpError(404, "Utilisateur introuvable.", "USER_NOT_FOUND");
  if (target.id === request.user.id) throw new HttpError(400, "Vous ne pouvez pas modifier vos propres droits.", "SELF_MODIFICATION_DENIED");
  const leadershipRoles = ["ministre", "vice_ministre", "dircab"];
  if (
    request.user.role === "responsable_technique" &&
    (leadershipRoles.includes(target.role) || (input.role !== undefined && leadershipRoles.includes(input.role)))
  ) {
    throw new HttpError(403, "Seul un ministre peut gérer les rôles de direction.", "ROLE_CHANGE_DENIED");
  }

  const nextStatus = input.status ?? target.status;
  const nextRole = input.role === undefined ? target.role : input.role;
  if (nextStatus === "active" && !nextRole) throw new HttpError(400, "Un rôle est requis pour activer un compte.", "ACTIVE_ROLE_REQUIRED");
  if (nextStatus !== "active" && input.status && input.role === undefined && input.status !== "pending") {
    db.prepare("UPDATE administrative_users SET status = ?, approved_at = NULL, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?").run(nextStatus, target.id);
  } else {
    db.prepare(`
      UPDATE administrative_users
      SET status = ?, role = ?, approved_at = CASE WHEN ? = 'active' THEN COALESCE(approved_at, strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) ELSE NULL END,
          approved_by = CASE WHEN ? = 'active' THEN ? ELSE NULL END,
          updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
      WHERE id = ?
    `).run(nextStatus, nextRole, nextStatus, nextStatus, request.user.id, target.id);
  }
  recordAudit(request.user.id, "access.updated", "administrative_user", target.id, input);
  response.json({ message: "Accès mis à jour." });
});

app.get("/api/formations", requireAuth, pedagogicalRoles, (_request, response) => {
  const formations = db.prepare(`
    SELECT f.*,
      (SELECT COUNT(*) FROM enrollments e WHERE e.formation_id = f.id AND e.status != 'cancelled') AS enrollment_count
    FROM formations f
    ORDER BY CASE f.status WHEN 'published' THEN 0 WHEN 'draft' THEN 1 ELSE 2 END, f.starts_on DESC
  `).all();
  response.json({ formations });
});

app.get("/api/public/formations", (_request, response) => {
  const formations = db.prepare(`
    SELECT f.id, f.code, f.title, f.description, f.starts_on, f.ends_on, f.capacity,
      f.fee_cents, f.registration_fee_cents, f.currency, f.duration_text, f.schedule_text,
      f.location, f.delivery_mode, f.modules_json,
      (SELECT COUNT(*) FROM enrollments e WHERE e.formation_id = f.id AND e.status != 'cancelled') AS enrollment_count
    FROM formations f
    WHERE f.status = 'published'
    ORDER BY f.starts_on IS NULL, f.starts_on ASC, f.created_at DESC
  `).all();
  response.set("Cache-Control", "no-store");
  response.json({
    formations: formations.map(({ modules_json, ...formation }) => ({
      ...formation,
      modules: JSON.parse(modules_json),
      isFull: formation.capacity > 0 && formation.enrollment_count >= formation.capacity,
    })),
  });
});

app.post("/api/public/enrollments", enrollmentLimiter, (request, response) => {
  const input = assertValid(publicEnrollmentSchema, request.body);
  if (input.website) throw new HttpError(400, "Impossible de traiter cette préinscription.", "INVALID_SUBMISSION");

  const createEnrollment = db.transaction(() => {
    const formation = db.prepare("SELECT id, code, status, capacity, modules_json FROM formations WHERE id = ?").get(input.formationId);
    if (!formation || formation.status !== "published") {
      throw new HttpError(404, "Cette formation n’est plus ouverte aux préinscriptions.", "FORMATION_UNAVAILABLE");
    }
    const availableModules = JSON.parse(formation.modules_json).flatMap((group) => group.items);
    if (!availableModules.includes(input.selectedModule)) {
      throw new HttpError(400, "Le module sélectionné ne fait pas partie de cette formation.", "INVALID_MODULE");
    }

    const enrolledCount = db.prepare(`
      SELECT COUNT(*) AS count FROM enrollments
      WHERE formation_id = ? AND status != 'cancelled'
    `).get(formation.id).count;
    if (formation.capacity > 0 && enrolledCount >= formation.capacity) {
      throw new HttpError(409, "Les places disponibles sont épuisées. Contactez l’équipe pour connaître les prochaines sessions.", "FORMATION_FULL");
    }

    const id = randomUUID();
    db.prepare(`
      INSERT INTO enrollments
        (id, formation_id, participant_name, participant_email, participant_phone, selected_module, privacy_consent_at)
      VALUES (?, ?, ?, ?, ?, ?, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
    `).run(id, formation.id, input.name, input.email, input.phone, input.selectedModule);
    recordAudit(null, "enrollment.pre_registered", "enrollment", id, { formationCode: formation.code, selectedModule: input.selectedModule });
    return id;
  });

  try {
    const id = createEnrollment();
    response.status(201).json({
      reference: id.slice(0, 8).toUpperCase(),
      message: "Votre préinscription est enregistrée. Aucun paiement n’est demandé maintenant ; l’équipe vous contactera pour confirmer le calendrier et les modalités.",
    });
  } catch (error) {
    if (error.code === "SQLITE_CONSTRAINT_UNIQUE") {
      throw new HttpError(409, "Une préinscription avec cette adresse e-mail existe déjà pour cette formation.", "ENROLLMENT_EXISTS");
    }
    throw error;
  }
});

app.post("/api/formations", requireAuth, trainingManagers, (request, response) => {
  const input = assertValid(formationSchema, request.body);
  if (input.startsOn && input.endsOn && input.endsOn < input.startsOn) throw new HttpError(400, "La date de fin doit être après la date de début.", "INVALID_DATE_RANGE");
  const id = randomUUID();
  db.prepare(`
    INSERT INTO formations
      (id, code, title, description, starts_on, ends_on, capacity, fee_cents, registration_fee_cents, currency, duration_text, schedule_text, location, delivery_mode, modules_json, status, created_by)
    VALUES
      (@id, @code, @title, @description, @startsOn, @endsOn, @capacity, @feeCents, @registrationFeeCents, @currency, @durationText, @scheduleText, @location, @deliveryMode, @modulesJson, @status, @createdBy)
  `).run({ id, ...input, modulesJson: JSON.stringify(input.modules), createdBy: request.user.id });
  recordAudit(request.user.id, "formation.created", "formation", id);
  response.status(201).json({ id, message: "Formation créée." });
});

app.patch("/api/formations/:id", requireAuth, trainingManagers, (request, response) => {
  const input = assertValid(formationPatchSchema, request.body);
  const columns = {
    code: "code",
    title: "title",
    description: "description",
    startsOn: "starts_on",
    endsOn: "ends_on",
    capacity: "capacity",
    feeCents: "fee_cents",
    registrationFeeCents: "registration_fee_cents",
    currency: "currency",
    durationText: "duration_text",
    scheduleText: "schedule_text",
    location: "location",
    deliveryMode: "delivery_mode",
    modules: "modules_json",
    status: "status",
  };
  const current = db.prepare("SELECT * FROM formations WHERE id = ?").get(request.params.id);
  if (!current) throw new HttpError(404, "Formation introuvable.", "FORMATION_NOT_FOUND");
  const updates = Object.entries(input).filter(([, value]) => value !== undefined);
  const assignments = updates.map(([key]) => `${columns[key]} = @${key}`);
  assignments.push("updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')");
  const bindings = Object.fromEntries([
    ...updates.map(([key, value]) => [key, key === "modules" ? JSON.stringify(value) : value]),
    ["id", current.id],
  ]);
  db.prepare(`UPDATE formations SET ${assignments.join(", ")} WHERE id = @id`).run(bindings);
  recordAudit(request.user.id, "formation.updated", "formation", current.id, { fields: updates.map(([key]) => key) });
  response.json({ message: "Formation mise à jour." });
});

app.delete("/api/formations/:id", requireAuth, trainingManagers, (request, response) => {
  const result = db.prepare("DELETE FROM formations WHERE id = ? AND status = 'draft'").run(request.params.id);
  if (!result.changes) throw new HttpError(409, "Seule une formation brouillon sans inscriptions peut être supprimée.", "FORMATION_IN_USE");
  recordAudit(request.user.id, "formation.deleted", "formation", request.params.id);
  response.status(204).end();
});

app.get("/api/enrollments", requireAuth, pedagogicalRoles, (request, response) => {
  const enrollments = db.prepare(`
    SELECT e.*, f.code AS formation_code, f.title AS formation_title
    FROM enrollments e
    JOIN formations f ON f.id = e.formation_id
    ORDER BY CASE e.status WHEN 'pending' THEN 0 WHEN 'confirmed' THEN 1 ELSE 2 END, e.created_at DESC
  `).all();
  response.json({ enrollments });
});

app.patch("/api/enrollments/:id", requireAuth, enrollmentManagers, (request, response) => {
  const { status } = assertValid(enrollmentStatusSchema, request.body);
  const result = db.prepare("UPDATE enrollments SET status = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?").run(status, request.params.id);
  if (!result.changes) throw new HttpError(404, "Inscription introuvable.", "ENROLLMENT_NOT_FOUND");
  recordAudit(request.user.id, "enrollment.status_changed", "enrollment", request.params.id, { status });
  response.json({ message: "Statut de l’inscription mis à jour." });
});

app.get("/api/finance/payments", requireAuth, financeRoles, (_request, response) => {
  const payments = db.prepare(`
    SELECT p.*, e.participant_name, e.participant_email, f.title AS formation_title
    FROM payments p
    JOIN enrollments e ON e.id = p.enrollment_id
    JOIN formations f ON f.id = e.formation_id
    ORDER BY p.received_at DESC
  `).all();
  response.json({ payments });
});

app.get("/api/finance/enrollments", requireAuth, financeRoles, (_request, response) => {
  const enrollments = db.prepare(`
    SELECT e.id, e.participant_name, e.participant_email, f.title AS formation_title, f.currency
    FROM enrollments e
    JOIN formations f ON f.id = e.formation_id
    WHERE e.status != 'cancelled'
    ORDER BY e.participant_name COLLATE NOCASE
  `).all();
  response.json({ enrollments });
});

app.post("/api/finance/payments", requireAuth, financeRoles, (request, response) => {
  const input = assertValid(paymentSchema, request.body);
  const enrollment = db.prepare(`
    SELECT e.id, f.currency
    FROM enrollments e JOIN formations f ON f.id = e.formation_id
    WHERE e.id = ?
  `).get(input.enrollmentId);
  if (!enrollment) throw new HttpError(404, "Inscription introuvable.", "ENROLLMENT_NOT_FOUND");
  if (enrollment.currency !== input.currency) throw new HttpError(400, "La devise ne correspond pas à celle de la formation.", "CURRENCY_MISMATCH");
  const id = randomUUID();
  db.prepare(`
    INSERT INTO payments (id, enrollment_id, amount_cents, currency, method, reference, recorded_by)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(id, input.enrollmentId, input.amountCents, input.currency, input.method, input.reference, request.user.id);
  recordAudit(request.user.id, "payment.recorded", "payment", id, { amountCents: input.amountCents, currency: input.currency });
  response.status(201).json({ id, message: "Paiement enregistré." });
});

function csvCell(value) {
  const text = String(value ?? "");
  const safe = /^[=+\-@]/.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
}

app.get("/api/reports/:report.csv", requireAuth, requireRoles(...roles), (request, response) => {
  const reportName = request.params.report;
  if (!["formations", "inscriptions", "finances", "acces"].includes(reportName)) {
    throw new HttpError(404, "Rapport introuvable.", "REPORT_NOT_FOUND");
  }
  if (reportName === "finances" && !["ministre", "tresorier"].includes(request.user.role)) {
    throw new HttpError(403, "Votre rôle ne permet pas d’exporter les données financières.", "ROLE_FORBIDDEN");
  }
  if (reportName === "acces" && !["ministre", "responsable_technique"].includes(request.user.role)) {
    throw new HttpError(403, "Votre rôle ne permet pas d’exporter les données d’accès.", "ROLE_FORBIDDEN");
  }
  if (
    reportName === "inscriptions" &&
    !["ministre", "vice_ministre", "secretaire", "charge_formation", "formateur", "responsable_pedagogique", "responsable_technique"].includes(request.user.role)
  ) {
    throw new HttpError(403, "Votre rôle ne permet pas d’exporter les données des inscriptions.", "ROLE_FORBIDDEN");
  }

  const reports = {
    formations: {
      filename: "formations",
      columns: ["Code", "Formation", "Début", "Fin", "Statut", "Places", "Inscriptions", "Frais", "Devise"],
      rows: db.prepare(`
        SELECT f.code, f.title, f.starts_on, f.ends_on, f.status, f.capacity,
          (SELECT COUNT(*) FROM enrollments e WHERE e.formation_id = f.id) AS enrollments,
          f.fee_cents, f.currency
        FROM formations f ORDER BY f.created_at DESC
      `).all().map((row) => [row.code, row.title, row.starts_on, row.ends_on, row.status, row.capacity, row.enrollments, (row.fee_cents / 100).toFixed(2), row.currency]),
    },
    inscriptions: {
      filename: "inscriptions",
      columns: ["Participant", "E-mail", "Formation", "Statut", "Date de demande"],
      rows: db.prepare(`
        SELECT e.participant_name, e.participant_email, f.title, e.status, e.created_at
        FROM enrollments e JOIN formations f ON f.id = e.formation_id ORDER BY e.created_at DESC
      `).all().map((row) => [row.participant_name, row.participant_email, row.title, row.status, row.created_at]),
    },
    finances: {
      filename: "finances",
      columns: ["Participant", "Formation", "Montant", "Devise", "Mode", "Référence", "Statut", "Date"],
      rows: db.prepare(`
        SELECT e.participant_name, f.title, p.amount_cents, p.currency, p.method, p.reference, p.status, p.received_at
        FROM payments p JOIN enrollments e ON e.id = p.enrollment_id JOIN formations f ON f.id = e.formation_id
        ORDER BY p.received_at DESC
      `).all().map((row) => [row.participant_name, row.title, (row.amount_cents / 100).toFixed(2), row.currency, row.method, row.reference, row.status, row.received_at]),
    },
    acces: {
      filename: "demandes-acces",
      columns: ["Nom", "Postnom", "Prénom", "E-mail", "Téléphone", "Rôle", "Statut", "Créée le"],
      rows: db.prepare("SELECT nom, postnom, prenom, email, telephone, role, status, created_at FROM administrative_users ORDER BY created_at DESC")
        .all().map((row) => [row.nom, row.postnom, row.prenom, row.email, row.telephone, row.role ? roleLabels[row.role] : "", row.status, row.created_at]),
    },
  };
  const report = reports[reportName];
  const content = [report.columns, ...report.rows].map((row) => row.map(csvCell).join(",")).join("\r\n");
  response.set("Content-Type", "text/csv; charset=utf-8");
  response.set("Content-Disposition", `attachment; filename="${report.filename}.csv"`);
  response.send(`\uFEFF${content}`);
});

app.get("/api/admin/settings", requireAuth, administrativeRoles, (request, response) => {
  const audit = db.prepare(`
    SELECT a.id, a.action, a.entity, a.entity_id, a.metadata_json, a.created_at,
      u.prenom, u.nom
    FROM audit_events a LEFT JOIN administrative_users u ON u.id = a.actor_id
    ORDER BY a.created_at DESC LIMIT 50
  `).all().map(({ metadata_json, ...row }) => ({ ...row, details: JSON.parse(metadata_json) }));
  response.json({
    roles: roles.map((role) => ({ value: role, label: roleLabels[role] })),
    sessionHours: sessionDurationSeconds() / 3600,
    passwordResetMinutes: tokenExpiryMinutes(),
    audit,
  });
});

app.patch("/api/account/profile", requireAuth, (request, response) => {
  const input = assertValid(profileSchema, request.body);
  db.prepare(`
    UPDATE administrative_users
    SET nom = ?, postnom = ?, prenom = ?, telephone = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
    WHERE id = ?
  `).run(input.nom, input.postnom, input.prenom, input.telephone, request.user.id);
  const updated = db.prepare("SELECT * FROM administrative_users WHERE id = ?").get(request.user.id);
  recordAudit(request.user.id, "profile.updated", "administrative_user", request.user.id);
  response.json({ user: publicUser(updated) });
});

app.post("/api/account/password", requireAuth, resetLimiter, async (request, response) => {
  const input = assertValid(changePasswordSchema, request.body);
  if (!await verifyPassword(input.currentPassword, request.user.password_hash)) {
    throw new HttpError(400, "Le mot de passe actuel est incorrect.", "CURRENT_PASSWORD_INVALID");
  }
  const passwordHash = await hashPassword(input.password);
  db.prepare("UPDATE administrative_users SET password_hash = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?").run(passwordHash, request.user.id);
  db.prepare("DELETE FROM sessions WHERE user_id = ?").run(request.user.id);
  clearSessionCookie(response);
  recordAudit(request.user.id, "password.changed", "administrative_user", request.user.id);
  response.json({ message: "Mot de passe modifié. Reconnectez-vous avec votre nouveau mot de passe." });
});

app.use("/api", (_request, response) => response.status(404).json({ error: "Route API introuvable.", code: "API_NOT_FOUND" }));

if (isProduction) {
  const distDirectory = resolve(projectDirectory, "dist");
  if (!existsSync(distDirectory)) throw new Error("dist is missing. Build the React client before starting production.");
  app.use(express.static(distDirectory, { index: false, maxAge: "1y", immutable: true }));
  app.get(/^(?!\/api).*/, (_request, response) => response.sendFile(resolve(distDirectory, "index.html")));
}

app.use((error, _request, response, _next) => {
  if (response.headersSent) return;
  const status = error instanceof HttpError ? error.status : 500;
  if (status >= 500) console.error("API request failed", error instanceof Error ? error.message : "Unknown server error");
  response.status(status).json({
    error: status >= 500 ? "Une erreur serveur est survenue." : error.message,
    code: error.code || "INTERNAL_ERROR",
  });
});

app.listen(port, isProduction ? "0.0.0.0" : "127.0.0.1", () => {
  console.log(`FASEG API listening on http://127.0.0.1:${port}`);
  if (!smtpConfigured) console.warn("SMTP is not configured; password recovery emails will not be sent.");
});
