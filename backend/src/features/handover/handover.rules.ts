import { UnprocessableEntityError } from "../../errors/app-error.js";

export function assertHandoverWithinAcceptedBalance(
  acceptedQty: number,
  handedOverQty: number,
  requestedQty: number,
): number {
  if (!Number.isInteger(requestedQty) || requestedQty <= 0) {
    throw new UnprocessableEntityError(
      "Quantity to hand over must be a positive whole number.",
      "INVALID_HANDOVER_QUANTITY",
    );
  }
  const available = Math.max(0, acceptedQty - handedOverQty);
  if (requestedQty > available) {
    throw new UnprocessableEntityError(
      `Handover quantity (${requestedQty}) cannot exceed available accepted quantity (${available}).`,
      "HANDOVER_EXCEEDS_ACCEPTED",
    );
  }
  return available;
}
