/** Human-readable labels for the enum values the API returns. */
const LABELS: Record<string, string> = {
  full_time: "Full-time",
  part_time: "Part-time",
  contract: "Contract",
  internship: "Internship",
  onsite: "Onsite",
  hybrid: "Hybrid",
  remote: "Remote",
  fresher: "Fresher",
  junior: "Junior",
  mid: "Mid",
  senior: "Senior",
  lead: "Lead",
  "12th": "12th",
  diploma: "Diploma",
  graduate: "Graduate",
  post_graduate: "Post-graduate",
  phd: "PhD",
  per_month: "per month",
  per_year: "per year",
  health_insurance: "Health insurance",
  pf: "PF",
  bonus: "Bonus",
  paid_leave: "Paid leave",
  gratuity: "Gratuity",
  learning_budget: "Learning budget",
};

/** Display text for an API enum value; unknown values are shown as-is. */
export const label = (value: string): string => LABELS[value] ?? value;
