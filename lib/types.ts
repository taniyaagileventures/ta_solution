export type RoleKey = "org_admin" | "ta" | "interviewer" | "employee";

export interface SessionUser {
  id: number;
  email: string;
  full_name: string;
  role: RoleKey;
  job_title: string;
  department: string;
  organization: { id: string; name: string; slug: string };
  must_change_password: boolean;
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
  /** Only present for organization admins. */
  member_count?: number;
}

export interface Option {
  value: string;
  label: string;
}

export interface JobRequestForm {
  required_fields: string[];
  optional_fields: string[];
  job_types: Option[];
  work_modes: Option[];
  experience_levels: Option[];
  education_levels: Option[];
  salary_periods: Option[];
  benefits: Option[];
}

export type JdStatus = "draft" | "pending_approval" | "changes_requested" | "approved" | "published";

export interface JobDescription {
  id: string;
  title: string;
  overview: string;
  responsibilities: string[];
  required_qualifications: string[];
  preferred_qualifications: string[];
  skills: string[];
  compensation: string;
  benefits: string[];
  additional_info: string;
  source: "ai" | "manual";
  created_by_name: string;
  status: JdStatus;
  status_label: string;
  submitted_by_name: string;
  submitted_at: string | null;
  reviewed_by_name: string;
  reviewed_at: string | null;
  review_feedback: string;
  published_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface JobRequest {
  id: string;
  reference: string;
  raised_by_name: string;
  created_at: string;
  job_title: string;
  department: string;
  job_type: string;
  work_mode: string;
  location: string;
  openings: number;
  experience_level: string;
  experience_min: number;
  experience_max: number;
  minimum_education: string;
  skills_technical: string[];
  skills_soft: string[];
  job_summary: string;
  key_responsibilities: string;
  salary_min: string | null;
  salary_max: string | null;
  salary_period: string;
  currency: string;
  benefits: string[];
  benefits_other: string;
  job_description: JobDescription | null;
}

export const ROLE_LABELS: Record<RoleKey, string> = {
  org_admin: "Organization Admin",
  ta: "Talent Acquisition",
  interviewer: "Interviewer",
  employee: "Employee",
};

export const ROLE_KEYS: RoleKey[] = ["org_admin", "ta", "interviewer", "employee"];
