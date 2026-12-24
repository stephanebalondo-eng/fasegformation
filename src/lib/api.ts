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
    csrfRequest = fetch("/api/auth/csrf", { credentials: "same-origin", cache: "no-store" })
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
      .finally(() => { csrfRequest = null; });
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

  let response: Response;
  try {
    response = await fetch(path, { ...options, method, headers, credentials: "same-origin", cache: "no-store" });
  } catch {
    throw new ApiError("Le serveur est momentanément inaccessible. Vérifiez que le service API est démarré.", 0, "API_UNAVAILABLE");
  }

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
    "Le rapport PDF n’a pas pu être généré.",
  );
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
