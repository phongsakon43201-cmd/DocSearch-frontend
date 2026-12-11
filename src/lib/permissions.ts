import type { MemberRole } from "./apiClient";

export function canManageTenantSettings(role: MemberRole | undefined): boolean {
  return role === "owner" || role === "admin";
}
