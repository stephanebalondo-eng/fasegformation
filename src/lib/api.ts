export type ApiUser = {
  id: string;
  email: string;
  nom: string;
  postnom: string;
  prenom: string;
  telephone: string;
  role: string;
  status: string;
  avatarUrl: string | null;
};

export class ApiError extends Error {
  status: number;
  code: string;

  constructor(message: string, status: number, code: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

let csrfToken: string | null = null;
let csrfRequest: Promise<string> | null = null;

function nonJsonApiError(response: Response, fallback: string) {
  if (response.headers.get("x-vercel-error") === "DEPLOYMENT_NOT_FOUND") {
    return new ApiError("Le site FASEG n’est pas relié à un déploiement actif. Contactez l’équipe pour obtenir le lien d’inscription à jour.", response.status, "DEPLOYMENT_NOT_FOUND");
  }
  if (response.status === 404) {
    return new ApiError("Le service d’inscription est introuvable. Contactez l’équipe FASEG pour signaler le problème.", response.status, "API_NOT_FOUND");
  }
  if (response.status >= 500) {
    return new ApiError("Le service d’inscription est temporairement indisponible. Veuillez réessayer plus tard.", response.status, "API_UNAVAILABLE");
  }
  return new ApiError(fallback, response.status, "REQUEST_FAILED");
}

async function getCsrfToken() {
  if (csrfToken) return csrfToken;
  if (!csrfRequest) {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 10_000);
    csrfRequest = fetch("/api/auth/csrf", {
      credentials: "same-origin",
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok) throw nonJsonApiError(response, "Impossible d’établir une connexion sécurisée au serveur.");
        if (!(response.headers.get("content-type") || "").includes("application/json")) {
          throw new ApiError("Le serveur n’a pas fourni les informations de sécurité requises. Veuillez réessayer.", response.status, "CSRF_UNAVAILABLE");
        }
        const result = await response.json() as { csrfToken?: unknown };
        if (typeof result.csrfToken !== "string" || !result.csrfToken) {
          throw new ApiError("Le serveur n’a pas fourni les informations de sécurité requises. Veuillez réessayer.", response.status, "CSRF_UNAVAILABLE");
        }
        csrfToken = result.csrfToken;
        return result.csrfToken;
      })
      .catch((cause: unknown) => {
        if (controller.signal.aborted) {
          throw new ApiError("Le serveur met trop de temps à répondre. Veuillez réessayer dans un instant.", 504, "API_TIMEOUT");
        }
        if (cause instanceof TypeError) {
          throw new ApiError("Le serveur est momentanément inaccessible. Vérifiez votre connexion puis réessayez.", 0, "API_UNAVAILABLE");
        }
        throw cause;
      })
      .finally(() => {
        window.clearTimeout(timeout);
        csrfRequest = null;
      });
  }
  return csrfRequest;
}

export async function api<T>(path: string, options: RequestInit = {}): Promise<T> {
  const method = (options.method || "GET").toUpperCase();
  const headers = new Headers(options.headers);
  if (options.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  if (!["GET", "HEAD", "OPTIONS"].includes(method)) {
    headers.set("X-CSRF-Token", await getCsrfToken());
  }

  const controller = new AbortController();
  const timeout = window.setTimeout(() => controller.abort(), 10_000);
  try {
    const response = await fetch(path, {
      ...options,
      method,
      headers,
      credentials: "same-origin",
      cache: "no-store",
      signal: options.signal || controller.signal,
    });

    if (response.status === 204) return undefined as T;
    const contentType = response.headers.get("content-type") || "";
    if (!contentType.includes("application/json")) {
      if (response.ok) {
        throw new ApiError("Le serveur a renvoyé une réponse invalide. Veuillez réessayer.", response.status, "INVALID_RESPONSE");
      }
      throw nonJsonApiError(response, "La demande n’a pas pu aboutir. Veuillez vérifier vos informations et réessayer.");
    }

    const data = await response.json() as { error?: string; code?: string } & T;
    if (!response.ok) {
      if (response.status === 403 && data.code === "CSRF_FAILED") csrfToken = null;
      throw new ApiError(data.error || "La demande n’a pas pu aboutir.", response.status, data.code || "REQUEST_FAILED");
    }
    return data;
  } catch (cause) {
    if (controller.signal.aborted) {
      throw new ApiError("Le serveur met trop de temps à répondre. Veuillez réessayer dans un instant.", 504, "API_TIMEOUT");
    }
    if (cause instanceof TypeError) {
      throw new ApiError("Le serveur est momentanément inaccessible. Vérifiez votre connexion puis réessayez.", 0, "API_UNAVAILABLE");
    }
    throw cause;
  } finally {
    window.clearTimeout(timeout);
  }
}

async function downloadFile(path: string, defaultFilename: string, failureMessage: string) {
  const response = await fetch(path, {
    credentials: "same-origin",
    cache: "no-store",
  });
  if (!response.ok) {
    const data = await response.json().catch(() => null) as { error?: string } | null;
    throw new ApiError(data?.error || failureMessage, response.status, "REPORT_FAILED");
  }
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = response.headers.get("content-disposition")?.match(/filename="([^"]+)"/)?.[1] || defaultFilename;
  anchor.click();
  URL.revokeObjectURL(url);
}

export async function downloadReport(report: string) {
  await downloadFile(
    `/api/reports/${encodeURIComponent(report)}.csv`,
    "rapport.csv",
    "Le rapport n’a pas pu être téléchargé.",
  );
}

export async function downloadExecutiveReport() {
  await downloadFile(
    "/api/reports/executive.pdf",
    "rapport-executif-faseg.pdf",
    "Le rapport PDF n’a pas pu être préparé.",
  );
}

export async function downloadEnrollmentRegisterPdf() {
  await downloadFile(
    "/api/reports/enrollments.pdf",
    "registre-inscriptions-faseg.pdf",
    "Le registre PDF des inscriptions n’a pas pu être préparé.",
  );
}

export type NewsMedia = {
  kind: "image" | "video";
  url: string;
  path: string;
  mimeType: string;
  size: number;
  name: string;
};

export async function uploadNewsMedia(file: File): Promise<NewsMedia> {
  const upload = await api<{
    uploadUrl: string;
    path: string;
    publicUrl: string;
    contentType: string;
  }>("/api/news/media/upload-url", {
    method: "POST",
    body: JSON.stringify({
      filename: file.name,
      contentType: file.type,
      size: file.size,
    }),
  });

  const response = await fetch(upload.uploadUrl, {
    method: "PUT",
    headers: {
      "content-type": upload.contentType,
      "x-upsert": "false",
    },
    body: file,
  });
  if (!response.ok) {
    throw new ApiError("L’envoi du média a échoué. Réessayez.", response.status, "NEWS_MEDIA_UPLOAD_FAILED");
  }

  return {
    kind: upload.contentType.startsWith("video/") ? "video" : "image",
    url: upload.publicUrl,
    path: upload.path,
    mimeType: upload.contentType,
    size: file.size,
    name: file.name,
  };
}

export function downloadEnrollmentConfirmation(encodedPdf: string, reference: string) {
  let binary: string;
  try {
    binary = window.atob(encodedPdf);
  } catch {
    throw new ApiError("Le fichier PDF de confirmation est invalide.", 0, "INVALID_CONFIRMATION_PDF");
  }
  if (!binary.startsWith("%PDF-")) {
    throw new ApiError("Le fichier PDF de confirmation est invalide.", 0, "INVALID_CONFIRMATION_PDF");
  }

  const bytes = Uint8Array.from(binary, (character) => character.charCodeAt(0));
  const url = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `confirmation-faseg-${reference}.pdf`;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
