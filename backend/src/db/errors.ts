import { ConflictError, BadRequestError, UnprocessableEntityError, AppError } from "../errors/app-error.js";

export interface PgErrorLike {
  code: string;
  constraint?: string;
  detail?: string;
  table?: string;
  column?: string;
}

export function isPgError(error: unknown): error is PgErrorLike {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    typeof (error as { code: unknown }).code === "string"
  );
}

const UNIQUE_CONSTRAINT_MESSAGES: Record<string, string> = {
  users_email_key: "An account with this email already exists.",
  users_employee_code_key: "An account with this employee code already exists.",
  operation_masters_code_key: "An Operation Master with this code already exists.",
  work_centre_masters_code_key: "A Work Centre Master with this code already exists.",
  routing_masters_code_key: "A Routing Master with this code already exists.",
  quality_parameter_masters_code_key: "A Quality Parameter Master with this code already exists.",
  defect_reason_masters_code_key: "A Defect Reason Master with this code already exists.",
  downtime_reason_masters_code_key: "A Downtime Reason Master with this code already exists.",
  production_orders_order_number_key: "A Production Order with this order number already exists.",
  order_operations_order_id_sequence_key: "Duplicate operation sequence for this Production Order.",
  routing_steps_routing_id_sequence_key: "Duplicate step sequence inside this Routing Master.",
};

const CHECK_CONSTRAINT_MESSAGES: Record<string, string> = {
  production_orders_due_date_check: "Due date cannot be earlier than start date.",
  production_orders_produced_qty_check: "Produced quantity must be between 0 and target quantity.",
  production_orders_quality_bounds_chk: "Accepted + Rejected quantity cannot exceed Produced quantity.",
  production_orders_rework_bounds_chk: "Rework quantity cannot exceed Rejected quantity.",
  production_orders_handover_bounds_chk: "Handed over quantity cannot exceed Accepted quantity.",
  order_operations_produced_qty_check: "Operation produced quantity cannot exceed target quantity.",
  order_operations_pause_reason_chk: "A downtime/pause reason is required when pausing an operation.",
  quality_inspections_qty_bounds_chk: "Accepted + Rejected quantity cannot exceed Inspected quantity.",
  quality_inspections_rework_bounds_chk: "Rework quantity cannot exceed Rejected quantity.",
  quality_inspections_defect_required_chk: "Defect Category is required when rejected quantity is greater than zero.",
  production_issues_resolved_meta_chk: "Resolution remarks are required before resolving an issue.",
  finished_goods_handovers_qty_bounds_chk: "Handover quantity exceeds available accepted quantity.",
};

export function mapPgErrorToAppError(error: unknown): AppError | undefined {
  if (!isPgError(error)) return undefined;

  switch (error.code) {
    case "23505": {
      const msg =
        (error.constraint && UNIQUE_CONSTRAINT_MESSAGES[error.constraint]) ||
        "A record with the same unique key already exists.";
      return new ConflictError(msg, "UNIQUE_VIOLATION");
    }
    case "23503": {
      return new ConflictError(
        "Referenced master or parent record does not exist or is in use.",
        "FOREIGN_KEY_VIOLATION",
      );
    }
    case "23514": {
      const msg =
        (error.constraint && CHECK_CONSTRAINT_MESSAGES[error.constraint]) ||
        "Database integrity constraint check failed.";
      return new UnprocessableEntityError(msg, "CHECK_CONSTRAINT_VIOLATION");
    }
    case "22P02": {
      return new BadRequestError("Malformed identifier or input syntax.", "INVALID_INPUT_SYNTAX");
    }
    case "23502": {
      return new BadRequestError(
        `Missing required database field${error.column ? `: ${error.column}` : ""}.`,
        "NOT_NULL_VIOLATION",
      );
    }
    case "40001":
    case "40P01": {
      return new ConflictError(
        "Concurrent update conflict detected; please retry the operation.",
        "CONCURRENT_MODIFICATION",
      );
    }
    default:
      return undefined;
  }
}
