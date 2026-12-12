import type { ValidationIssue } from "@/lib/api/contracts";

export function issuesToFieldErrors(
  issues: ValidationIssue[],
): Record<string, string> {
  return issues.reduce<Record<string, string>>((errors, issue) => {
    const field = issue.location.at(-1);
    if (typeof field === "string" && field !== "body" && !errors[field]) {
      errors[field] = issue.message;
    }
    return errors;
  }, {});
}
