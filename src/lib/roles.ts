import type { AppRole } from "@/lib/types";

export const ROLE_LABELS: Record<AppRole, string> = {
  administrador: "Administrador",
  propietario: "Propietario",
  responsable: "Responsable del almacén",
  operario: "Operario",
  lectura: "Solo lectura",
};

export const WRITE_ROLES: AppRole[] = [
  "administrador",
  "propietario",
  "responsable",
  "operario",
];

export const MANAGE_SHELVES_ROLES: AppRole[] = [
  "administrador",
  "propietario",
  "responsable",
];

export const MANAGE_USERS_ROLES: AppRole[] = [
  "administrador",
  "propietario",
];

export const VIEW_REPORTS_ROLES: AppRole[] = [
  "administrador",
  "propietario",
  "responsable",
];

export function canWrite(role: AppRole): boolean {
  return WRITE_ROLES.includes(role);
}

export function canManageShelves(role: AppRole): boolean {
  return MANAGE_SHELVES_ROLES.includes(role);
}

export function canManageUsers(role: AppRole): boolean {
  return MANAGE_USERS_ROLES.includes(role);
}

export function canViewReports(role: AppRole): boolean {
  return VIEW_REPORTS_ROLES.includes(role);
}

export function isAppRole(value: string): value is AppRole {
  return value in ROLE_LABELS;
}
