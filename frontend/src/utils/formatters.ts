export function formatDisplayDate(date: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(date);
}

export function formatShortDate(isoDate: string): string {
  const parsed = new Date(isoDate);
  if (Number.isNaN(parsed.getTime())) {
    return isoDate;
  }
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(parsed);
}

export function formatDateTime(isoOrText: string): string {
  const parsed = new Date(isoOrText);
  if (Number.isNaN(parsed.getTime())) {
    return isoOrText;
  }
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(parsed);
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat('en-US').format(value);
}

/**
 * Standard Production progress formula:
 * Remaining to Produce = Target Quantity - Total Produced Quantity
 */
export function computeRemainingQty(targetQty: number, producedQty: number): number {
  return Math.max(0, targetQty - producedQty);
}

export function computeCompletionPercent(produced: number, planned: number): number {
  if (planned <= 0) return 0;
  const clamped = Math.min(planned, Math.max(0, produced));
  return Number(((clamped / planned) * 100).toFixed(2));
}

export function getTodayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}
