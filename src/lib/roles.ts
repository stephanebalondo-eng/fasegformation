export const ROLE_LABELS: Record<string, string> = {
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

export const ROLE_OPTIONS = Object.entries(ROLE_LABELS);

export const ACCESS_READ_ROLES = ["ministre", "dircab", "responsable_technique"] as const;
export const ACCESS_MANAGE_ROLES = ["ministre", "responsable_technique"] as const;
export const PEDAGOGICAL_ROLES = [
  "ministre",
  "vice_ministre",
  "responsable_technique",
  "responsable_pedagogique",
  "secretaire",
  "charge_formation",
  "formateur",
] as const;
export const ENROLLMENT_MANAGER_ROLES = [
  "ministre",
  "vice_ministre",
  "responsable_technique",
  "responsable_pedagogique",
  "secretaire",
  "charge_formation",
] as const;
export const ENROLLMENT_DELETE_ROLES = ["ministre", "vice_ministre", "responsable_technique"] as const;
export const TRAINING_MANAGER_ROLES = [
  "ministre",
  "vice_ministre",
  "responsable_technique",
  "responsable_pedagogique",
  "charge_formation",
] as const;
export const FINANCE_ROLES = ["ministre", "tresorier"] as const;
export const SETTINGS_ROLES = ["ministre", "responsable_technique"] as const;
export const ACTIVITY_READ_ROLES = Object.keys(ROLE_LABELS);
export const ACTIVITY_MANAGE_ROLES = [
  "ministre",
  "vice_ministre",
  "dircab",
  "secretaire",
  "charge_formation",
  "communication",
  "responsable_pedagogique",
  "responsable_technique",
] as const;
export const ACTIVITY_APPROVAL_ROLES = ["ministre", "vice_ministre"] as const;
export const INITIATIVE_READ_ROLES = ACTIVITY_READ_ROLES;
export const INITIATIVE_MANAGE_ROLES = ACTIVITY_MANAGE_ROLES;
export const INITIATIVE_APPROVAL_ROLES = ACTIVITY_APPROVAL_ROLES;
export const PARTNER_READ_ROLES = ["ministre", "vice_ministre", "dircab", "communication"] as const;
export const PARTNER_MANAGE_ROLES = PARTNER_READ_ROLES;
export const PARTNER_APPROVAL_ROLES = ["ministre", "vice_ministre"] as const;
export const CALL_READ_ROLES = ["ministre", "vice_ministre", "dircab", "secretaire", "communication"] as const;
export const CALL_MANAGE_ROLES = ["ministre", "vice_ministre", "dircab", "communication"] as const;
export const CALL_APPLICATION_READ_ROLES = ["ministre", "vice_ministre", "dircab", "secretaire"] as const;
export const CALL_APPLICATION_MANAGE_ROLES = CALL_APPLICATION_READ_ROLES;
export const CALL_APPROVAL_ROLES = ["ministre", "vice_ministre"] as const;
export const NEWS_READ_ROLES = ["ministre", "vice_ministre", "dircab", "secretaire", "communication"] as const;
export const NEWS_MANAGE_ROLES = ["ministre", "vice_ministre", "dircab", "secretaire", "communication"] as const;
export const NEWS_APPROVAL_ROLES = ["ministre", "vice_ministre"] as const;
export const DOCUMENT_READ_ROLES = ["ministre", "vice_ministre", "dircab", "secretaire", "communication"] as const;
export const DOCUMENT_MANAGE_ROLES = ["ministre", "vice_ministre", "dircab", "secretaire", "communication"] as const;
export const DOCUMENT_APPROVAL_ROLES = ["ministre", "vice_ministre"] as const;
export const SERVICE_READ_ROLES = ["ministre", "vice_ministre", "dircab", "secretaire", "charge_formation", "communication"] as const;
export const SERVICE_MANAGE_ROLES = ["ministre", "vice_ministre", "dircab", "secretaire", "charge_formation", "communication"] as const;
export const SERVICE_APPROVAL_ROLES = ["ministre", "vice_ministre"] as const;
export const COMMUNITY_READ_ROLES = ["ministre", "vice_ministre", "dircab", "secretaire", "communication"] as const;
export const COMMUNITY_MANAGE_ROLES = ["ministre", "vice_ministre", "dircab", "secretaire", "communication"] as const;
export const COMMUNITY_APPROVAL_ROLES = ["ministre", "vice_ministre"] as const;
export const BOKOLA_READ_ROLES = ["ministre", "vice_ministre", "dircab", "responsable_technique"] as const;
export const BOKOLA_MANAGE_ROLES = ["ministre", "vice_ministre", "dircab"] as const;

export function hasRole(role: string | undefined, allowedRoles: readonly string[]) {
  return role !== undefined && allowedRoles.includes(role);
}

export function roleLabel(role: string) {
  return ROLE_LABELS[role] || role.replaceAll("_", " ");
}
