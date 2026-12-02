export type RoleKey = "org_admin" | "ta" | "interviewer" | "employee";

export interface SessionUser {
  id: number;
  email: string;
  full_name: string;
  role: RoleKey;
  job_title: string;
  department: string;
  organization: { id: string; name: string; slug: string };
}

export interface Organization {
  id: string;
  name: string;
  slug: string;
  industry: string;
  created_at: string;
}

export interface Employee {
  id: string;
  full_name: string;
  email: string;
  role: RoleKey;
  job_title: string;
  department: string;
  is_active: boolean;
  joined_at: string;
}

export interface RoleInfo {
  key: RoleKey;
  label: string;
  scope: string;
  description: string;
  responsibilities: string[];
  member_count: number;
}

export const ROLE_LABELS: Record<RoleKey, string> = {
  org_admin: "Organization Admin",
  ta: "Talent Acquisition",
  interviewer: "Interviewer",
  employee: "Employee",
};

export const ROLE_KEYS: RoleKey[] = ["org_admin", "ta", "interviewer", "employee"];
