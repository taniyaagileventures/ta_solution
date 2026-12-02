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

export interface Option {
  value: string;
  label: string;
}

export interface JobRequestForm {
  required_fields: string[];
  employment_types: Option[];
  work_modes: Option[];
  hiring_types: Option[];
  priorities: Option[];
}

export interface JobRequest {
  id: string;
  reference: string;
  raised_by_name: string;
  created_at: string;
  job_title: string;
  department: string;
  hiring_manager: string;
  hiring_manager_name: string;
  positions: number;
  employment_type: string;
  work_mode: string;
  work_location: string;
  hiring_type: string;
  priority: "high" | "medium" | "low";
  target_joining_date: string;
  job_description: string;
  required_skills: string[];
  minimum_experience: string;
  education_qualification: string;
  salary_min: string;
  salary_max: string;
  currency: string;
  business_justification: string;
}

export const ROLE_LABELS: Record<RoleKey, string> = {
  org_admin: "Organization Admin",
  ta: "Talent Acquisition",
  interviewer: "Interviewer",
  employee: "Employee",
};

export const ROLE_KEYS: RoleKey[] = ["org_admin", "ta", "interviewer", "employee"];
