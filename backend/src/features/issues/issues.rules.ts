import { UnprocessableEntityError } from "../../errors/app-error.js";
import type { IssueStatus } from "../../types/domain.js";

export function assertValidIssueTransition(
  currentStatus: IssueStatus,
  nextStatus: IssueStatus,
): void {
  if (currentStatus === "Resolved") {
    throw new UnprocessableEntityError(
      "Resolved issues are closed and cannot transition further.",
      "INVALID_ISSUE_TRANSITION",
    );
  }
  if (currentStatus === "In Progress" && nextStatus === "In Progress") {
    throw new UnprocessableEntityError(
      "Issue is already 'In Progress'.",
      "INVALID_ISSUE_TRANSITION",
    );
  }
}
