import "dotenv/config";
import cookieParser from "cookie-parser";
import express from "express";
import { rateLimit } from "express-rate-limit";
import helmet from "helmet";
import { randomUUID } from "node:crypto";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { db } from "./database.mjs";
import {
  createEnrollmentConfirmationPdf,
  createEnrollmentRegisterPdf,
  createExecutiveReportPdf,
} from "./executive-report.mjs";
import {
  detectProfileAvatarMimeType,
  MAX_PROFILE_AVATAR_BYTES,
  PROFILE_AVATAR_BUCKET,
  profileAvatarExtension,
} from "./profile-avatar.mjs";
import {
  isSupportedNewsMedia,
  MAX_NEWS_MEDIA_BYTES,
  NEWS_MEDIA_BUCKET,
  newsMediaExtension,
} from "./news-media.mjs";
import { createSupabaseAuthClient, supabaseAdmin } from "./supabase.mjs";
import { sendEnrollmentNotification } from "./whatsapp.mjs";
import {
  cookieOptions,
  createOpaqueToken,
  csrfCookieName,
  digest,
  isEqualSecret,
  publicUser,
  refreshCookieName,
  sessionCookieName,
  sessionDurationSeconds,
} from "./security.mjs";

const app = express();
const executiveReportCacheDurationMs = 30 * 1000;
let executiveReportCache = null;
let executiveReportCachePromise = null;
const isProduction = process.env.NODE_ENV === "production";
const configuredAppOrigin = process.env.APP_ORIGIN || process.env.RENDER_EXTERNAL_URL;
const supabaseOrigin = process.env.SUPABASE_URL
  ? new URL(process.env.SUPABASE_URL).origin
  : null;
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
const bokolaLimiter = createLimiter(60 * 60 * 1000, 8, "Trop d’inscriptions Bokola Business. Veuillez réessayer plus tard.");
const callApplicationLimiter = createLimiter(60 * 60 * 1000, 5, "Trop de candidatures envoyées. Veuillez réessayer plus tard.");
const communityCommentLimiter = createLimiter(60 * 60 * 1000, 10, "Trop de commentaires envoyés. Veuillez réessayer plus tard.");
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
      imgSrc: ["'self'", "data:", ...(supabaseOrigin ? [supabaseOrigin] : [])],
      mediaSrc: ["'self'", ...(supabaseOrigin ? [supabaseOrigin] : [])],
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
  request.refreshToken = request.cookies[refreshCookieName] || "";
  next();
});

function clearSessionCookie(response) {
  response.clearCookie(sessionCookieName, cookieOptions(0));
  response.clearCookie(refreshCookieName, cookieOptions(0));
}

function setAuthCookies(response, session) {
  const accessTokenMaxAge = Math.min(
    Number(session.expires_in || 3600),
    sessionDurationSeconds(),
  ) * 1000;
  response.cookie(sessionCookieName, session.access_token, cookieOptions(accessTokenMaxAge));
  response.cookie(refreshCookieName, session.refresh_token, cookieOptions(sessionDurationSeconds() * 1000));
}

async function requireAuth(request, response, next) {
  if (!request.sessionToken) {
    clearSessionCookie(response);
    return response.status(401).json({ error: "Connectez-vous pour continuer.", code: "AUTH_REQUIRED" });
  }

  let authClient = createSupabaseAuthClient();
  let { data: authData, error: authError } = await authClient.auth.getUser(request.sessionToken);
  if ((!authData.user || authError) && request.refreshToken) {
    authClient = createSupabaseAuthClient();
    const refreshed = await authClient.auth.refreshSession({ refresh_token: request.refreshToken });
    if (!refreshed.error && refreshed.data.session) {
      setAuthCookies(response, refreshed.data.session);
      request.sessionToken = refreshed.data.session.access_token;
      request.refreshToken = refreshed.data.session.refresh_token;
      authData = { user: refreshed.data.user };
      authError = null;
    }
  }

  if (!authData.user || authError) {
    clearSessionCookie(response);
    return response.status(401).json({ error: "Votre session a expiré. Reconnectez-vous.", code: "SESSION_EXPIRED" });
  }

  const row = await db.prepare("SELECT * FROM administrative_users WHERE auth_user_id = ?").get(authData.user.id);
  if (!row || row.status !== "active" || !row.role) {
    clearSessionCookie(response);
    return response.status(403).json({ error: "Ce compte n’est plus autorisé à accéder au portail.", code: "ACCOUNT_NOT_ACTIVE" });
  }

  request.user = row;
  request.authUser = authData.user;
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

async function recordAudit(actorId, action, entity, entityId, metadata = {}) {
  await db.prepare(`
    INSERT INTO audit_events (id, actor_id, action, entity, entity_id, metadata_json)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(randomUUID(), actorId || null, action, entity, entityId || null, JSON.stringify(metadata));
}

function institutionDate(date = new Date()) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "Africa/Kinshasa",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(date).map(({ type, value }) => [type, value]),
  );
  return `${parts.year}-${parts.month}-${parts.day}`;
}

const publicProgramCode = "FASEG-INFO-01";
const publicProgramModules = [
  { category: "Bureautique", items: ["Word", "Excel", "PowerPoint"] },
  { category: "Programmation & données", items: ["Algorithmique", "Programmation web", "VB.Net", "Bases de données"] },
];

async function ensurePublicProgram() {
  if (!await db.prepare("SELECT id FROM formations WHERE code = ?").get(publicProgramCode)) {
    await db.prepare(`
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
}

function csrfToken(response) {
  const token = createOpaqueToken();
  response.cookie(csrfCookieName, token, cookieOptions(12 * 60 * 60 * 1000, false));
  return token;
}

function setPublicCache(response, seconds = 60) {
  response.set("Cache-Control", `public, s-maxage=${seconds}, stale-while-revalidate=${seconds * 5}`);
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
  token: z.string().min(100).max(4096),
  password: z.string().min(12).max(128),
});

const enrollmentStatusSchema = z.object({
  status: z.enum(["pending", "confirmed", "cancelled"]),
});

const activityTypes = ["conference", "workshop", "training", "competition", "campaign", "visit", "meeting", "other"];
const activityStatuses = ["draft", "pending_review", "approved", "in_progress", "completed", "cancelled", "archived"];
const activityDateTimeSchema = z.string()
  .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Indiquez une date et une heure valides.")
  .refine((value) => {
    const [date, time] = value.split("T");
    const [year, month, day] = date.split("-").map(Number);
    const [hour, minute] = time.split(":").map(Number);
    const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
    return year >= 1 && year <= 9999 && month >= 1 && month <= 12 && day >= 1 && day <= daysInMonth && hour <= 23 && minute <= 59;
  }, "Indiquez une date et une heure valides.");
const activityFieldsSchema = {
  title: z.string().trim().min(3).max(160),
  activityType: z.enum(activityTypes),
  description: z.string().trim().max(4000).default(""),
  startsAt: activityDateTimeSchema,
  endsAt: activityDateTimeSchema,
  location: z.string().trim().min(2).max(200),
  targetAudience: z.string().trim().max(300).default(""),
};
const activitySchema = z.object(activityFieldsSchema).refine((activity) => activity.endsAt > activity.startsAt, {
  message: "La date de fin doit être après la date de début.",
  path: ["endsAt"],
});
const activityPatchSchema = z.object(activityFieldsSchema).partial()
  .refine((activity) => Object.keys(activity).length > 0, "Aucune modification à enregistrer.")
  .refine((activity) => !activity.startsAt || !activity.endsAt || activity.endsAt > activity.startsAt, {
    message: "La date de fin doit être après la date de début.",
    path: ["endsAt"],
  });
const activityStatusSchema = z.object({
  status: z.enum(activityStatuses),
});

const initiativeTypes = ["program", "project"];
const initiativeThematicAreas = ["education", "entrepreneurship", "partnerships", "communication", "innovation", "institutional", "other"];
const initiativeStatuses = ["draft", "pending_review", "approved", "in_progress", "paused", "completed", "cancelled", "archived"];
const initiativeDateSchema = z.string().date();
const initiativeFieldsSchema = {
  initiativeType: z.enum(initiativeTypes),
  title: z.string().trim().min(3).max(160),
  thematicArea: z.enum(initiativeThematicAreas),
  objective: z.string().trim().min(8).max(1000),
  description: z.string().trim().max(4000).default(""),
  responsible: z.string().trim().min(2).max(120),
  startsOn: initiativeDateSchema,
  endsOn: initiativeDateSchema,
};
const initiativeSchema = z.object(initiativeFieldsSchema).refine((initiative) => initiative.endsOn >= initiative.startsOn, {
  message: "La date de fin doit être postérieure ou égale à la date de début.",
  path: ["endsOn"],
});
const initiativePatchSchema = z.object(initiativeFieldsSchema).partial()
  .refine((initiative) => Object.keys(initiative).length > 0, "Aucune modification à enregistrer.")
  .refine((initiative) => !initiative.startsOn || !initiative.endsOn || initiative.endsOn >= initiative.startsOn, {
    message: "La date de fin doit être postérieure ou égale à la date de début.",
    path: ["endsOn"],
  });
const initiativeStatusSchema = z.object({
  status: z.enum(initiativeStatuses),
});
const initiativeProgressSchema = z.object({
  progressPercentage: z.number().int().min(0).max(100),
});

const partnerTypes = ["public_institution", "private_company", "university", "ngo", "association", "international_organization", "other"];
const partnerStatuses = ["prospect", "in_discussion", "agreement_pending", "active", "closed", "archived"];
const partnerWebsiteSchema = z.string().trim().max(512).refine((value) => {
  if (!value) return true;
  try {
    const url = new URL(value);
    return ["http:", "https:"].includes(url.protocol) && Boolean(url.hostname);
  } catch {
    return false;
  }
}, "Le site web doit commencer par http:// ou https://.").default("");
const partnerEmailSchema = z.string().trim().max(254)
  .refine((value) => !value || z.email().safeParse(value).success, "Indiquez une adresse e-mail professionnelle valide.")
  .transform((value) => value.toLowerCase())
  .default("");
const partnerFieldsSchema = {
  organization: z.string().trim().min(2).max(180),
  partnerType: z.enum(partnerTypes),
  country: z.string().trim().max(120).default(""),
  website: partnerWebsiteSchema,
  contactName: z.string().trim().max(120).default(""),
  contactEmail: partnerEmailSchema,
  contactPhone: z.string().trim().max(40).default(""),
  scope: z.string().trim().min(5).max(2000),
  notes: z.string().trim().max(4000).default(""),
  lastContactOn: z.string().date().nullable().default(null),
  nextFollowUpOn: z.string().date().nullable().default(null),
};
const partnerSchema = z.object(partnerFieldsSchema).refine((partner) =>
  !partner.lastContactOn || !partner.nextFollowUpOn || partner.nextFollowUpOn >= partner.lastContactOn,
{
  message: "La date de relance doit être postérieure ou égale au dernier contact.",
  path: ["nextFollowUpOn"],
});
const partnerPatchSchema = z.object(partnerFieldsSchema).partial()
  .refine((partner) => Object.keys(partner).length > 0, "Aucune modification à enregistrer.")
  .refine((partner) => !partner.lastContactOn || !partner.nextFollowUpOn || partner.nextFollowUpOn >= partner.lastContactOn, {
    message: "La date de relance doit être postérieure ou égale au dernier contact.",
    path: ["nextFollowUpOn"],
  });
const partnerStatusSchema = z.object({
  status: z.enum(partnerStatuses),
});

const callTypes = ["participation", "candidature", "competition", "scholarship", "event", "other"];
const callStatuses = ["draft", "pending_review", "published", "closed", "archived"];
const callFieldsSchema = {
  callType: z.enum(callTypes),
  title: z.string().trim().min(5).max(180),
  summary: z.string().trim().min(15).max(400),
  description: z.string().trim().min(20).max(6000),
  eligibility: z.string().trim().min(5).max(3000),
  instructions: z.string().trim().min(5).max(3000),
  opensOn: z.string().date(),
  closesOn: z.string().date(),
};
const callSchema = z.object(callFieldsSchema).refine((call) => call.closesOn >= call.opensOn, {
  message: "La date de clôture doit être postérieure ou égale à la date d’ouverture.",
  path: ["closesOn"],
});
const callPatchSchema = z.object(callFieldsSchema).partial()
  .refine((call) => Object.keys(call).length > 0, "Aucune modification à enregistrer.")
  .refine((call) => !call.opensOn || !call.closesOn || call.closesOn >= call.opensOn, {
    message: "La date de clôture doit être postérieure ou égale à la date d’ouverture.",
    path: ["closesOn"],
  });
const callStatusSchema = z.object({
  status: z.enum(callStatuses),
});
const callApplicationSchema = z.object({
  fullName: z.string().trim().min(2).max(200),
  email: normalizedEmailSchema,
  phone: z.string().trim().min(6).max(40),
  organization: z.string().trim().max(180).default(""),
  motivation: z.string().trim().min(20).max(3000),
  consent: z.literal(true),
  website: z.string().max(0).optional().default(""),
});
const callApplicationStatusSchema = z.object({
  status: z.enum(["submitted", "reviewing", "shortlisted", "accepted", "declined"]),
});

const newsCategories = ["communique", "decision", "event", "initiative", "partnership", "formation", "other"];
const newsStatuses = ["draft", "pending_review", "published", "archived"];
const newsMediaSchema = z.object({
  kind: z.enum(["image", "video"]),
  url: z.string().url(),
  path: z.string().trim().min(1).max(500),
  mimeType: z.string().trim().min(1).max(100),
  size: z.number().int().positive().max(MAX_NEWS_MEDIA_BYTES),
  name: z.string().trim().min(1).max(180),
}).superRefine((media, context) => {
  if (!isSupportedNewsMedia(media.mimeType, media.size)) {
    context.addIssue({ code: "custom", message: "Ce format de média n’est pas pris en charge." });
  }
  if (media.kind === "image" && !media.mimeType.startsWith("image/")) {
    context.addIssue({ code: "custom", message: "Le type du fichier image est invalide." });
  }
  if (media.kind === "video" && !media.mimeType.startsWith("video/")) {
    context.addIssue({ code: "custom", message: "Le type du fichier vidéo est invalide." });
  }
});
const newsFieldsSchema = {
  category: z.enum(newsCategories),
  title: z.string().trim().min(5).max(180),
  summary: z.string().trim().min(15).max(500),
  body: z.string().trim().min(30).max(12000),
  isFeatured: z.boolean().default(false),
  media: z.array(newsMediaSchema).max(10).default([]),
};
const newsSchema = z.object(newsFieldsSchema);
const newsPatchSchema = z.object(newsFieldsSchema).partial()
  .refine((news) => Object.keys(news).length > 0, "Aucune modification à enregistrer.");
const newsStatusSchema = z.object({
  status: z.enum(newsStatuses),
});
const newsMediaUploadSchema = z.object({
  filename: z.string().trim().min(1).max(180),
  contentType: z.string().trim().min(1).max(100),
  size: z.number().int().positive().max(MAX_NEWS_MEDIA_BYTES),
});

const documentTypes = ["law", "decree", "order", "decision", "report", "guide", "press_release", "other"];
const documentStatuses = ["draft", "pending_review", "published", "archived"];
const documentFieldsSchema = {
  documentType: z.enum(documentTypes),
  title: z.string().trim().min(5).max(180),
  summary: z.string().trim().min(15).max(500),
  documentBody: z.string().trim().min(30).max(12000),
  issuingAuthority: z.string().trim().max(180).default(""),
  documentNumber: z.string().trim().max(80).default(""),
  effectiveDate: z.string().date().nullable().default(null),
  isFeatured: z.boolean().default(false),
};
const documentSchema = z.object(documentFieldsSchema);
const documentPatchSchema = z.object(documentFieldsSchema).partial()
  .refine((document) => Object.keys(document).length > 0, "Aucune modification à enregistrer.");
const documentStatusSchema = z.object({
  status: z.enum(documentStatuses),
});

const serviceCategories = ["administrative", "entrepreneurship", "training", "partnership", "legal", "other"];
const serviceStatuses = ["draft", "pending_review", "published", "archived"];
const serviceFieldsSchema = {
  serviceCategory: z.enum(serviceCategories),
  title: z.string().trim().min(5).max(180),
  summary: z.string().trim().min(15).max(500),
  processDescription: z.string().trim().min(20).max(8000),
  requiredDocuments: z.string().trim().max(3000).default(""),
  processingTime: z.string().trim().max(500).default(""),
  feeText: z.string().trim().max(500).default(""),
  contactChannel: z.string().trim().max(500).default(""),
  isFeatured: z.boolean().default(false),
};
const serviceSchema = z.object(serviceFieldsSchema);
const servicePatchSchema = z.object(serviceFieldsSchema).partial()
  .refine((service) => Object.keys(service).length > 0, "Aucune modification à enregistrer.");
const serviceStatusSchema = z.object({
  status: z.enum(serviceStatuses),
});

const communityPostTypes = ["activity", "announcement", "highlight", "moment", "event"];
const communityPostStatuses = ["draft", "pending_review", "published", "archived"];
const communityPostFieldsSchema = {
  postType: z.enum(communityPostTypes),
  title: z.string().trim().min(3).max(180),
  content: z.string().trim().min(20).max(5000),
  isPinned: z.boolean().default(false),
};
const communityPostSchema = z.object(communityPostFieldsSchema);
const communityPostPatchSchema = z.object(communityPostFieldsSchema).partial()
  .refine((post) => Object.keys(post).length > 0, "Aucune modification à enregistrer.");
const communityPostStatusSchema = z.object({ status: z.enum(communityPostStatuses) });
const communityCommentSchema = z.object({
  authorName: z.string().trim().min(2).max(100),
  authorEmail: normalizedEmailSchema.optional().default(""),
  commentText: z.string().trim().min(2).max(1000),
  consent: z.literal(true),
  website: z.string().max(0).optional().default(""),
});
const communityCommentStatusSchema = z.object({
  status: z.enum(["approved", "rejected", "archived"]),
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

const bokolaActivityCategories = ["alimentation", "vetements", "informatique", "beaute", "papeterie", "artisanat", "services", "autre"];
const bokolaAcademicLevels = ["licence1", "licence2", "licence3", "master1", "master2", "autre"];
const bokolaStatuses = ["pending", "verified", "archived"];
const bokolaPublicSchema = z.object({
  nom: z.string().trim().min(2).max(100),
  postnom: z.string().trim().min(2).max(100),
  prenom: z.string().trim().min(2).max(100),
  matricule: z.string().trim().min(3).max(40).transform((value) => value.toUpperCase()),
  academicLevel: z.enum(bokolaAcademicLevels),
  promotion: z.string().trim().min(2).max(80),
  email: z.union([z.literal(""), normalizedEmailSchema]).default(""),
  phone: z.string().trim().min(6).max(40),
  whatsappPhone: z.string().trim().max(40).default(""),
  businessName: z.string().trim().min(2).max(120),
  activityCategory: z.enum(bokolaActivityCategories),
  activityDescription: z.string().trim().min(15).max(1000),
  productsServices: z.string().trim().min(3).max(1000),
  locationOnCampus: z.string().trim().min(2).max(160),
  operatingDays: z.string().trim().min(2).max(120),
  startYear: z.number().int().min(2000).max(new Date().getFullYear()),
  consent: z.literal(true),
  website: z.string().max(0).optional().default(""),
});
const bokolaStatusSchema = z.object({
  status: z.enum(bokolaStatuses),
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

app.get("/api/health", async (_request, response) => {
  try {
    await db.prepare("SELECT 1").get();
    response.json({ status: "ok", database: "supabase" });
  } catch (error) {
    console.error("Database health check failed", error instanceof Error ? error.message : "Unknown error");
    response.status(503).json({
      status: "degraded",
      database: "unavailable",
      error: "La base de données est momentanément indisponible.",
      code: "DATABASE_UNAVAILABLE",
    });
  }
});

app.get("/api/auth/csrf", (_request, response) => {
  response.set("Cache-Control", "no-store");
  response.json({ csrfToken: csrfToken(response) });
});

app.post("/api/auth/register", requestLimiter, async (request, response) => {
  const input = assertValid(registrationSchema, request.body);
  const { data, error } = await createSupabaseAuthClient().auth.signUp({
    email: input.email,
    password: input.password,
    options: {
      data: {
        nom: input.nom,
        postnom: input.postnom,
        prenom: input.prenom,
        telephone: input.telephone,
      },
    },
  });
  if (error) {
    if (["user_already_exists", "email_exists"].includes(error.code)) {
      throw new HttpError(409, "Une demande associée à ces informations existe déjà.", "REQUEST_EXISTS");
    }
    console.error("Supabase Auth registration failed", error.message);
    throw new HttpError(503, "Le service d’authentification est temporairement indisponible.", "AUTH_SERVICE_UNAVAILABLE");
  }
  if (!data.user || data.user.identities?.length === 0) {
    throw new HttpError(409, "Une demande associée à ces informations existe déjà.", "REQUEST_EXISTS");
  }
  const profile = await db.prepare("SELECT id FROM administrative_users WHERE auth_user_id = ?").get(data.user.id);
  if (!profile) throw new Error("Supabase Auth created a user without its administrative profile.");
  await recordAudit(profile.id, "access.requested", "administrative_user", profile.id);
  response.status(201).json({ message: "Votre demande a été enregistrée. Vérifiez votre adresse e-mail ; l’accès sera activé après vérification par l’administration." });
});

app.post("/api/auth/login", loginLimiter, async (request, response) => {
  const input = assertValid(loginSchema, request.body);
  const authClient = createSupabaseAuthClient();
  const { data, error } = await authClient.auth.signInWithPassword({
    email: input.email,
    password: input.password,
  });
  if (error || !data.user || !data.session) {
    throw new HttpError(401, "Adresse e-mail ou mot de passe incorrect.", "INVALID_CREDENTIALS");
  }
  const user = await db.prepare("SELECT * FROM administrative_users WHERE auth_user_id = ?").get(data.user.id);
  if (!user) throw new Error("Supabase Auth user is missing its administrative profile.");
  if (user.status !== "active" || !user.role) {
    throw new HttpError(403, "Votre compte est en attente d’approbation ou a été désactivé.", "ACCOUNT_NOT_ACTIVE");
  }

  setAuthCookies(response, data.session);
  response.set("Cache-Control", "no-store");
  response.json({ user: publicUser(user) });
});

app.post("/api/auth/logout", requireAuth, async (request, response) => {
  const { error } = await supabaseAdmin.auth.admin.signOut(request.sessionToken, "local");
  if (error) {
    console.error("Supabase Auth sign-out failed", error.message);
    throw new HttpError(503, "La déconnexion sécurisée a échoué. Réessayez.", "AUTH_SIGN_OUT_FAILED");
  }
  clearSessionCookie(response);
  response.status(204).end();
});

app.get("/api/auth/me", requireAuth, (request, response) => {
  response.set("Cache-Control", "no-store");
  response.json({ user: publicUser(request.user) });
});

app.get("/api/account/avatar", requireAuth, async (request, response) => {
  if (!request.user.avatar_path) {
    throw new HttpError(404, "Aucune photo de profil n’est enregistrée.", "PROFILE_AVATAR_NOT_FOUND");
  }

  const { data, error } = await supabaseAdmin.storage
    .from(PROFILE_AVATAR_BUCKET)
    .download(request.user.avatar_path);
  if (error || !data) {
    console.error("Profile avatar download failed", error?.message || "Avatar object is missing.");
    throw new HttpError(503, "La photo de profil est temporairement indisponible.", "PROFILE_AVATAR_UNAVAILABLE");
  }

  const contentType = data.type.toLowerCase();
  if (!profileAvatarExtension(contentType)) {
    throw new HttpError(415, "Le format de la photo de profil n’est pas pris en charge.", "PROFILE_AVATAR_INVALID");
  }
  const image = Buffer.from(await data.arrayBuffer());
  response
    .status(200)
    .set({
      "Cache-Control": "private, max-age=300",
      "Content-Length": String(image.length),
      "Content-Type": contentType,
      "X-Content-Type-Options": "nosniff",
    })
    .send(image);
});

app.put(
  "/api/account/avatar",
  requireAuth,
  express.raw({
    type: "image/*",
    limit: MAX_PROFILE_AVATAR_BYTES,
  }),
  async (request, response) => {
    const contentType = (request.get("content-type") || "").split(";")[0].trim().toLowerCase();
    const detectedType = detectProfileAvatarMimeType(request.body);
    if (!profileAvatarExtension(contentType) || detectedType !== contentType) {
      throw new HttpError(415, "Choisissez une image JPG, PNG ou WebP valide.", "PROFILE_AVATAR_INVALID");
    }

    const bucket = supabaseAdmin.storage.from(PROFILE_AVATAR_BUCKET);
    const storagePath = `${request.authUser.id}/${randomUUID()}.${profileAvatarExtension(contentType)}`;
    const { error: uploadError } = await bucket.upload(storagePath, request.body, {
      cacheControl: "300",
      contentType,
      upsert: false,
    });
    if (uploadError) {
      console.error("Profile avatar upload failed", uploadError.message);
      throw new HttpError(503, "L’envoi de la photo a échoué. Réessayez.", "PROFILE_AVATAR_UPLOAD_FAILED");
    }

    let updated;
    try {
      updated = await db.transaction(async () => {
        await db.prepare(`
          UPDATE administrative_users
          SET avatar_path = ?, updated_at = now()
          WHERE id = ?
        `).run(storagePath, request.user.id);
        await recordAudit(request.user.id, "profile.avatar.updated", "administrative_user", request.user.id);
        return db.prepare("SELECT * FROM administrative_users WHERE id = ?").get(request.user.id);
      })();
    } catch (error) {
      const { error: cleanupError } = await bucket.remove([storagePath]);
      if (cleanupError) console.error("Unattached profile avatar cleanup failed", cleanupError.message);
      throw error;
    }

    if (request.user.avatar_path) {
      const { error: cleanupError } = await bucket.remove([request.user.avatar_path]);
      if (cleanupError) console.error("Previous profile avatar cleanup failed", cleanupError.message);
    }

    response.json({ user: publicUser(updated) });
  },
);

app.post("/api/auth/forgot-password", requestLimiter, async (request, response) => {
  const input = assertValid(z.object({ email: normalizedEmailSchema }), request.body);
  response.set("Cache-Control", "no-store");
  const genericResponse = { message: "Si un compte correspondant existe, un e-mail avec les instructions de réinitialisation sera envoyé." };
  const { error } = await createSupabaseAuthClient().auth.resetPasswordForEmail(input.email, {
    redirectTo: new URL("/reset-password", appOrigin).href,
  });
  if (error) {
    console.error("Supabase Auth password recovery failed", error.message);
    throw new HttpError(503, "Le service de récupération est temporairement indisponible.", "PASSWORD_RECOVERY_UNAVAILABLE");
  }
  response.json(genericResponse);
});

app.post("/api/auth/reset-password", resetLimiter, async (request, response) => {
  const input = assertValid(passwordSchema, request.body);
  const { data, error } = await supabaseAdmin.auth.getUser(input.token);
  if (error || !data.user) {
    throw new HttpError(400, "Ce lien est invalide ou a expiré. Demandez un nouveau lien.", "RESET_LINK_INVALID");
  }

  const profile = await db.prepare("SELECT id, status FROM administrative_users WHERE auth_user_id = ?").get(data.user.id);
  if (!profile || profile.status === "disabled") {
    throw new HttpError(403, "Ce compte ne peut pas réinitialiser son mot de passe.", "ACCOUNT_NOT_ACTIVE");
  }
  const updated = await supabaseAdmin.auth.admin.updateUserById(data.user.id, { password: input.password });
  if (updated.error) {
    console.error("Supabase Auth password reset failed", updated.error.message);
    throw new HttpError(503, "La modification du mot de passe a échoué. Réessayez.", "PASSWORD_RESET_FAILED");
  }
  const revoked = await supabaseAdmin.auth.admin.signOut(input.token, "global");
  if (revoked.error) {
    console.error("Supabase Auth session revocation failed", revoked.error.message);
    throw new HttpError(503, "Le mot de passe a changé, mais la fermeture des autres sessions a échoué.", "SESSION_REVOCATION_FAILED");
  }
  await recordAudit(profile.id, "password.reset", "administrative_user", profile.id);
  clearSessionCookie(response);
  response.json({ message: "Mot de passe modifié. Vous pouvez maintenant vous connecter." });
});

async function getEnrollmentTrend() {
  const monthlyCounts = await db.prepare(`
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
  return Array.from({ length: 6 }, () => {
    const month = `${monthCursor.getUTCFullYear()}-${String(monthCursor.getUTCMonth() + 1).padStart(2, "0")}`;
    const count = monthlyCountsByMonth.get(month) || 0;
    monthCursor.setUTCMonth(monthCursor.getUTCMonth() + 1);
    return { month, count };
  });
}

app.get("/api/dashboard/summary", requireAuth, async (request, response) => {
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
  const summary = await db.prepare(`
    SELECT
      (SELECT COUNT(*) FROM formations WHERE status != 'archived') AS formations,
      (SELECT COUNT(*) FROM administrative_users WHERE status = 'pending') AS pending_access,
      (SELECT COUNT(*) FROM enrollments WHERE status = 'pending') AS pending_enrollments,
      (SELECT COUNT(*) FROM enrollments) AS total_enrollments,
      (SELECT COUNT(*) FROM payments WHERE status = 'paid') AS paid_transactions
  `).get();
  const revenue = isFinance
    ? await db.prepare("SELECT currency, SUM(amount_cents) AS total_cents FROM payments WHERE status = 'paid' GROUP BY currency").all()
    : [];
  const recent = canViewEnrollmentDetails ? await db.prepare(`
    SELECT e.id, e.participant_name, e.status, e.created_at, f.title AS formation_title
    FROM enrollments e
    JOIN formations f ON f.id = e.formation_id
    ORDER BY e.created_at DESC
    LIMIT 6
  `).all() : [];
  const enrollmentTrend = await getEnrollmentTrend();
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
  const hourlyCounts = await db.prepare(`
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
  const enrollmentStatuses = await db.prepare(`
    SELECT status, COUNT(*) AS count
    FROM enrollments
    GROUP BY status
  `).all();
  const popularModules = await db.prepare(`
    SELECT selected_module AS module, COUNT(*) AS count
    FROM enrollments
    WHERE trim(selected_module) != ''
    GROUP BY selected_module
    ORDER BY count DESC, selected_module COLLATE NOCASE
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
const enrollmentDeleteManagers = requireRoles("ministre", "vice_ministre", "responsable_technique");
const trainingManagers = requireRoles(
  "ministre",
  "vice_ministre",
  "responsable_technique",
  "responsable_pedagogique",
  "charge_formation",
);
const financeRoles = requireRoles("ministre", "tresorier");
const administrativeRoles = requireRoles("ministre", "responsable_technique");
const activityReaders = requireRoles(...roles);
const activityManagers = requireRoles(
  "ministre",
  "vice_ministre",
  "dircab",
  "secretaire",
  "charge_formation",
  "communication",
  "responsable_pedagogique",
  "responsable_technique",
);
const activityApprovers = requireRoles("ministre", "vice_ministre");
const partnerReaders = requireRoles("ministre", "vice_ministre", "dircab", "communication");
const partnerManagers = requireRoles("ministre", "vice_ministre", "dircab", "communication");
const callReaders = requireRoles("ministre", "vice_ministre", "dircab", "secretaire", "communication");
const callManagers = requireRoles("ministre", "vice_ministre", "dircab", "communication");
const callApplicationReaders = requireRoles("ministre", "vice_ministre", "dircab", "secretaire");
const callApplicationReviewers = requireRoles("ministre", "vice_ministre", "dircab", "secretaire");
const newsReaders = requireRoles("ministre", "vice_ministre", "dircab", "secretaire", "communication");
const newsManagers = requireRoles("ministre", "vice_ministre", "dircab", "secretaire", "communication");
const newsApprovers = requireRoles("ministre", "vice_ministre");
const documentReaders = requireRoles("ministre", "vice_ministre", "dircab", "secretaire", "communication");
const documentManagers = requireRoles("ministre", "vice_ministre", "dircab", "secretaire", "communication");
const serviceReaders = requireRoles("ministre", "vice_ministre", "dircab", "secretaire", "charge_formation", "communication");
const serviceManagers = requireRoles("ministre", "vice_ministre", "dircab", "secretaire", "charge_formation", "communication");
const communityReaders = requireRoles("ministre", "vice_ministre", "dircab", "secretaire", "communication");
const communityManagers = requireRoles("ministre", "vice_ministre", "dircab", "secretaire", "communication");
const bokolaReaders = requireRoles("ministre", "vice_ministre", "dircab", "responsable_technique");
const bokolaManagers = requireRoles("ministre", "vice_ministre", "dircab");

app.get("/api/admin/users", requireAuth, accessReaders, async (request, response) => {
  const status = request.query.status;
  const query = typeof status === "string" && ["pending", "active", "disabled"].includes(status)
    ? await db.prepare("SELECT id, email, nom, postnom, prenom, telephone, role, status, created_at, approved_at FROM administrative_users WHERE status = ? ORDER BY created_at DESC").all(status)
    : await db.prepare("SELECT id, email, nom, postnom, prenom, telephone, role, status, created_at, approved_at FROM administrative_users ORDER BY created_at DESC").all();
  response.json({ users: query });
});

app.post("/api/admin/users", requireAuth, requireRoles("ministre"), async (request, response) => {
  const input = assertValid(createUserSchema, request.body);
  const { data, error } = await supabaseAdmin.auth.admin.createUser({
    email: input.email,
    password: input.password,
    email_confirm: true,
    user_metadata: {
      nom: input.nom,
      postnom: input.postnom,
      prenom: input.prenom,
      telephone: input.telephone,
    },
  });
  if (error) {
    if (error.code === "email_exists" || error.code === "user_already_exists") {
      throw new HttpError(409, "Un compte utilise déjà cette adresse e-mail.", "EMAIL_ALREADY_EXISTS");
    }
    console.error("Supabase Auth user creation failed", error.message);
    throw new HttpError(503, "La création du compte a échoué.", "AUTH_USER_CREATE_FAILED");
  }
  if (!data.user) throw new Error("Supabase Auth did not return the created user.");

  const profile = await db.prepare("SELECT id FROM administrative_users WHERE auth_user_id = ?").get(data.user.id);
  if (!profile) {
    const cleanup = await supabaseAdmin.auth.admin.deleteUser(data.user.id);
    if (cleanup.error) console.error("Could not remove an Auth user with no profile", cleanup.error.message);
    throw new Error("Supabase Auth created a user without its administrative profile.");
  }

  try {
    const createProfile = db.transaction(async () => {
      await db.prepare(`
        UPDATE administrative_users
        SET role = ?, status = 'active', approved_at = now(), approved_by = ?, updated_at = now()
        WHERE id = ?
      `).run(input.role, request.user.id, profile.id);
      await recordAudit(request.user.id, "access.created", "administrative_user", profile.id, { role: input.role });
    });
    await createProfile();
  } catch (error) {
    const cleanup = await supabaseAdmin.auth.admin.deleteUser(data.user.id);
    if (cleanup.error) console.error("Could not remove an incomplete Auth account", cleanup.error.message);
    throw error;
  }
  response.status(201).json({ message: "Le compte est actif. Son titulaire peut se connecter avec son adresse e-mail et son mot de passe.", id: profile.id });
});

app.patch("/api/admin/users/:id", requireAuth, accessManagers, async (request, response) => {
  const input = assertValid(z.object({
    status: z.enum(["pending", "active", "disabled"]).optional(),
    role: z.enum(roles).nullable().optional(),
  }).refine((value) => value.status !== undefined || value.role !== undefined, "Indiquez le statut ou le rôle à modifier."), request.body);

  const target = await db.prepare("SELECT id, role, status FROM administrative_users WHERE id = ?").get(request.params.id);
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
    await db.prepare("UPDATE administrative_users SET status = ?, approved_at = NULL, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?").run(nextStatus, target.id);
  } else {
    await db.prepare(`
      UPDATE administrative_users
      SET status = ?, role = ?, approved_at = CASE WHEN ? = 'active' THEN COALESCE(approved_at, strftime('%Y-%m-%dT%H:%M:%fZ', 'now')) ELSE NULL END,
          approved_by = CASE WHEN ? = 'active' THEN ? ELSE NULL END,
          updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
      WHERE id = ?
    `).run(nextStatus, nextRole, nextStatus, nextStatus, request.user.id, target.id);
  }
  await recordAudit(request.user.id, "access.updated", "administrative_user", target.id, input);
  response.json({ message: "Accès mis à jour." });
});

app.get("/api/formations", requireAuth, pedagogicalRoles, async (_request, response) => {
  const formations = await db.prepare(`
    SELECT f.*,
      (SELECT COUNT(*) FROM enrollments e WHERE e.formation_id = f.id AND e.status != 'cancelled') AS enrollment_count
    FROM formations f
    ORDER BY CASE f.status WHEN 'published' THEN 0 WHEN 'draft' THEN 1 ELSE 2 END, f.starts_on DESC
  `).all();
  response.json({ formations });
});

app.get("/api/activities", requireAuth, activityReaders, async (_request, response) => {
  const activities = await db.prepare(`
    SELECT a.*, creator.prenom || ' ' || creator.nom AS created_by_name,
      approver.prenom || ' ' || approver.nom AS approved_by_name
    FROM activities a
    JOIN administrative_users creator ON creator.id = a.created_by
    LEFT JOIN administrative_users approver ON approver.id = a.approved_by
    ORDER BY CASE a.status
      WHEN 'pending_review' THEN 0
      WHEN 'approved' THEN 1
      WHEN 'in_progress' THEN 2
      WHEN 'draft' THEN 3
      WHEN 'completed' THEN 4
      WHEN 'cancelled' THEN 5
      ELSE 6
    END, a.starts_at ASC, a.created_at DESC
  `).all();
  response.set("Cache-Control", "no-store");
  response.json({ activities });
});

app.post("/api/activities", requireAuth, activityManagers, async (request, response) => {
  const input = assertValid(activitySchema, request.body);
  const id = randomUUID();
  const reference = `ACT-${new Date().getFullYear()}-${id.slice(0, 8).toUpperCase()}`;
  const createActivity = db.transaction(async () => {
    await db.prepare(`
      INSERT INTO activities
        (id, reference, title, activity_type, description, starts_at, ends_at, location, target_audience, created_by)
      VALUES
        (@id, @reference, @title, @activityType, @description, @startsAt, @endsAt, @location, @targetAudience, @createdBy)
    `).run({ id, reference, ...input, createdBy: request.user.id });
    await recordAudit(request.user.id, "activity.created", "activity", id, { reference, activityType: input.activityType });
  });
  await createActivity();
  response.status(201).json({ id, reference, message: "L’activité a été enregistrée en brouillon." });
});

app.patch("/api/activities/:id", requireAuth, activityManagers, async (request, response) => {
  const input = assertValid(activityPatchSchema, request.body);
  const columns = {
    title: "title",
    activityType: "activity_type",
    description: "description",
    startsAt: "starts_at",
    endsAt: "ends_at",
    location: "location",
    targetAudience: "target_audience",
  };
  const updates = Object.entries(input);
  const assignments = updates.map(([key]) => `${columns[key]} = @${key}`);
  assignments.push("updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')");
  const bindings = Object.fromEntries([
    ...updates.map(([key, value]) => [key, value]),
    ["id", request.params.id],
  ]);
  const updateActivity = db.transaction(async () => {
    const current = await db.prepare("SELECT * FROM activities WHERE id = ?").get(request.params.id);
    if (!current) throw new HttpError(404, "Activité introuvable.", "ACTIVITY_NOT_FOUND");
    if (current.status !== "draft") {
      throw new HttpError(409, "Seule une activité en brouillon peut être modifiée. Renvoyez-la d’abord en brouillon si elle est en validation.", "ACTIVITY_NOT_EDITABLE");
    }

    const startsAt = input.startsAt ?? current.starts_at;
    const endsAt = input.endsAt ?? current.ends_at;
    if (endsAt <= startsAt) throw new HttpError(400, "La date de fin doit être après la date de début.", "INVALID_ACTIVITY_DATE_RANGE");
    const result = await db.prepare(`UPDATE activities SET ${assignments.join(", ")} WHERE id = @id AND status = 'draft'`).run(bindings);
    if (result.changes !== 1) {
      throw new HttpError(409, "L’activité a changé pendant la modification. Actualisez la page puis réessayez.", "ACTIVITY_UPDATE_CONFLICT");
    }
    await recordAudit(request.user.id, "activity.updated", "activity", current.id, { fields: updates.map(([key]) => key) });
  });
  await updateActivity();
  response.json({ message: "L’activité a été mise à jour." });
});

app.patch("/api/activities/:id/status", requireAuth, activityManagers, async (request, response) => {
  const { status } = assertValid(activityStatusSchema, request.body);
  const allowedTransitions = {
    draft: ["pending_review"],
    pending_review: ["draft", "approved"],
    approved: ["in_progress", "cancelled"],
    in_progress: ["completed", "cancelled"],
    completed: ["archived"],
    cancelled: ["archived"],
    archived: [],
  };
  const isLeadership = ["ministre", "vice_ministre"].includes(request.user.role);
  if (
    (status === "approved" || status === "archived" || status === "draft") &&
    !isLeadership
  ) {
    throw new HttpError(403, "Seul le Ministre ou la Vice-ministre peut valider, retourner ou archiver une activité.", "ACTIVITY_APPROVAL_REQUIRED");
  }

  const updateStatus = db.transaction(async () => {
    const current = await db.prepare("SELECT status FROM activities WHERE id = ?").get(request.params.id);
    if (!current) throw new HttpError(404, "Activité introuvable.", "ACTIVITY_NOT_FOUND");
    if (!allowedTransitions[current.status]?.includes(status)) {
      throw new HttpError(409, "Cette transition n’est pas autorisée depuis le statut actuel.", "ACTIVITY_TRANSITION_INVALID");
    }

    const now = new Date().toISOString();
    await db.prepare(`
      UPDATE activities
      SET status = ?,
          submitted_at = CASE WHEN ? = 'pending_review' THEN ? WHEN ? = 'draft' THEN NULL ELSE submitted_at END,
          approved_by = CASE WHEN ? = 'approved' THEN ? WHEN ? = 'draft' THEN NULL ELSE approved_by END,
          approved_at = CASE WHEN ? = 'approved' THEN ? WHEN ? = 'draft' THEN NULL ELSE approved_at END,
          completed_at = CASE WHEN ? = 'completed' THEN ? ELSE completed_at END,
          updated_at = ?
      WHERE id = ?
    `).run(
      status,
      status, now, status,
      status, request.user.id, status,
      status, now, status,
      status, now,
      now,
      request.params.id,
    );
    await recordAudit(request.user.id, "activity.status_changed", "activity", request.params.id, {
      from: current.status,
      to: status,
    });
    return current.status;
  });
  const previousStatus = await updateStatus();
  response.json({ message: "Le statut de l’activité a été mis à jour.", previousStatus, status });
});

app.get("/api/initiatives", requireAuth, activityReaders, async (_request, response) => {
  const initiatives = await db.prepare(`
    SELECT i.*, creator.prenom || ' ' || creator.nom AS created_by_name,
      approver.prenom || ' ' || approver.nom AS approved_by_name
    FROM initiatives i
    JOIN administrative_users creator ON creator.id = i.created_by
    LEFT JOIN administrative_users approver ON approver.id = i.approved_by
    ORDER BY CASE i.status
      WHEN 'pending_review' THEN 0
      WHEN 'in_progress' THEN 1
      WHEN 'paused' THEN 2
      WHEN 'approved' THEN 3
      WHEN 'draft' THEN 4
      WHEN 'completed' THEN 5
      WHEN 'cancelled' THEN 6
      ELSE 7
    END, i.starts_on ASC, i.created_at DESC
  `).all();
  response.set("Cache-Control", "no-store");
  response.json({ initiatives });
});

app.post("/api/initiatives", requireAuth, activityManagers, async (request, response) => {
  const input = assertValid(initiativeSchema, request.body);
  const id = randomUUID();
  const referencePrefix = input.initiativeType === "program" ? "PRG" : "PRJ";
  const reference = `${referencePrefix}-${new Date().getFullYear()}-${id.slice(0, 8).toUpperCase()}`;
  const createInitiative = db.transaction(async () => {
    await db.prepare(`
      INSERT INTO initiatives
        (id, reference, initiative_type, title, thematic_area, objective, description, responsible, starts_on, ends_on, created_by)
      VALUES
        (@id, @reference, @initiativeType, @title, @thematicArea, @objective, @description, @responsible, @startsOn, @endsOn, @createdBy)
    `).run({ id, reference, ...input, createdBy: request.user.id });
    await recordAudit(request.user.id, "initiative.created", "initiative", id, {
      reference,
      initiativeType: input.initiativeType,
      thematicArea: input.thematicArea,
    });
  });
  await createInitiative();
  response.status(201).json({ id, reference, message: "Le programme ou projet a été enregistré en brouillon." });
});

app.patch("/api/initiatives/:id", requireAuth, activityManagers, async (request, response) => {
  const input = assertValid(initiativePatchSchema, request.body);
  const columns = {
    initiativeType: "initiative_type",
    title: "title",
    thematicArea: "thematic_area",
    objective: "objective",
    description: "description",
    responsible: "responsible",
    startsOn: "starts_on",
    endsOn: "ends_on",
  };
  const updates = Object.entries(input);
  const assignments = updates.map(([key]) => `${columns[key]} = @${key}`);
  assignments.push("updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')");
  const bindings = Object.fromEntries([...updates, ["id", request.params.id]]);
  const updateInitiative = db.transaction(async () => {
    const current = await db.prepare("SELECT * FROM initiatives WHERE id = ?").get(request.params.id);
    if (!current) throw new HttpError(404, "Programme ou projet introuvable.", "INITIATIVE_NOT_FOUND");
    if (current.status !== "draft") {
      throw new HttpError(409, "Seul un brouillon peut être modifié. Le leadership peut le renvoyer en brouillon si nécessaire.", "INITIATIVE_NOT_EDITABLE");
    }

    const startsOn = input.startsOn ?? current.starts_on;
    const endsOn = input.endsOn ?? current.ends_on;
    if (endsOn < startsOn) throw new HttpError(400, "La date de fin doit être postérieure ou égale à la date de début.", "INVALID_INITIATIVE_DATE_RANGE");
    const result = await db.prepare(`UPDATE initiatives SET ${assignments.join(", ")} WHERE id = @id AND status = 'draft'`).run(bindings);
    if (result.changes !== 1) {
      throw new HttpError(409, "Le dossier a changé pendant la modification. Actualisez la page puis réessayez.", "INITIATIVE_UPDATE_CONFLICT");
    }
    await recordAudit(request.user.id, "initiative.updated", "initiative", current.id, { fields: updates.map(([key]) => key) });
  });
  await updateInitiative();
  response.json({ message: "Le dossier a été mis à jour." });
});

app.patch("/api/initiatives/:id/status", requireAuth, activityManagers, async (request, response) => {
  const { status } = assertValid(initiativeStatusSchema, request.body);
  const allowedTransitions = {
    draft: ["pending_review"],
    pending_review: ["draft", "approved"],
    approved: ["in_progress", "cancelled"],
    in_progress: ["paused", "completed", "cancelled"],
    paused: ["in_progress", "cancelled"],
    completed: ["archived"],
    cancelled: ["archived"],
    archived: [],
  };
  const isLeadership = ["ministre", "vice_ministre"].includes(request.user.role);
  if (["approved", "archived", "draft"].includes(status) && !isLeadership) {
    throw new HttpError(403, "Seul le Ministre ou la Vice-ministre peut valider, retourner ou archiver un dossier.", "INITIATIVE_APPROVAL_REQUIRED");
  }

  const updateStatus = db.transaction(async () => {
    const current = await db.prepare("SELECT status FROM initiatives WHERE id = ?").get(request.params.id);
    if (!current) throw new HttpError(404, "Programme ou projet introuvable.", "INITIATIVE_NOT_FOUND");
    if (!allowedTransitions[current.status]?.includes(status)) {
      throw new HttpError(409, "Cette transition n’est pas autorisée depuis le statut actuel.", "INITIATIVE_TRANSITION_INVALID");
    }

    const now = new Date().toISOString();
    await db.prepare(`
      UPDATE initiatives
      SET status = ?,
          submitted_at = CASE WHEN ? = 'pending_review' THEN ? WHEN ? = 'draft' THEN NULL ELSE submitted_at END,
          approved_by = CASE WHEN ? = 'approved' THEN ? WHEN ? = 'draft' THEN NULL ELSE approved_by END,
          approved_at = CASE WHEN ? = 'approved' THEN ? WHEN ? = 'draft' THEN NULL ELSE approved_at END,
          progress_percentage = CASE WHEN ? = 'completed' THEN 100 ELSE progress_percentage END,
          completed_at = CASE WHEN ? = 'completed' THEN ? ELSE completed_at END,
          archived_at = CASE WHEN ? = 'archived' THEN ? ELSE archived_at END,
          updated_at = ?
      WHERE id = ?
    `).run(
      status,
      status, now, status,
      status, request.user.id, status,
      status, now, status,
      status,
      status, now,
      status, now,
      now,
      request.params.id,
    );
    await recordAudit(request.user.id, "initiative.status_changed", "initiative", request.params.id, {
      from: current.status,
      to: status,
    });
    return current.status;
  });
  const previousStatus = await updateStatus();
  response.json({ message: "Le statut du dossier a été mis à jour.", previousStatus, status });
});

app.patch("/api/initiatives/:id/progress", requireAuth, activityManagers, async (request, response) => {
  const { progressPercentage } = assertValid(initiativeProgressSchema, request.body);
  const updateProgress = db.transaction(async () => {
    const current = await db.prepare("SELECT status, progress_percentage FROM initiatives WHERE id = ?").get(request.params.id);
    if (!current) throw new HttpError(404, "Programme ou projet introuvable.", "INITIATIVE_NOT_FOUND");
    if (!["in_progress", "paused"].includes(current.status)) {
      throw new HttpError(409, "L’avancement ne peut être actualisé que lorsque le dossier est en cours ou en pause.", "INITIATIVE_PROGRESS_NOT_EDITABLE");
    }
    await db.prepare("UPDATE initiatives SET progress_percentage = ?, updated_at = ? WHERE id = ?").run(progressPercentage, new Date().toISOString(), request.params.id);
    await recordAudit(request.user.id, "initiative.progress_updated", "initiative", request.params.id, {
      from: current.progress_percentage,
      to: progressPercentage,
    });
  });
  await updateProgress();
  response.json({ message: "L’avancement du dossier a été actualisé.", progressPercentage });
});

app.get("/api/partners", requireAuth, partnerReaders, async (_request, response) => {
  const partners = await db.prepare(`
    SELECT p.*, creator.prenom || ' ' || creator.nom AS created_by_name,
      approver.prenom || ' ' || approver.nom AS approved_by_name
    FROM partners p
    JOIN administrative_users creator ON creator.id = p.created_by
    LEFT JOIN administrative_users approver ON approver.id = p.approved_by
    ORDER BY CASE p.status
      WHEN 'agreement_pending' THEN 0
      WHEN 'in_discussion' THEN 1
      WHEN 'prospect' THEN 2
      WHEN 'active' THEN 3
      WHEN 'closed' THEN 4
      ELSE 5
    END, p.next_follow_up_on IS NULL, p.next_follow_up_on ASC, p.organization COLLATE NOCASE
  `).all();
  response.set("Cache-Control", "no-store");
  response.json({ partners });
});

app.post("/api/partners", requireAuth, partnerManagers, async (request, response) => {
  const input = assertValid(partnerSchema, request.body);
  const id = randomUUID();
  const reference = `PART-${new Date().getFullYear()}-${id.slice(0, 8).toUpperCase()}`;
  const createPartner = db.transaction(async () => {
    await db.prepare(`
      INSERT INTO partners
        (id, reference, organization, partner_type, country, website, contact_name, contact_email, contact_phone,
          scope, notes, last_contact_on, next_follow_up_on, created_by)
      VALUES
        (@id, @reference, @organization, @partnerType, @country, @website, @contactName, @contactEmail, @contactPhone,
          @scope, @notes, @lastContactOn, @nextFollowUpOn, @createdBy)
    `).run({ id, reference, ...input, createdBy: request.user.id });
    await recordAudit(request.user.id, "partner.created", "partner", id, { reference, partnerType: input.partnerType });
  });
  await createPartner();
  response.status(201).json({ id, reference, message: "Le partenaire a été enregistré comme prospect." });
});

app.patch("/api/partners/:id", requireAuth, partnerManagers, async (request, response) => {
  const input = assertValid(partnerPatchSchema, request.body);
  const columns = {
    organization: "organization",
    partnerType: "partner_type",
    country: "country",
    website: "website",
    contactName: "contact_name",
    contactEmail: "contact_email",
    contactPhone: "contact_phone",
    scope: "scope",
    notes: "notes",
    lastContactOn: "last_contact_on",
    nextFollowUpOn: "next_follow_up_on",
  };
  const updates = Object.entries(input);
  const assignments = updates.map(([key]) => `${columns[key]} = @${key}`);
  assignments.push("updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')");
  const bindings = Object.fromEntries([...updates, ["id", request.params.id]]);
  const updatePartner = db.transaction(async () => {
    const current = await db.prepare("SELECT * FROM partners WHERE id = ?").get(request.params.id);
    if (!current) throw new HttpError(404, "Partenaire introuvable.", "PARTNER_NOT_FOUND");
    if (["closed", "archived"].includes(current.status)) {
      throw new HttpError(409, "Un partenariat clôturé ou archivé ne peut plus être modifié.", "PARTNER_NOT_EDITABLE");
    }

    const lastContactOn = Object.hasOwn(input, "lastContactOn") ? input.lastContactOn : current.last_contact_on;
    const nextFollowUpOn = Object.hasOwn(input, "nextFollowUpOn") ? input.nextFollowUpOn : current.next_follow_up_on;
    if (lastContactOn && nextFollowUpOn && nextFollowUpOn < lastContactOn) {
      throw new HttpError(400, "La date de relance doit être postérieure ou égale au dernier contact.", "INVALID_PARTNER_FOLLOW_UP");
    }
    const result = await db.prepare(`UPDATE partners SET ${assignments.join(", ")} WHERE id = @id AND status NOT IN ('closed', 'archived')`).run(bindings);
    if (result.changes !== 1) {
      throw new HttpError(409, "Le dossier a changé pendant la modification. Actualisez la page puis réessayez.", "PARTNER_UPDATE_CONFLICT");
    }
    await recordAudit(request.user.id, "partner.updated", "partner", current.id, { fields: updates.map(([key]) => key) });
  });
  await updatePartner();
  response.json({ message: "Le dossier partenaire a été mis à jour." });
});

app.patch("/api/partners/:id/status", requireAuth, partnerManagers, async (request, response) => {
  const { status } = assertValid(partnerStatusSchema, request.body);
  const allowedTransitions = {
    prospect: ["in_discussion", "closed"],
    in_discussion: ["prospect", "agreement_pending", "closed"],
    agreement_pending: ["active", "in_discussion", "closed"],
    active: ["closed"],
    closed: ["archived"],
    archived: [],
  };
  const isLeadership = ["ministre", "vice_ministre"].includes(request.user.role);
  if (["active", "archived"].includes(status) && !isLeadership) {
    throw new HttpError(403, "Seul le Ministre ou la Vice-ministre peut activer ou archiver un partenariat.", "PARTNER_APPROVAL_REQUIRED");
  }

  const updateStatus = db.transaction(async () => {
    const current = await db.prepare("SELECT status FROM partners WHERE id = ?").get(request.params.id);
    if (!current) throw new HttpError(404, "Partenaire introuvable.", "PARTNER_NOT_FOUND");
    if (!allowedTransitions[current.status]?.includes(status)) {
      throw new HttpError(409, "Cette transition n’est pas autorisée depuis le statut actuel.", "PARTNER_TRANSITION_INVALID");
    }

    const now = new Date().toISOString();
    await db.prepare(`
      UPDATE partners
      SET status = ?,
          approved_by = CASE WHEN ? = 'active' THEN ? ELSE approved_by END,
          activated_at = CASE WHEN ? = 'active' THEN ? ELSE activated_at END,
          closed_at = CASE WHEN ? = 'closed' THEN ? ELSE closed_at END,
          archived_at = CASE WHEN ? = 'archived' THEN ? ELSE archived_at END,
          updated_at = ?
      WHERE id = ?
    `).run(
      status,
      status, request.user.id,
      status, now,
      status, now,
      status, now,
      now,
      request.params.id,
    );
    await recordAudit(request.user.id, "partner.status_changed", "partner", request.params.id, {
      from: current.status,
      to: status,
    });
    return current.status;
  });
  const previousStatus = await updateStatus();
  response.json({ message: "Le statut du partenariat a été actualisé.", previousStatus, status });
});

app.get("/api/calls", requireAuth, callReaders, async (_request, response) => {
  const calls = await db.prepare(`
    SELECT c.*, creator.prenom || ' ' || creator.nom AS created_by_name,
      approver.prenom || ' ' || approver.nom AS approved_by_name,
      (SELECT COUNT(*) FROM call_applications a WHERE a.call_id = c.id) AS application_count
    FROM participation_calls c
    JOIN administrative_users creator ON creator.id = c.created_by
    LEFT JOIN administrative_users approver ON approver.id = c.approved_by
    ORDER BY CASE c.status
      WHEN 'pending_review' THEN 0
      WHEN 'published' THEN 1
      WHEN 'draft' THEN 2
      WHEN 'closed' THEN 3
      ELSE 4
    END, c.closes_on ASC, c.created_at DESC
  `).all();
  response.set("Cache-Control", "no-store");
  response.json({ calls });
});

app.post("/api/calls", requireAuth, callManagers, async (request, response) => {
  const input = assertValid(callSchema, request.body);
  const id = randomUUID();
  const reference = `AP-${new Date().getFullYear()}-${id.slice(0, 8).toUpperCase()}`;
  const createCall = db.transaction(async () => {
    await db.prepare(`
      INSERT INTO participation_calls
        (id, reference, call_type, title, summary, description, eligibility, instructions, opens_on, closes_on, created_by)
      VALUES
        (@id, @reference, @callType, @title, @summary, @description, @eligibility, @instructions, @opensOn, @closesOn, @createdBy)
    `).run({ id, reference, ...input, createdBy: request.user.id });
    await recordAudit(request.user.id, "call.created", "participation_call", id, { reference, callType: input.callType });
  });
  await createCall();
  response.status(201).json({ id, reference, message: "L’appel a été enregistré en brouillon." });
});

app.patch("/api/calls/:id", requireAuth, callManagers, async (request, response) => {
  const input = assertValid(callPatchSchema, request.body);
  const columns = {
    callType: "call_type",
    title: "title",
    summary: "summary",
    description: "description",
    eligibility: "eligibility",
    instructions: "instructions",
    opensOn: "opens_on",
    closesOn: "closes_on",
  };
  const updates = Object.entries(input);
  const assignments = updates.map(([key]) => `${columns[key]} = @${key}`);
  assignments.push("updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')");
  const bindings = Object.fromEntries([...updates, ["id", request.params.id]]);
  const updateCall = db.transaction(async () => {
    const current = await db.prepare("SELECT * FROM participation_calls WHERE id = ?").get(request.params.id);
    if (!current) throw new HttpError(404, "Appel introuvable.", "CALL_NOT_FOUND");
    if (current.status !== "draft") {
      throw new HttpError(409, "Seul un brouillon peut être modifié. Le leadership peut le renvoyer en brouillon.", "CALL_NOT_EDITABLE");
    }
    const opensOn = input.opensOn ?? current.opens_on;
    const closesOn = input.closesOn ?? current.closes_on;
    if (closesOn < opensOn) {
      throw new HttpError(400, "La date de clôture doit être postérieure ou égale à la date d’ouverture.", "INVALID_CALL_DATE_RANGE");
    }
    const result = await db.prepare(`UPDATE participation_calls SET ${assignments.join(", ")} WHERE id = @id AND status = 'draft'`).run(bindings);
    if (result.changes !== 1) {
      throw new HttpError(409, "L’appel a changé pendant la modification. Actualisez la page puis réessayez.", "CALL_UPDATE_CONFLICT");
    }
    await recordAudit(request.user.id, "call.updated", "participation_call", current.id, { fields: updates.map(([key]) => key) });
  });
  await updateCall();
  response.json({ message: "L’appel a été mis à jour." });
});

app.patch("/api/calls/:id/status", requireAuth, callManagers, async (request, response) => {
  const { status } = assertValid(callStatusSchema, request.body);
  const allowedTransitions = {
    draft: ["pending_review"],
    pending_review: ["draft", "published"],
    published: ["closed"],
    closed: ["archived"],
    archived: [],
  };
  const isLeadership = ["ministre", "vice_ministre"].includes(request.user.role);
  if (["published", "archived"].includes(status) && !isLeadership) {
    throw new HttpError(403, "Seul le Ministre ou la Vice-ministre peut publier ou archiver un appel.", "CALL_APPROVAL_REQUIRED");
  }

  const updateStatus = db.transaction(async () => {
    const current = await db.prepare("SELECT status FROM participation_calls WHERE id = ?").get(request.params.id);
    if (!current) throw new HttpError(404, "Appel introuvable.", "CALL_NOT_FOUND");
    if (!allowedTransitions[current.status]?.includes(status)) {
      throw new HttpError(409, "Cette transition n’est pas autorisée depuis le statut actuel.", "CALL_TRANSITION_INVALID");
    }
    const now = new Date().toISOString();
    await db.prepare(`
      UPDATE participation_calls
      SET status = ?,
          submitted_at = CASE WHEN ? = 'pending_review' THEN ? WHEN ? = 'draft' THEN NULL ELSE submitted_at END,
          approved_by = CASE WHEN ? = 'published' THEN ? WHEN ? = 'draft' THEN NULL ELSE approved_by END,
          approved_at = CASE WHEN ? = 'published' THEN ? WHEN ? = 'draft' THEN NULL ELSE approved_at END,
          published_at = CASE WHEN ? = 'published' THEN ? WHEN ? = 'draft' THEN NULL ELSE published_at END,
          closed_at = CASE WHEN ? = 'closed' THEN ? ELSE closed_at END,
          archived_at = CASE WHEN ? = 'archived' THEN ? ELSE archived_at END,
          updated_at = ?
      WHERE id = ?
    `).run(
      status,
      status, now, status,
      status, request.user.id, status,
      status, now, status,
      status, now, status,
      status, now,
      status, now,
      now,
      request.params.id,
    );
    await recordAudit(request.user.id, "call.status_changed", "participation_call", request.params.id, {
      from: current.status,
      to: status,
    });
    return current.status;
  });
  const previousStatus = await updateStatus();
  response.json({ message: "Le statut de l’appel a été actualisé.", previousStatus, status });
});

app.get("/api/calls/:id/applications", requireAuth, callApplicationReaders, async (request, response) => {
  const call = await db.prepare("SELECT id FROM participation_calls WHERE id = ?").get(request.params.id);
  if (!call) throw new HttpError(404, "Appel introuvable.", "CALL_NOT_FOUND");
  const applications = await db.prepare(`
    SELECT id, reference, call_id, full_name, email, phone, organization, motivation, status, created_at
    FROM call_applications
    WHERE call_id = ?
    ORDER BY created_at DESC
  `).all(request.params.id);
  response.set("Cache-Control", "no-store");
  response.json({ applications });
});

app.patch("/api/call-applications/:id/status", requireAuth, callApplicationReviewers, async (request, response) => {
  const { status } = assertValid(callApplicationStatusSchema, request.body);
  const isLeadership = ["ministre", "vice_ministre"].includes(request.user.role);
  if (["accepted", "declined"].includes(status) && !isLeadership) {
    throw new HttpError(403, "Seul le Ministre ou la Vice-ministre peut rendre la décision finale.", "APPLICATION_DECISION_REQUIRED");
  }
  const allowedTransitions = {
    submitted: ["reviewing"],
    reviewing: ["shortlisted", "accepted", "declined"],
    shortlisted: ["reviewing", "accepted", "declined"],
    accepted: [],
    declined: [],
  };
  const updateStatus = db.transaction(async () => {
    const current = await db.prepare("SELECT status FROM call_applications WHERE id = ?").get(request.params.id);
    if (!current) throw new HttpError(404, "Candidature introuvable.", "APPLICATION_NOT_FOUND");
    if (!allowedTransitions[current.status]?.includes(status)) {
      throw new HttpError(409, "Cette transition n’est pas autorisée depuis le statut actuel.", "APPLICATION_TRANSITION_INVALID");
    }
    await db.prepare("UPDATE call_applications SET status = ?, reviewed_by = ?, updated_at = ? WHERE id = ?")
      .run(status, request.user.id, new Date().toISOString(), request.params.id);
    await recordAudit(request.user.id, "call_application.status_changed", "call_application", request.params.id, {
      from: current.status,
      to: status,
    });
    return current.status;
  });
  const previousStatus = await updateStatus();
  response.json({ message: "Le statut de la candidature a été actualisé.", previousStatus, status });
});

app.get("/api/public/calls", async (_request, response) => {
  const today = institutionDate();
  const calls = await db.prepare(`
    SELECT reference, call_type, title, summary, description, eligibility, instructions, opens_on, closes_on
    FROM participation_calls
    WHERE status = 'published' AND closes_on >= ?
    ORDER BY opens_on ASC, created_at DESC
  `).all(today);
  response.set("Cache-Control", "no-store");
  response.json({ calls: calls.map((call) => ({ ...call, is_open: call.opens_on <= today })) });
});

app.get("/api/public/calls/:reference", async (request, response) => {
  const today = institutionDate();
  const call = await db.prepare(`
    SELECT reference, call_type, title, summary, description, eligibility, instructions, opens_on, closes_on
    FROM participation_calls
    WHERE reference = ? COLLATE NOCASE AND status = 'published' AND closes_on >= ?
  `).get(request.params.reference, today);
  if (!call) throw new HttpError(404, "Cet appel n’est plus disponible.", "CALL_UNAVAILABLE");
  response.set("Cache-Control", "no-store");
  response.json({ call: { ...call, is_open: call.opens_on <= today } });
});

app.post("/api/public/calls/:reference/applications", callApplicationLimiter, async (request, response) => {
  const input = assertValid(callApplicationSchema, request.body);
  if (input.website) throw new HttpError(400, "Impossible de traiter cette candidature.", "INVALID_SUBMISSION");
  const today = institutionDate();
  const id = randomUUID();
  const reference = `CAND-${new Date().getFullYear()}-${id.slice(0, 8).toUpperCase()}`;
  try {
    const submitApplication = db.transaction(async () => {
      const call = await db.prepare(`
        SELECT id, reference FROM participation_calls
        WHERE reference = ? COLLATE NOCASE AND status = 'published' AND opens_on <= ? AND closes_on >= ?
      `).get(request.params.reference, today, today);
      if (!call) throw new HttpError(409, "Cet appel n’est pas ouvert aux candidatures.", "CALL_NOT_OPEN");

      const createdAt = new Date().toISOString();
      await db.prepare(`
        INSERT INTO call_applications
          (id, reference, call_id, full_name, email, phone, organization, motivation, privacy_consented_at, created_at, updated_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id,
        reference,
        call.id,
        input.fullName,
        input.email,
        input.phone,
        input.organization,
        input.motivation,
        createdAt,
        createdAt,
        createdAt,
      );
      await recordAudit(null, "call_application.submitted", "call_application", id, { callReference: call.reference });
    });
    await submitApplication();
  } catch (error) {
    if (error.code === "DATABASE_CONSTRAINT_UNIQUE") {
      throw new HttpError(409, "Une candidature a déjà été déposée avec cette adresse pour cet appel.", "APPLICATION_ALREADY_EXISTS");
    }
    throw error;
  }
  response.status(201).json({
    reference,
    message: "Votre candidature a été enregistrée. Conservez cette référence pour vos échanges avec l’équipe.",
  });
});

function newsSlug(value) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80) || "actualite";
}

app.post("/api/news/media/upload-url", requireAuth, newsManagers, async (request, response) => {
  const input = assertValid(newsMediaUploadSchema, request.body);
  const contentType = input.contentType.toLowerCase();
  if (!isSupportedNewsMedia(contentType, input.size)) {
    throw new HttpError(415, "Choisissez une photo JPG, PNG, WebP ou GIF, ou une vidéo MP4, WebM ou MOV.", "NEWS_MEDIA_INVALID");
  }

  const extension = newsMediaExtension(contentType);
  const storagePath = `news/${request.user.id}/${randomUUID()}.${extension}`;
  const bucket = supabaseAdmin.storage.from(NEWS_MEDIA_BUCKET);
  const { data, error } = await bucket.createSignedUploadUrl(storagePath);
  if (error || !data) {
    console.error("News media signed upload URL failed", error?.message || "Signed upload URL is missing.");
    throw new HttpError(503, "La préparation de l’envoi du média a échoué. Réessayez.", "NEWS_MEDIA_UPLOAD_URL_FAILED");
  }

  response.json({
    uploadUrl: data.signedUrl,
    path: storagePath,
    publicUrl: bucket.getPublicUrl(storagePath).data.publicUrl,
    contentType,
  });
});

app.get("/api/news", requireAuth, newsReaders, async (_request, response) => {
  const news = await db.prepare(`
    SELECT n.*, creator.prenom || ' ' || creator.nom AS created_by_name,
      approver.prenom || ' ' || approver.nom AS approved_by_name
    FROM institutional_news n
    JOIN administrative_users creator ON creator.id = n.created_by
    LEFT JOIN administrative_users approver ON approver.id = n.approved_by
    ORDER BY CASE n.status
      WHEN 'pending_review' THEN 0
      WHEN 'published' THEN 1
      WHEN 'draft' THEN 2
      ELSE 3
    END, n.created_at DESC
  `).all();
  response.set("Cache-Control", "no-store");
  response.json({ news });
});

app.post("/api/news", requireAuth, newsManagers, async (request, response) => {
  const input = assertValid(newsSchema, request.body);
  const id = randomUUID();
  const reference = `ACTU-${new Date().getFullYear()}-${id.slice(0, 8).toUpperCase()}`;
  const slug = `${newsSlug(input.title)}-${id.slice(0, 8).toLowerCase()}`;
  const createNews = db.transaction(async () => {
    await db.prepare(`
      INSERT INTO institutional_news
        (id, reference, slug, category, title, summary, body, is_featured, media_json, created_by)
      VALUES
        (@id, @reference, @slug, @category, @title, @summary, @body, @isFeatured, @mediaJson, @createdBy)
    `).run({
      id,
      reference,
      slug,
      ...input,
      mediaJson: JSON.stringify(input.media),
      isFeatured: input.isFeatured,
      createdBy: request.user.id,
    });
    await recordAudit(request.user.id, "news.created", "institutional_news", id, { reference, category: input.category });
  });
  await createNews();
  response.status(201).json({ id, reference, slug, message: "L’actualité a été enregistrée en brouillon." });
});

app.patch("/api/news/:id", requireAuth, newsManagers, async (request, response) => {
  const input = assertValid(newsPatchSchema, request.body);
  const columns = {
    category: "category",
    title: "title",
    summary: "summary",
    body: "body",
    isFeatured: "is_featured",
    media: "media_json",
  };
  const updates = Object.entries(input);
  const assignments = updates.map(([key]) => `${columns[key]} = @${key}`);
  assignments.push("updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')");
  const bindings = Object.fromEntries(updates.map(([key, value]) => [
    key,
    key === "media" ? JSON.stringify(value) : value,
  ]));
  bindings.id = request.params.id;
  const updateNews = db.transaction(async () => {
    const current = await db.prepare("SELECT * FROM institutional_news WHERE id = ?").get(request.params.id);
    if (!current) throw new HttpError(404, "Actualité introuvable.", "NEWS_NOT_FOUND");
    if (!["draft", "pending_review"].includes(current.status)) {
      throw new HttpError(409, "Une actualité publiée ou archivée ne peut plus être modifiée.", "NEWS_NOT_EDITABLE");
    }
    const result = await db.prepare(`UPDATE institutional_news SET ${assignments.join(", ")} WHERE id = @id AND status IN ('draft', 'pending_review')`).run(bindings);
    if (result.changes !== 1) {
      throw new HttpError(409, "L’actualité a changé pendant la modification. Actualisez la page puis réessayez.", "NEWS_UPDATE_CONFLICT");
    }
    await recordAudit(request.user.id, "news.updated", "institutional_news", current.id, { fields: updates.map(([key]) => key) });
    return Array.isArray(current.media_json) ? current.media_json : [];
  });
  const previousMedia = await updateNews();
  if (input.media) {
    const retainedPaths = new Set(input.media.map((item) => item.path));
    const removedPaths = previousMedia
      .filter((item) => !retainedPaths.has(item.path))
      .map((item) => item.path);
    if (removedPaths.length) {
      const { error: cleanupError } = await supabaseAdmin.storage
        .from(NEWS_MEDIA_BUCKET)
        .remove(removedPaths);
      if (cleanupError) {
        console.error("Removed news media cleanup failed", cleanupError.message);
      }
    }
  }
  response.json({ message: "L’actualité a été mise à jour." });
});

app.patch("/api/news/:id/status", requireAuth, newsManagers, async (request, response) => {
  const { status } = assertValid(newsStatusSchema, request.body);
  const isLeadership = ["ministre", "vice_ministre"].includes(request.user.role);
  if (["published", "archived"].includes(status) && !isLeadership) {
    throw new HttpError(403, "Seul le Ministre ou la Vice-ministre peut publier ou archiver une actualité.", "NEWS_APPROVAL_REQUIRED");
  }
  const allowedTransitions = {
    draft: isLeadership ? ["pending_review", "published"] : ["pending_review"],
    pending_review: ["draft", "published"],
    published: ["archived"],
    archived: [],
  };
  const updateStatus = db.transaction(async () => {
    const current = await db.prepare("SELECT status FROM institutional_news WHERE id = ?").get(request.params.id);
    if (!current) throw new HttpError(404, "Actualité introuvable.", "NEWS_NOT_FOUND");
    if (!allowedTransitions[current.status]?.includes(status)) {
      throw new HttpError(409, "Cette transition n’est pas autorisée depuis le statut actuel.", "NEWS_TRANSITION_INVALID");
    }
    const now = new Date().toISOString();
    await db.prepare(`
      UPDATE institutional_news
      SET status = ?,
          submitted_at = CASE WHEN ? = 'pending_review' THEN ? WHEN ? = 'draft' THEN NULL ELSE submitted_at END,
          approved_by = CASE WHEN ? = 'published' THEN ? WHEN ? = 'draft' THEN NULL ELSE approved_by END,
          approved_at = CASE WHEN ? = 'published' THEN ? WHEN ? = 'draft' THEN NULL ELSE approved_at END,
          published_at = CASE WHEN ? = 'published' THEN ? ELSE published_at END,
          archived_at = CASE WHEN ? = 'archived' THEN ? ELSE archived_at END,
          updated_at = ?
      WHERE id = ?
    `).run(
      status,
      status, now, status,
      status, request.user.id, status,
      status, now, status,
      status, now,
      status, now,
      now,
      request.params.id,
    );
    await recordAudit(request.user.id, "news.status_changed", "institutional_news", request.params.id, { from: current.status, to: status });
  });
  await updateStatus();
  response.json({ message: "Le statut de l’actualité a été actualisé.", status });
});

app.get("/api/public/news", async (_request, response) => {
  const today = institutionDate();
  const news = await db.prepare(`
    SELECT reference, slug, category, title, summary, is_featured, media_json, published_at
    FROM institutional_news
    WHERE status = 'published'
      AND (published_at AT TIME ZONE 'Africa/Kinshasa')::date <= ?::date
    ORDER BY is_featured DESC, published_at DESC
  `).all(today);
  setPublicCache(response, 30);
  response.json({ news });
});

app.get("/api/public/news/:slug", async (request, response) => {
  const today = institutionDate();
  const news = await db.prepare(`
    SELECT reference, slug, category, title, summary, body, is_featured, media_json, published_at
    FROM institutional_news
    WHERE slug = ? COLLATE NOCASE
      AND status = 'published'
      AND (published_at AT TIME ZONE 'Africa/Kinshasa')::date <= ?::date
  `).get(request.params.slug, today);
  if (!news) throw new HttpError(404, "Cette actualité n’est pas disponible.", "NEWS_UNAVAILABLE");
  setPublicCache(response, 30);
  response.json({ news });
});

function documentSlug(value) {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80) || "document";
}

app.get("/api/documents", requireAuth, documentReaders, async (_request, response) => {
  const documents = await db.prepare(`
    SELECT d.*, creator.prenom || ' ' || creator.nom AS created_by_name,
      approver.prenom || ' ' || approver.nom AS approved_by_name
    FROM official_documents d
    JOIN administrative_users creator ON creator.id = d.created_by
    LEFT JOIN administrative_users approver ON approver.id = d.approved_by
    ORDER BY CASE d.status
      WHEN 'pending_review' THEN 0
      WHEN 'published' THEN 1
      WHEN 'draft' THEN 2
      ELSE 3
    END, d.effective_date DESC, d.created_at DESC
  `).all();
  response.set("Cache-Control", "no-store");
  response.json({ documents });
});

app.post("/api/documents", requireAuth, documentManagers, async (request, response) => {
  const input = assertValid(documentSchema, request.body);
  const id = randomUUID();
  const reference = `DOC-${new Date().getFullYear()}-${id.slice(0, 8).toUpperCase()}`;
  const slug = `${documentSlug(input.title)}-${id.slice(0, 8).toLowerCase()}`;
  const createDocument = db.transaction(async () => {
    await db.prepare(`
      INSERT INTO official_documents
        (id, reference, slug, document_type, title, summary, document_body, issuing_authority,
          document_number, effective_date, is_featured, created_by)
      VALUES
        (@id, @reference, @slug, @documentType, @title, @summary, @documentBody, @issuingAuthority,
          @documentNumber, @effectiveDate, @isFeatured, @createdBy)
    `).run({
      id,
      reference,
      slug,
      ...input,
      isFeatured: input.isFeatured,
      createdBy: request.user.id,
    });
    await recordAudit(request.user.id, "official_document.created", "official_document", id, {
      reference,
      documentType: input.documentType,
    });
  });
  await createDocument();
  response.status(201).json({ id, reference, slug, message: "Le document a été enregistré en brouillon." });
});

app.patch("/api/documents/:id", requireAuth, documentManagers, async (request, response) => {
  const input = assertValid(documentPatchSchema, request.body);
  const columns = {
    documentType: "document_type",
    title: "title",
    summary: "summary",
    documentBody: "document_body",
    issuingAuthority: "issuing_authority",
    documentNumber: "document_number",
    effectiveDate: "effective_date",
    isFeatured: "is_featured",
  };
  const updates = Object.entries(input);
  const assignments = updates.map(([key]) => `${columns[key]} = @${key}`);
  assignments.push("updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')");
  const bindings = Object.fromEntries(updates.map(([key, value]) => [key, value]));
  bindings.id = request.params.id;
  const updateDocument = db.transaction(async () => {
    const current = await db.prepare("SELECT * FROM official_documents WHERE id = ?").get(request.params.id);
    if (!current) throw new HttpError(404, "Document introuvable.", "DOCUMENT_NOT_FOUND");
    if (!["draft", "pending_review"].includes(current.status)) {
      throw new HttpError(409, "Un document publié ou archivé ne peut plus être modifié.", "DOCUMENT_NOT_EDITABLE");
    }
    const result = await db.prepare(`
      UPDATE official_documents
      SET ${assignments.join(", ")}
      WHERE id = @id AND status IN ('draft', 'pending_review')
    `).run(bindings);
    if (result.changes !== 1) {
      throw new HttpError(409, "Le document a changé pendant la modification. Actualisez la page puis réessayez.", "DOCUMENT_UPDATE_CONFLICT");
    }
    await recordAudit(request.user.id, "official_document.updated", "official_document", current.id, {
      fields: updates.map(([key]) => key),
    });
  });
  await updateDocument();
  response.json({ message: "Le document a été mis à jour." });
});

app.patch("/api/documents/:id/status", requireAuth, documentManagers, async (request, response) => {
  const { status } = assertValid(documentStatusSchema, request.body);
  const isLeadership = ["ministre", "vice_ministre"].includes(request.user.role);
  if (["published", "archived"].includes(status) && !isLeadership) {
    throw new HttpError(403, "Seul le Ministre ou la Vice-ministre peut publier ou archiver un document officiel.", "DOCUMENT_APPROVAL_REQUIRED");
  }
  const allowedTransitions = {
    draft: ["pending_review"],
    pending_review: ["draft", "published"],
    published: ["archived"],
    archived: [],
  };
  const updateStatus = db.transaction(async () => {
    const current = await db.prepare("SELECT status FROM official_documents WHERE id = ?").get(request.params.id);
    if (!current) throw new HttpError(404, "Document introuvable.", "DOCUMENT_NOT_FOUND");
    if (!allowedTransitions[current.status]?.includes(status)) {
      throw new HttpError(409, "Cette transition n’est pas autorisée depuis le statut actuel.", "DOCUMENT_TRANSITION_INVALID");
    }
    const now = new Date().toISOString();
    await db.prepare(`
      UPDATE official_documents
      SET status = ?,
          submitted_at = CASE WHEN ? = 'pending_review' THEN ? WHEN ? = 'draft' THEN NULL ELSE submitted_at END,
          approved_by = CASE WHEN ? = 'published' THEN ? WHEN ? = 'draft' THEN NULL ELSE approved_by END,
          approved_at = CASE WHEN ? = 'published' THEN ? WHEN ? = 'draft' THEN NULL ELSE approved_at END,
          published_at = CASE WHEN ? = 'published' THEN ? ELSE published_at END,
          archived_at = CASE WHEN ? = 'archived' THEN ? ELSE archived_at END,
          updated_at = ?
      WHERE id = ?
    `).run(
      status,
      status, now, status,
      status, request.user.id, status,
      status, now, status,
      status, now,
      status, now,
      now,
      request.params.id,
    );
    await recordAudit(request.user.id, "official_document.status_changed", "official_document", request.params.id, {
      from: current.status,
      to: status,
    });
  });
  await updateStatus();
  response.json({ message: "Le statut du document a été actualisé.", status });
});

app.get("/api/public/documents", async (_request, response) => {
  const documents = await db.prepare(`
    SELECT reference, slug, document_type, title, summary, issuing_authority,
      document_number, effective_date, is_featured, published_at
    FROM official_documents
    WHERE status = 'published'
    ORDER BY is_featured DESC,
      COALESCE(effective_date, (published_at AT TIME ZONE 'Africa/Kinshasa')::date) DESC,
      published_at DESC
  `).all();
  setPublicCache(response);
  response.json({ documents });
});

app.get("/api/public/documents/:slug", async (request, response) => {
  const document = await db.prepare(`
    SELECT reference, slug, document_type, title, summary, document_body, issuing_authority,
      document_number, effective_date, is_featured, published_at
    FROM official_documents
    WHERE slug = ? COLLATE NOCASE AND status = 'published'
  `).get(request.params.slug);
  if (!document) throw new HttpError(404, "Ce document officiel n’est pas disponible.", "DOCUMENT_UNAVAILABLE");
  setPublicCache(response);
  response.json({ document });
});

function serviceSlug(value) {
  return value.normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 80) || "service";
}

app.get("/api/services", requireAuth, serviceReaders, async (_request, response) => {
  const services = await db.prepare(`
    SELECT s.*, creator.prenom || ' ' || creator.nom AS created_by_name,
      approver.prenom || ' ' || approver.nom AS approved_by_name
    FROM public_services s
    JOIN administrative_users creator ON creator.id = s.created_by
    LEFT JOIN administrative_users approver ON approver.id = s.approved_by
    ORDER BY CASE s.status
      WHEN 'pending_review' THEN 0
      WHEN 'published' THEN 1
      WHEN 'draft' THEN 2
      ELSE 3
    END, s.title COLLATE NOCASE
  `).all();
  response.set("Cache-Control", "no-store");
  response.json({ services });
});

app.post("/api/services", requireAuth, serviceManagers, async (request, response) => {
  const input = assertValid(serviceSchema, request.body);
  const id = randomUUID();
  const reference = `SRV-${new Date().getFullYear()}-${id.slice(0, 8).toUpperCase()}`;
  const slug = `${serviceSlug(input.title)}-${id.slice(0, 8).toLowerCase()}`;
  await db.prepare(`
    INSERT INTO public_services
      (id, reference, slug, service_category, title, summary, process_description,
       required_documents, processing_time, fee_text, contact_channel, is_featured, created_by)
    VALUES
      (@id, @reference, @slug, @serviceCategory, @title, @summary, @processDescription,
       @requiredDocuments, @processingTime, @feeText, @contactChannel, @isFeatured, @createdBy)
  `).run({
    id, reference, slug, ...input,
    isFeatured: input.isFeatured,
    createdBy: request.user.id,
  });
  await recordAudit(request.user.id, "public_service.created", "public_service", id, {
    reference,
    serviceCategory: input.serviceCategory,
  });
  response.status(201).json({ id, reference, slug, message: "Le service a été enregistré en brouillon." });
});

app.patch("/api/services/:id", requireAuth, serviceManagers, async (request, response) => {
  const input = assertValid(servicePatchSchema, request.body);
  const columns = {
    serviceCategory: "service_category",
    title: "title",
    summary: "summary",
    processDescription: "process_description",
    requiredDocuments: "required_documents",
    processingTime: "processing_time",
    feeText: "fee_text",
    contactChannel: "contact_channel",
    isFeatured: "is_featured",
  };
  const updates = Object.entries(input);
  const assignments = updates.map(([key]) => `${columns[key]} = @${key}`);
  assignments.push("updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')");
  const bindings = Object.fromEntries(updates.map(([key, value]) => [key, value]));
  bindings.id = request.params.id;
  const current = await db.prepare("SELECT * FROM public_services WHERE id = ?").get(request.params.id);
  if (!current) throw new HttpError(404, "Service introuvable.", "SERVICE_NOT_FOUND");
  if (!["draft", "pending_review"].includes(current.status)) {
    throw new HttpError(409, "Un service publié ou archivé ne peut plus être modifié.", "SERVICE_NOT_EDITABLE");
  }
  const result = await db.prepare(`
    UPDATE public_services SET ${assignments.join(", ")}
    WHERE id = @id AND status IN ('draft', 'pending_review')
  `).run(bindings);
  if (result.changes !== 1) {
    throw new HttpError(409, "Le service a changé pendant la modification. Actualisez la page puis réessayez.", "SERVICE_UPDATE_CONFLICT");
  }
  await recordAudit(request.user.id, "public_service.updated", "public_service", current.id, {
    fields: updates.map(([key]) => key),
  });
  response.json({ message: "Le service a été mis à jour." });
});

app.patch("/api/services/:id/status", requireAuth, serviceManagers, async (request, response) => {
  const { status } = assertValid(serviceStatusSchema, request.body);
  const isLeadership = ["ministre", "vice_ministre"].includes(request.user.role);
  if (["published", "archived"].includes(status) && !isLeadership) {
    throw new HttpError(403, "Seul le Ministre ou la Vice-ministre peut publier ou archiver un service.", "SERVICE_APPROVAL_REQUIRED");
  }
  const allowedTransitions = {
    draft: ["pending_review"],
    pending_review: ["draft", "published"],
    published: ["archived"],
    archived: [],
  };
  const current = await db.prepare("SELECT status FROM public_services WHERE id = ?").get(request.params.id);
  if (!current) throw new HttpError(404, "Service introuvable.", "SERVICE_NOT_FOUND");
  if (!allowedTransitions[current.status]?.includes(status)) {
    throw new HttpError(409, "Cette transition n’est pas autorisée depuis le statut actuel.", "SERVICE_TRANSITION_INVALID");
  }
  const now = new Date().toISOString();
  await db.prepare(`
    UPDATE public_services
    SET status = ?,
        submitted_at = CASE WHEN ? = 'pending_review' THEN ? WHEN ? = 'draft' THEN NULL ELSE submitted_at END,
        approved_by = CASE WHEN ? = 'published' THEN ? WHEN ? = 'draft' THEN NULL ELSE approved_by END,
        approved_at = CASE WHEN ? = 'published' THEN ? WHEN ? = 'draft' THEN NULL ELSE approved_at END,
        published_at = CASE WHEN ? = 'published' THEN ? ELSE published_at END,
        archived_at = CASE WHEN ? = 'archived' THEN ? ELSE archived_at END,
        updated_at = ?
    WHERE id = ?
  `).run(
    status,
    status, now, status,
    status, request.user.id, status,
    status, now, status,
    status, now,
    status, now,
    now,
    request.params.id,
  );
  await recordAudit(request.user.id, "public_service.status_changed", "public_service", request.params.id, {
    from: current.status,
    to: status,
  });
  response.json({ message: "Le statut du service a été actualisé.", status });
});

app.get("/api/public/services", async (_request, response) => {
  const services = await db.prepare(`
    SELECT reference, slug, service_category, title, summary, processing_time,
      fee_text, is_featured, published_at
    FROM public_services
    WHERE status = 'published'
    ORDER BY is_featured DESC, title COLLATE NOCASE
  `).all();
  setPublicCache(response);
  response.json({ services });
});

app.get("/api/public/services/:slug", async (request, response) => {
  const service = await db.prepare(`
    SELECT reference, slug, service_category, title, summary, process_description,
      required_documents, processing_time, fee_text, contact_channel, is_featured, published_at
    FROM public_services
    WHERE slug = ? COLLATE NOCASE AND status = 'published'
  `).get(request.params.slug);
  if (!service) throw new HttpError(404, "Ce service n’est pas disponible.", "SERVICE_UNAVAILABLE");
  setPublicCache(response);
  response.json({ service });
});

const communityVisitorCookie = "faseg_community";

function communityVisitorKey(request, response) {
  let visitorKey = request.cookies[communityVisitorCookie];
  if (!visitorKey) {
    visitorKey = createOpaqueToken();
    response.cookie(communityVisitorCookie, visitorKey, cookieOptions(365 * 24 * 60 * 60 * 1000));
  }
  return digest(visitorKey);
}

app.get("/api/community", requireAuth, communityReaders, async (_request, response) => {
  const posts = await db.prepare(`
    SELECT p.*, creator.prenom || ' ' || creator.nom AS created_by_name,
      approver.prenom || ' ' || approver.nom AS approved_by_name,
      (SELECT COUNT(*) FROM community_post_reactions r WHERE r.post_id = p.id) AS like_count,
      (SELECT COUNT(*) FROM community_comments c WHERE c.post_id = p.id) AS comment_count
    FROM community_posts p
    JOIN administrative_users creator ON creator.id = p.created_by
    LEFT JOIN administrative_users approver ON approver.id = p.approved_by
    ORDER BY CASE p.status WHEN 'pending_review' THEN 0 WHEN 'published' THEN 1 WHEN 'draft' THEN 2 ELSE 3 END,
      p.created_at DESC
  `).all();
  response.set("Cache-Control", "no-store");
  response.json({ posts });
});

app.post("/api/community", requireAuth, communityManagers, async (request, response) => {
  const input = assertValid(communityPostSchema, request.body);
  const id = randomUUID();
  const reference = `POST-${new Date().getFullYear()}-${id.slice(0, 8).toUpperCase()}`;
  await db.prepare(`
    INSERT INTO community_posts (id, reference, post_type, title, content, is_pinned, created_by)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(id, reference, input.postType, input.title, input.content, input.isPinned, request.user.id);
  await recordAudit(request.user.id, "community_post.created", "community_post", id, { reference, postType: input.postType });
  response.status(201).json({ id, reference, message: "La publication a été enregistrée en brouillon." });
});

app.patch("/api/community/:id", requireAuth, communityManagers, async (request, response) => {
  const input = assertValid(communityPostPatchSchema, request.body);
  const columns = { postType: "post_type", title: "title", content: "content", isPinned: "is_pinned" };
  const updates = Object.entries(input);
  const assignments = updates.map(([key]) => `${columns[key]} = @${key}`);
  assignments.push("updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')");
  const bindings = Object.fromEntries(updates.map(([key, value]) => [key, value]));
  bindings.id = request.params.id;
  const current = await db.prepare("SELECT status FROM community_posts WHERE id = ?").get(request.params.id);
  if (!current) throw new HttpError(404, "Publication introuvable.", "COMMUNITY_POST_NOT_FOUND");
  if (!["draft", "pending_review"].includes(current.status)) {
    throw new HttpError(409, "Une publication publiée ou archivée ne peut plus être modifiée.", "COMMUNITY_POST_NOT_EDITABLE");
  }
  const result = await db.prepare(`UPDATE community_posts SET ${assignments.join(", ")} WHERE id = @id AND status IN ('draft', 'pending_review')`).run(bindings);
  if (result.changes !== 1) throw new HttpError(409, "La publication a changé pendant la modification.", "COMMUNITY_POST_UPDATE_CONFLICT");
  await recordAudit(request.user.id, "community_post.updated", "community_post", current.id, { fields: updates.map(([key]) => key) });
  response.json({ message: "La publication a été mise à jour." });
});

app.patch("/api/community/:id/status", requireAuth, communityManagers, async (request, response) => {
  const { status } = assertValid(communityPostStatusSchema, request.body);
  const isLeadership = ["ministre", "vice_ministre"].includes(request.user.role);
  if (["published", "archived"].includes(status) && !isLeadership) {
    throw new HttpError(403, "Seul le Ministre ou la Vice-ministre peut publier ou archiver une publication.", "COMMUNITY_APPROVAL_REQUIRED");
  }
  const transitions = { draft: ["pending_review"], pending_review: ["draft", "published"], published: ["archived"], archived: [] };
  const current = await db.prepare("SELECT status FROM community_posts WHERE id = ?").get(request.params.id);
  if (!current) throw new HttpError(404, "Publication introuvable.", "COMMUNITY_POST_NOT_FOUND");
  if (!transitions[current.status]?.includes(status)) throw new HttpError(409, "Cette transition n’est pas autorisée.", "COMMUNITY_POST_TRANSITION_INVALID");
  const now = new Date().toISOString();
  await db.prepare(`
    UPDATE community_posts
    SET status = ?,
        submitted_at = CASE WHEN ? = 'pending_review' THEN ? WHEN ? = 'draft' THEN NULL ELSE submitted_at END,
        approved_by = CASE WHEN ? = 'published' THEN ? WHEN ? = 'draft' THEN NULL ELSE approved_by END,
        approved_at = CASE WHEN ? = 'published' THEN ? WHEN ? = 'draft' THEN NULL ELSE approved_at END,
        published_at = CASE WHEN ? = 'published' THEN ? ELSE published_at END,
        archived_at = CASE WHEN ? = 'archived' THEN ? ELSE archived_at END,
        updated_at = ?
    WHERE id = ?
  `).run(status, status, now, status, status, request.user.id, status, status, now, status, status, now, status, now, now, request.params.id);
  await recordAudit(request.user.id, "community_post.status_changed", "community_post", request.params.id, { from: current.status, to: status });
  response.json({ message: "Le statut de la publication a été actualisé.", status });
});

app.get("/api/community/comments", requireAuth, communityManagers, async (_request, response) => {
  const comments = await db.prepare(`
    SELECT c.*, p.reference AS post_reference, p.title AS post_title
    FROM community_comments c
    JOIN community_posts p ON p.id = c.post_id
    WHERE c.status IN ('pending', 'approved', 'rejected')
    ORDER BY CASE c.status WHEN 'pending' THEN 0 ELSE 1 END, c.created_at DESC
  `).all();
  response.set("Cache-Control", "no-store");
  response.json({ comments });
});

app.patch("/api/community/comments/:id/status", requireAuth, communityManagers, async (request, response) => {
  const { status } = assertValid(communityCommentStatusSchema, request.body);
  const current = await db.prepare("SELECT status FROM community_comments WHERE id = ?").get(request.params.id);
  if (!current) throw new HttpError(404, "Commentaire introuvable.", "COMMUNITY_COMMENT_NOT_FOUND");
  if (current.status === "archived") throw new HttpError(409, "Ce commentaire est déjà archivé.", "COMMUNITY_COMMENT_NOT_EDITABLE");
  await db.prepare("UPDATE community_comments SET status = ?, moderated_by = ?, updated_at = ? WHERE id = ?")
    .run(status, request.user.id, new Date().toISOString(), request.params.id);
  await recordAudit(request.user.id, "community_comment.status_changed", "community_comment", request.params.id, { from: current.status, to: status });
  response.json({ message: "Le commentaire a été modéré.", status });
});

app.get("/api/public/community", async (request, response) => {
  const visitorKey = communityVisitorKey(request, response);
  const posts = await db.prepare(`
    SELECT p.id, p.reference, p.post_type, p.title, p.content, p.is_pinned, p.published_at,
      (SELECT COUNT(*) FROM community_post_reactions r WHERE r.post_id = p.id) AS like_count,
      EXISTS(SELECT 1 FROM community_post_reactions r WHERE r.post_id = p.id AND r.visitor_key = ?) AS liked_by_user,
      (SELECT COUNT(*) FROM community_comments c WHERE c.post_id = p.id AND c.status = 'approved') AS comment_count
    FROM community_posts p
    WHERE p.status = 'published'
    ORDER BY p.is_pinned DESC, p.published_at DESC
  `).all(visitorKey);
  const postIds = posts.map((post) => post.id);
  const commentsByPost = new Map();
  if (postIds.length) {
    const placeholders = postIds.map(() => "?").join(",");
    const comments = await db.prepare(`
      SELECT id, post_id, author_name, comment_text, created_at
      FROM community_comments
      WHERE post_id IN (${placeholders}) AND status = 'approved'
      ORDER BY created_at ASC
    `).all(...postIds);
    comments.forEach((comment) => {
      if (!commentsByPost.has(comment.post_id)) commentsByPost.set(comment.post_id, []);
      commentsByPost.get(comment.post_id).push(comment);
    });
  }
  response.set("Cache-Control", "private, max-age=30");
  response.set("Vary", "Cookie");
  response.json({ posts: posts.map((post) => ({ ...post, comments: commentsByPost.get(post.id) || [] })) });
});

app.post("/api/public/community/:id/reactions", async (request, response) => {
  const post = await db.prepare("SELECT id, status FROM community_posts WHERE id = ?").get(request.params.id);
  if (!post || post.status !== "published") throw new HttpError(404, "Cette publication n’est pas disponible.", "COMMUNITY_POST_UNAVAILABLE");
  const input = assertValid(z.object({ active: z.boolean() }), request.body);
  const visitorKey = communityVisitorKey(request, response);
  if (input.active) {
    await db.prepare("INSERT OR IGNORE INTO community_post_reactions (post_id, visitor_key) VALUES (?, ?)").run(post.id, visitorKey);
  } else {
    await db.prepare("DELETE FROM community_post_reactions WHERE post_id = ? AND visitor_key = ?").run(post.id, visitorKey);
  }
  const likeCount = (await db.prepare("SELECT COUNT(*) AS count FROM community_post_reactions WHERE post_id = ?").get(post.id)).count;
  response.json({ liked: input.active, likeCount });
});

app.post("/api/public/community/:id/comments", communityCommentLimiter, async (request, response) => {
  const input = assertValid(communityCommentSchema, request.body);
  if (input.website) throw new HttpError(400, "Impossible d’ajouter ce commentaire.", "INVALID_SUBMISSION");
  const post = await db.prepare("SELECT id, status FROM community_posts WHERE id = ?").get(request.params.id);
  if (!post || post.status !== "published") throw new HttpError(404, "Cette publication n’est pas disponible.", "COMMUNITY_POST_UNAVAILABLE");
  const id = randomUUID();
  const now = new Date().toISOString();
  await db.prepare(`
    INSERT INTO community_comments
      (id, post_id, author_name, author_email, comment_text, status, privacy_consented_at, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, 'pending', ?, ?, ?)
  `).run(id, post.id, input.authorName, input.authorEmail, input.commentText, now, now, now);
  await recordAudit(null, "community_comment.submitted", "community_comment", id, { postId: post.id });
  response.status(202).json({ message: "Merci. Votre commentaire sera publié après validation par l’équipe de communication." });
});

app.get("/api/public/formations", async (_request, response) => {
  const formations = await db.prepare(`
    SELECT f.id, f.code, f.title, f.description, f.starts_on, f.ends_on, f.capacity,
      f.fee_cents, f.registration_fee_cents, f.currency, f.duration_text, f.schedule_text,
      f.location, f.delivery_mode, f.modules_json,
      (SELECT COUNT(*) FROM enrollments e WHERE e.formation_id = f.id AND e.status != 'cancelled') AS enrollment_count
    FROM formations f
    WHERE f.status = 'published'
    ORDER BY f.starts_on IS NULL, f.starts_on ASC, f.created_at DESC
  `).all();
  setPublicCache(response, 30);
  response.json({
    formations: formations.map(({ modules_json, ...formation }) => ({
      ...formation,
      modules: JSON.parse(modules_json),
      isFull: formation.capacity > 0 && formation.enrollment_count >= formation.capacity,
    })),
  });
});

app.post("/api/public/enrollments", enrollmentLimiter, async (request, response) => {
  const input = assertValid(publicEnrollmentSchema, request.body);
  if (input.website) throw new HttpError(400, "Impossible de traiter cette préinscription.", "INVALID_SUBMISSION");

  const createEnrollment = db.transaction(async () => {
    const formation = await db.prepare(`
      SELECT id, code, title, status, capacity, modules_json, fee_cents, registration_fee_cents,
             currency, duration_text, schedule_text, location, delivery_mode
      FROM formations WHERE id = ?
    `).get(input.formationId);
    if (!formation || formation.status !== "published") {
      throw new HttpError(404, "Cette formation n’est plus ouverte aux préinscriptions.", "FORMATION_UNAVAILABLE");
    }
    const moduleGroups = JSON.parse(formation.modules_json);
    const moduleGroup = moduleGroups.find((group) => group.items.includes(input.selectedModule));
    if (!moduleGroup) {
      throw new HttpError(400, "Le module sélectionné ne fait pas partie de cette formation.", "INVALID_MODULE");
    }

    const enrolledCount = (await db.prepare(`
      SELECT COUNT(*) AS count FROM enrollments
      WHERE formation_id = ? AND status != 'cancelled'
    `).get(formation.id)).count;
    if (formation.capacity > 0 && enrolledCount >= formation.capacity) {
      throw new HttpError(409, "Les places disponibles sont épuisées. Contactez l’équipe pour connaître les prochaines sessions.", "FORMATION_FULL");
    }

    const id = randomUUID();
    const createdAt = new Date().toISOString();
    await db.prepare(`
      INSERT INTO enrollments
        (id, formation_id, participant_name, participant_email, participant_phone, selected_module,
         privacy_consent_at, whatsapp_consent_at, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      formation.id,
      input.name,
      input.email,
      input.phone,
      input.selectedModule,
      createdAt,
      null,
      createdAt,
      createdAt,
    );
    await recordAudit(null, "enrollment.pre_registered", "enrollment", id, {
      formationCode: formation.code,
      selectedModule: input.selectedModule,
      whatsappNotification: "automatic",
    });
    return {
      id,
      reference: id.slice(0, 8).toUpperCase(),
      createdAt,
      name: input.name,
      email: input.email,
      phone: input.phone,
      selectedModule: input.selectedModule,
      moduleCategory: moduleGroup.category,
      formationTitle: formation.title,
      feeCents: formation.fee_cents,
      registrationFeeCents: formation.registration_fee_cents,
      currency: formation.currency,
      durationText: formation.duration_text,
      scheduleText: formation.schedule_text,
      location: formation.location,
      deliveryMode: formation.delivery_mode,
    };
  });

  let enrollment;
  try {
    enrollment = await createEnrollment();
  } catch (error) {
    if (error.code === "DATABASE_CONSTRAINT_UNIQUE") {
      throw new HttpError(409, "Une préinscription avec cette adresse e-mail existe déjà pour cette formation.", "ENROLLMENT_EXISTS");
    }
    throw error;
  }

  let confirmationPdf = null;
  let confirmationPdfStatus = "ready";
  try {
    confirmationPdf = (await createEnrollmentConfirmationPdf(enrollment)).toString("base64");
  } catch (error) {
    confirmationPdfStatus = "failed";
    console.error("Enrollment confirmation PDF generation failed", {
      reference: enrollment.reference,
      message: error instanceof Error ? error.message : "Unknown PDF generation error",
    });
  }

  const notification = await sendEnrollmentNotification(enrollment);
  const whatsappNotificationStatus = notification.status;
  const whatsappNotificationErrorCode = notification.errorCode || null;
  const whatsappMissingConfiguration = notification.missing || [];
  try {
    await db.transaction(async () => {
      await db.prepare(`
        UPDATE enrollments
        SET whatsapp_notification_status = ?, whatsapp_notification_message_id = ?
        WHERE id = ?
      `).run(notification.status, notification.messageId || null, enrollment.id);
      await recordAudit(null, "enrollment.whatsapp_notification", "enrollment", enrollment.id, {
        status: notification.status,
        errorCode: notification.errorCode || null,
      });
    })();
  } catch (error) {
    console.error("WhatsApp enrollment notification status could not be persisted", {
      reference: enrollment.reference,
      message: error instanceof Error ? error.message : "Unknown persistence error",
    });
  }

  response.status(201).json({
    reference: enrollment.reference,
    message: "Votre préinscription est enregistrée. Aucun paiement n’est demandé maintenant ; l’équipe vous contactera pour confirmer le calendrier et les modalités.",
    confirmationPdf,
    confirmationPdfStatus,
    whatsappNotificationStatus,
    whatsappNotificationErrorCode,
    whatsappMissingConfiguration,
  });
});

app.post("/api/public/bokola-business", bokolaLimiter, async (request, response) => {
  const input = assertValid(bokolaPublicSchema, request.body);
  if (input.website) throw new HttpError(400, "Impossible de traiter cette inscription.", "INVALID_SUBMISSION");

  const id = randomUUID();
  const reference = `BOK-${new Date().getFullYear()}-${id.slice(0, 8).toUpperCase()}`;
  const createdAt = new Date().toISOString();
  const createRegistration = db.transaction(async () => {
    const existing = await db.prepare(`
      SELECT id FROM bokola_business_registrations WHERE matricule = ?
    `).get(input.matricule);
    if (existing) {
      throw new HttpError(409, "Cette matricule est déjà enregistrée dans Bokola Business.", "BOKOLA_REGISTRATION_EXISTS");
    }
    await db.prepare(`
      INSERT INTO bokola_business_registrations
        (id, reference, nom, postnom, prenom, matricule, academic_level, promotion,
         email, phone, whatsapp_phone, business_name, activity_category,
         activity_description, products_services, location_on_campus,
         operating_days, start_year, privacy_consent_at, created_at, updated_at)
      VALUES
        (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      reference,
      input.nom,
      input.postnom,
      input.prenom,
      input.matricule,
      input.academicLevel,
      input.promotion,
      input.email,
      input.phone,
      input.whatsappPhone,
      input.businessName,
      input.activityCategory,
      input.activityDescription,
      input.productsServices,
      input.locationOnCampus,
      input.operatingDays,
      input.startYear,
      createdAt,
      createdAt,
      createdAt,
    );
    await recordAudit(null, "bokola.registration_created", "bokola_business_registration", id, {
      reference,
      activityCategory: input.activityCategory,
    });
  });
  try {
    await createRegistration();
  } catch (error) {
    if (error.code === "DATABASE_CONSTRAINT_UNIQUE") {
      throw new HttpError(409, "Cette matricule est déjà enregistrée dans Bokola Business.", "BOKOLA_REGISTRATION_EXISTS");
    }
    throw error;
  }
  response.status(201).json({
    reference,
    message: "Votre activité a été enregistrée dans Bokola Business. La fiche sera vérifiée par l’équipe de la faculté.",
  });
});

app.get("/api/bokola-business", requireAuth, bokolaReaders, async (_request, response) => {
  const registrations = await db.prepare(`
    SELECT b.*, verifier.prenom || ' ' || verifier.nom AS verified_by_name
    FROM bokola_business_registrations b
    LEFT JOIN administrative_users verifier ON verifier.id = b.verified_by
    ORDER BY CASE b.status WHEN 'pending' THEN 0 WHEN 'verified' THEN 1 ELSE 2 END, b.created_at DESC
  `).all();
  response.set("Cache-Control", "no-store");
  response.json({ registrations });
});

app.patch("/api/bokola-business/:id/status", requireAuth, bokolaManagers, async (request, response) => {
  const { status } = assertValid(bokolaStatusSchema, request.body);
  const current = await db.prepare(`
    SELECT id, status FROM bokola_business_registrations WHERE id = ?
  `).get(request.params.id);
  if (!current) throw new HttpError(404, "Inscription Bokola Business introuvable.", "BOKOLA_REGISTRATION_NOT_FOUND");
  if (current.status === status) {
    return response.json({ message: "Le statut est déjà à jour.", status });
  }

  const now = new Date().toISOString();
  await db.prepare(`
    UPDATE bokola_business_registrations
    SET status = ?,
        verified_by = CASE WHEN ? = 'verified' THEN ? ELSE verified_by END,
        verified_at = CASE WHEN ? = 'verified' THEN ? ELSE verified_at END,
        updated_at = ?
    WHERE id = ?
  `).run(status, status, request.user.id, status, now, now, request.params.id);
  await recordAudit(request.user.id, "bokola.status_changed", "bokola_business_registration", request.params.id, {
    from: current.status,
    to: status,
  });
  response.json({ message: "Le statut Bokola Business a été actualisé.", status });
});

app.post("/api/formations", requireAuth, trainingManagers, async (request, response) => {
  const input = assertValid(formationSchema, request.body);
  if (input.startsOn && input.endsOn && input.endsOn < input.startsOn) throw new HttpError(400, "La date de fin doit être après la date de début.", "INVALID_DATE_RANGE");
  const id = randomUUID();
  await db.prepare(`
    INSERT INTO formations
      (id, code, title, description, starts_on, ends_on, capacity, fee_cents, registration_fee_cents, currency, duration_text, schedule_text, location, delivery_mode, modules_json, status, created_by)
    VALUES
      (@id, @code, @title, @description, @startsOn, @endsOn, @capacity, @feeCents, @registrationFeeCents, @currency, @durationText, @scheduleText, @location, @deliveryMode, @modulesJson, @status, @createdBy)
  `).run({ id, ...input, modulesJson: JSON.stringify(input.modules), createdBy: request.user.id });
  await recordAudit(request.user.id, "formation.created", "formation", id);
  response.status(201).json({ id, message: "Formation créée." });
});

app.patch("/api/formations/:id", requireAuth, trainingManagers, async (request, response) => {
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
  const current = await db.prepare("SELECT * FROM formations WHERE id = ?").get(request.params.id);
  if (!current) throw new HttpError(404, "Formation introuvable.", "FORMATION_NOT_FOUND");
  const updates = Object.entries(input).filter(([, value]) => value !== undefined);
  const assignments = updates.map(([key]) => `${columns[key]} = @${key}`);
  assignments.push("updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')");
  const bindings = Object.fromEntries([
    ...updates.map(([key, value]) => [key, key === "modules" ? JSON.stringify(value) : value]),
    ["id", current.id],
  ]);
  await db.prepare(`UPDATE formations SET ${assignments.join(", ")} WHERE id = @id`).run(bindings);
  await recordAudit(request.user.id, "formation.updated", "formation", current.id, { fields: updates.map(([key]) => key) });
  response.json({ message: "Formation mise à jour." });
});

app.delete("/api/formations/:id", requireAuth, trainingManagers, async (request, response) => {
  const result = await db.prepare("DELETE FROM formations WHERE id = ? AND status = 'draft'").run(request.params.id);
  if (!result.changes) throw new HttpError(409, "Seule une formation brouillon sans inscriptions peut être supprimée.", "FORMATION_IN_USE");
  await recordAudit(request.user.id, "formation.deleted", "formation", request.params.id);
  response.status(204).end();
});

app.get("/api/enrollments", requireAuth, pedagogicalRoles, async (request, response) => {
  const enrollments = await db.prepare(`
    SELECT e.*, f.code AS formation_code, f.title AS formation_title
    FROM enrollments e
    JOIN formations f ON f.id = e.formation_id
    ORDER BY CASE e.status WHEN 'pending' THEN 0 WHEN 'confirmed' THEN 1 ELSE 2 END, e.created_at DESC
  `).all();
  response.json({ enrollments });
});

app.patch("/api/enrollments/:id", requireAuth, enrollmentManagers, async (request, response) => {
  const { status } = assertValid(enrollmentStatusSchema, request.body);
  const result = await db.prepare("UPDATE enrollments SET status = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now') WHERE id = ?").run(status, request.params.id);
  if (!result.changes) throw new HttpError(404, "Inscription introuvable.", "ENROLLMENT_NOT_FOUND");
  await recordAudit(request.user.id, "enrollment.status_changed", "enrollment", request.params.id, { status });
  response.json({ message: "Statut de l’inscription mis à jour." });
});

app.delete("/api/enrollments/:id", requireAuth, enrollmentDeleteManagers, async (request, response) => {
  const deleteEnrollment = db.transaction(async () => {
    const current = await db.prepare(`
      SELECT id, status FROM enrollments WHERE id = ?
    `).get(request.params.id);
    if (!current) throw new HttpError(404, "Inscription introuvable.", "ENROLLMENT_NOT_FOUND");
    if (!["pending", "cancelled"].includes(current.status)) {
      throw new HttpError(409, "Seule une demande en attente ou annulée peut être supprimée.", "ENROLLMENT_NOT_DELETABLE");
    }
    const payment = await db.prepare(`
      SELECT id FROM payments WHERE enrollment_id = ? LIMIT 1
    `).get(request.params.id);
    if (payment) {
      throw new HttpError(409, "Cette demande possède un paiement enregistré et ne peut pas être supprimée.", "ENROLLMENT_HAS_PAYMENT");
    }
    await db.prepare("DELETE FROM enrollments WHERE id = ?").run(request.params.id);
    await recordAudit(request.user.id, "enrollment.deleted", "enrollment", request.params.id);
  });
  await deleteEnrollment();
  response.status(204).end();
});

app.get("/api/finance/payments", requireAuth, financeRoles, async (_request, response) => {
  const payments = await db.prepare(`
    SELECT p.*, e.participant_name, e.participant_email, f.title AS formation_title
    FROM payments p
    JOIN enrollments e ON e.id = p.enrollment_id
    JOIN formations f ON f.id = e.formation_id
    ORDER BY p.received_at DESC
  `).all();
  response.json({ payments });
});

app.get("/api/finance/enrollments", requireAuth, financeRoles, async (_request, response) => {
  const enrollments = await db.prepare(`
    SELECT e.id, e.participant_name, e.participant_email, f.title AS formation_title, f.currency
    FROM enrollments e
    JOIN formations f ON f.id = e.formation_id
    WHERE e.status != 'cancelled'
    ORDER BY e.participant_name COLLATE NOCASE
  `).all();
  response.json({ enrollments });
});

app.post("/api/finance/payments", requireAuth, financeRoles, async (request, response) => {
  const input = assertValid(paymentSchema, request.body);
  const enrollment = await db.prepare(`
    SELECT e.id, f.currency
    FROM enrollments e JOIN formations f ON f.id = e.formation_id
    WHERE e.id = ?
  `).get(input.enrollmentId);
  if (!enrollment) throw new HttpError(404, "Inscription introuvable.", "ENROLLMENT_NOT_FOUND");
  if (enrollment.currency !== input.currency) throw new HttpError(400, "La devise ne correspond pas à celle de la formation.", "CURRENCY_MISMATCH");
  const id = randomUUID();
  await db.prepare(`
    INSERT INTO payments (id, enrollment_id, amount_cents, currency, status, method, reference, received_at)
    VALUES (?, ?, ?, ?, 'paid', ?, ?, now())
  `).run(id, input.enrollmentId, input.amountCents, input.currency, input.method, input.reference);
  await recordAudit(request.user.id, "payment.recorded", "payment", id, { amountCents: input.amountCents, currency: input.currency });
  response.status(201).json({ id, message: "Paiement enregistré." });
});

function csvCell(value) {
  const text = String(value ?? "");
  const safe = /^[=+\-@]/.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
}

app.get("/api/reports/executive.pdf", requireAuth, requireRoles("ministre", "vice_ministre"), async (_request, response) => {
  const now = Date.now();
  if (!executiveReportCache || now - executiveReportCache.createdAt >= executiveReportCacheDurationMs) {
    if (!executiveReportCachePromise) {
      executiveReportCachePromise = (async () => {
        const [summary, enrollmentTrend, popularModules] = await Promise.all([
          db.prepare(`
            SELECT
              (SELECT COUNT(*) FROM formations WHERE status != 'archived') AS formations,
              (SELECT COUNT(*) FROM formations WHERE status = 'published') AS published_formations,
              (SELECT COUNT(*) FROM enrollments) AS total_enrollments,
              (SELECT COUNT(*) FROM enrollments WHERE status = 'pending') AS pending_enrollments,
              (SELECT COUNT(*) FROM enrollments WHERE status = 'confirmed') AS confirmed_enrollments,
              (SELECT COUNT(*) FROM enrollments WHERE status = 'cancelled') AS cancelled_enrollments
          `).get(),
          getEnrollmentTrend(),
          db.prepare(`
            SELECT selected_module AS module, COUNT(*) AS count
            FROM enrollments
            WHERE trim(selected_module) != ''
            GROUP BY selected_module
            ORDER BY count DESC, selected_module COLLATE NOCASE
            LIMIT 5
          `).all(),
        ]);
        const generatedAt = new Date();
        const pdf = await createExecutiveReportPdf({
          generatedAt: generatedAt.toISOString(),
          summary: {
            formations: summary.formations,
            publishedFormations: summary.published_formations,
            totalEnrollments: summary.total_enrollments,
            pendingEnrollments: summary.pending_enrollments,
            confirmedEnrollments: summary.confirmed_enrollments,
            cancelledEnrollments: summary.cancelled_enrollments,
          },
          enrollmentTrend,
          popularModules,
        });
        executiveReportCache = { createdAt: Date.now(), generatedAt, pdf };
      })().finally(() => {
        executiveReportCachePromise = null;
      });
    }
    await executiveReportCachePromise;
  }
  const { generatedAt, pdf } = executiveReportCache;
  const dateParts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "Africa/Kinshasa",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    }).formatToParts(generatedAt).map(({ type, value }) => [type, value]),
  );
  const filename = `rapport-executif-faseg-${dateParts.year}${dateParts.month}${dateParts.day}-${dateParts.hour}${dateParts.minute}.pdf`;
  response
    .set("Content-Type", "application/pdf")
    .set("Content-Disposition", `attachment; filename="${filename}"`)
    .set("Cache-Control", "no-store")
    .send(pdf);
});

app.get("/api/reports/enrollments.pdf", requireAuth, pedagogicalRoles, async (_request, response) => {
  const enrollments = await db.prepare(`
    SELECT e.participant_name, e.participant_email, e.participant_phone, e.selected_module,
      e.status, e.created_at, f.code AS formation_code, f.title AS formation_title
    FROM enrollments e
    JOIN formations f ON f.id = e.formation_id
    ORDER BY f.title COLLATE NOCASE, e.selected_module COLLATE NOCASE, e.participant_name COLLATE NOCASE
  `).all();
  const generatedAt = new Date();
  const pdf = await createEnrollmentRegisterPdf({
    generatedAt: generatedAt.toISOString(),
    enrollments,
  });
  const dateParts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone: "Africa/Kinshasa",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).formatToParts(generatedAt).map(({ type, value }) => [type, value]),
  );
  response
    .set("Content-Type", "application/pdf")
    .set("Content-Disposition", `attachment; filename="registre-inscriptions-faseg-${dateParts.year}${dateParts.month}${dateParts.day}.pdf"`)
    .set("Cache-Control", "no-store")
    .send(pdf);
});

app.get("/api/reports/:report.csv", requireAuth, requireRoles(...roles), async (request, response) => {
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
      rows: (await db.prepare(`
        SELECT f.code, f.title, f.starts_on, f.ends_on, f.status, f.capacity,
          (SELECT COUNT(*) FROM enrollments e WHERE e.formation_id = f.id) AS enrollments,
          f.fee_cents, f.currency
        FROM formations f ORDER BY f.created_at DESC
      `).all()).map((row) => [row.code, row.title, row.starts_on, row.ends_on, row.status, row.capacity, row.enrollments, (row.fee_cents / 100).toFixed(2), row.currency]),
    },
    inscriptions: {
      filename: "inscriptions",
      columns: ["Participant", "E-mail", "Formation", "Statut", "Date de demande"],
      rows: (await db.prepare(`
        SELECT e.participant_name, e.participant_email, f.title, e.status, e.created_at
        FROM enrollments e JOIN formations f ON f.id = e.formation_id ORDER BY e.created_at DESC
      `).all()).map((row) => [row.participant_name, row.participant_email, row.title, row.status, row.created_at]),
    },
    finances: {
      filename: "finances",
      columns: ["Participant", "Formation", "Montant", "Devise", "Mode", "Référence", "Statut", "Date"],
      rows: (await db.prepare(`
        SELECT e.participant_name, f.title, p.amount_cents, p.currency, p.method, p.reference, p.status, p.received_at
        FROM payments p JOIN enrollments e ON e.id = p.enrollment_id JOIN formations f ON f.id = e.formation_id
        ORDER BY p.received_at DESC
      `).all()).map((row) => [row.participant_name, row.title, (row.amount_cents / 100).toFixed(2), row.currency, row.method, row.reference, row.status, row.received_at]),
    },
    acces: {
      filename: "demandes-acces",
      columns: ["Nom", "Postnom", "Prénom", "E-mail", "Téléphone", "Rôle", "Statut", "Créée le"],
      rows: (await db.prepare("SELECT nom, postnom, prenom, email, telephone, role, status, created_at FROM administrative_users ORDER BY created_at DESC")
        .all()).map((row) => [row.nom, row.postnom, row.prenom, row.email, row.telephone, row.role ? roleLabels[row.role] : "", row.status, row.created_at]),
    },
  };
  const report = reports[reportName];
  const content = [report.columns, ...report.rows].map((row) => row.map(csvCell).join(",")).join("\r\n");
  response.set("Content-Type", "text/csv; charset=utf-8");
  response.set("Content-Disposition", `attachment; filename="${report.filename}.csv"`);
  response.send(`\uFEFF${content}`);
});

app.get("/api/admin/settings", requireAuth, administrativeRoles, async (request, response) => {
  const audit = (await db.prepare(`
    SELECT a.id, a.action, a.entity, a.entity_id, a.metadata_json, a.created_at,
      u.prenom, u.nom
    FROM audit_events a LEFT JOIN administrative_users u ON u.id = a.actor_id
    ORDER BY a.created_at DESC LIMIT 50
  `).all()).map(({ metadata_json, ...row }) => ({ ...row, details: JSON.parse(metadata_json) }));
  response.json({
    roles: roles.map((role) => ({ value: role, label: roleLabels[role] })),
    sessionHours: sessionDurationSeconds() / 3600,
    audit,
  });
});

app.patch("/api/account/profile", requireAuth, async (request, response) => {
  const input = assertValid(profileSchema, request.body);
  await db.prepare(`
    UPDATE administrative_users
    SET nom = ?, postnom = ?, prenom = ?, telephone = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
    WHERE id = ?
  `).run(input.nom, input.postnom, input.prenom, input.telephone, request.user.id);
  const updated = await db.prepare("SELECT * FROM administrative_users WHERE id = ?").get(request.user.id);
  await recordAudit(request.user.id, "profile.updated", "administrative_user", request.user.id);
  response.json({ user: publicUser(updated) });
});

app.post("/api/account/password", requireAuth, resetLimiter, async (request, response) => {
  const input = assertValid(changePasswordSchema, request.body);
  const verification = await createSupabaseAuthClient().auth.signInWithPassword({
    email: request.user.email,
    password: input.currentPassword,
  });
  if (verification.error || !verification.data.user) {
    throw new HttpError(400, "Le mot de passe actuel est incorrect.", "CURRENT_PASSWORD_INVALID");
  }
  const revoked = await supabaseAdmin.auth.admin.signOut(request.sessionToken, "global");
  if (revoked.error) {
    console.error("Supabase Auth session revocation failed", revoked.error.message);
    throw new HttpError(503, "La fermeture des anciennes sessions a échoué. Réessayez.", "SESSION_REVOCATION_FAILED");
  }
  const updated = await supabaseAdmin.auth.admin.updateUserById(request.authUser.id, { password: input.password });
  if (updated.error) {
    console.error("Supabase Auth password update failed", updated.error.message);
    throw new HttpError(503, "La modification du mot de passe a échoué. Réessayez.", "PASSWORD_UPDATE_FAILED");
  }
  clearSessionCookie(response);
  await recordAudit(request.user.id, "password.changed", "administrative_user", request.user.id);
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
  const isPayloadTooLarge = error?.type === "entity.too.large";
  const status = error instanceof HttpError ? error.status : isPayloadTooLarge ? 413 : 500;
  if (status >= 500) console.error("API request failed", error instanceof Error ? error.message : "Unknown server error");
  response.status(status).json({
    error: isPayloadTooLarge
      ? "La photo dépasse la taille maximale de 5 Mo."
      : status >= 500
        ? "Une erreur serveur est survenue."
        : error.message,
    code: error.code || "INTERNAL_ERROR",
  });
});

let databaseInitializationTimer;

async function initializeDatabase() {
  try {
    await db.connect();
    await ensurePublicProgram();
    console.log("PostgreSQL ready");
  } catch (error) {
    console.error("Database initialization failed", error instanceof Error ? error.message : "Unknown error");
    databaseInitializationTimer = setTimeout(() => {
      void initializeDatabase();
    }, 10_000);
  }
}

if (!process.env.VERCEL) {
  app.listen(port, isProduction ? "0.0.0.0" : "127.0.0.1", () => {
    console.log(`FASEG API listening on http://127.0.0.1:${port}`);
    void initializeDatabase();
  });
}

export default app;
