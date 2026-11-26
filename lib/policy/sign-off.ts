// Expert sign-off rule (docs/departments/marketing.md §7 item 5), pure so
// sign-off.check.mjs can run it: in a regulated business, public content goes
// out only when a team member marked expert reviewer has signed it off.
// Returns why it can't go out, or null when it can.
export function signOffProblem(regulated: boolean, reviewedBy: string | null | undefined, expertIds: string[]) {
  if (!regulated) return null;
  if (!reviewedBy) return "needs an expert reviewer's sign-off";
  if (!expertIds.includes(reviewedBy)) return "the sign-off must come from a team member marked expert reviewer";
  return null;
}
