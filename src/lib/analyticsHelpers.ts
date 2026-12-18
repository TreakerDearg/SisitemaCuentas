/**
 * Utilidades compartidas para los endpoints de /api/analytics/*.
 * Garantiza parsing determinista de fechas YYYY-MM-DD en UTC,
 * coincidiendo con la forma en que WorkSession.date es persistido.
 */

const DATE_ONLY_RE = /^\d{4}-\d{2}-\d{2}$/;

export function parseStartOfDayUTC(dateStr: string): Date {
  if (DATE_ONLY_RE.test(dateStr)) {
    return new Date(`${dateStr}T00:00:00.000Z`);
  }
  const d = new Date(dateStr);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 0, 0, 0, 0));
}

export function parseEndOfDayUTC(dateStr: string): Date {
  if (DATE_ONLY_RE.test(dateStr)) {
    return new Date(`${dateStr}T23:59:59.999Z`);
  }
  const d = new Date(dateStr);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 23, 59, 59, 999));
}

export function buildSessionDateFilter(
  from: string | null,
  to: string | null
): Record<string, Date> | undefined {
  if (!from && !to) return undefined;
  const dateFilter: Record<string, Date> = {};
  if (from) dateFilter.$gte = parseStartOfDayUTC(from);
  if (to) dateFilter.$lte = parseEndOfDayUTC(to);
  return dateFilter;
}

/**
 * Calcula el rango inmediatamente anterior de igual duración (en días completos UTC).
 * Ej: si from=2026-12-17 y to=2026-12-17 (1 día), devuelve 2026-12-16 00:00:00Z .. 23:59:59.999Z.
 */
export function getPreviousPeriodRange(from: string, to: string): { prevFrom: Date; prevTo: Date } {
  const start = parseStartOfDayUTC(from);
  const end = parseEndOfDayUTC(to);
  const spanMs = end.getTime() - start.getTime() + 1; // múltiplo exacto de 86.400.000 ms
  const prevTo = new Date(start.getTime() - 1);
  const prevFrom = new Date(start.getTime() - spanMs);
  return { prevFrom, prevTo };
}
