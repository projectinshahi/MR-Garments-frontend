import type { RecordStatus, Role, User } from "@/types/domain";

export const ALL = "all";

/** What deactivating a user changes, in the confirmations on the list and the form (proposed wording, contract D3). */
export const DEACTIVATE_NOTE = "They're signed out at once and can't sign in. Their name stays on everything they recorded.";

export type UserStatusFilter = "active" | "inactive" | typeof ALL;

export type UserFilters = {
  /** Matches the name or the email, case-insensitive. */
  query: string;
  role: Role | typeof ALL;
  status: UserStatusFilter;
};

const STATUS: Record<Exclude<UserStatusFilter, typeof ALL>, RecordStatus> = { active: "Active", inactive: "Inactive" };

export function filterUsers<T extends User>(users: T[], { query, role, status }: UserFilters): T[] {
  const q = query.trim().toLowerCase();
  return users.filter(
    (user) =>
      (!q || user.name.toLowerCase().includes(q) || user.email.toLowerCase().includes(q)) &&
      (role === ALL || user.role === role) &&
      (status === ALL || user.status === STATUS[status]),
  );
}
