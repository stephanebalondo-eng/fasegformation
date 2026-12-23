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
export const TRAINING_MANAGER_ROLES = [
  "ministre",
  "vice_ministre",
  "responsable_technique",
  "responsable_pedagogique",
  "charge_formation",
] as const;
export const FINANCE_ROLES = ["ministre", "tresorier"] as const;
export const SETTINGS_ROLES = ["ministre", "responsable_technique"] as const;

export function hasRole(role: string | undefined, allowedRoles: readonly string[]) {
  return role !== undefined && allowedRoles.includes(role);
}

export function roleLabel(role: string) {
  return ROLE_LABELS[role] || role.replaceAll("_", " ");
}
