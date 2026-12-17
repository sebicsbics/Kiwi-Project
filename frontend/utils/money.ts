// All money is integer cents (price_cents). Never use float math on it.

/** Bolivian format: "Bs 4.250,00". */
export function formatBOB(cents: number): string {
  const whole = String(Math.floor(cents / 100)).replace(/\B(?=(\d{3})+$)/g, '.');
  const frac = String(cents % 100).padStart(2, '0');
  return `Bs ${whole},${frac}`;
}

/** Parses user text ("19.99" or "19,99") to cents. Returns null if invalid or not positive. */
export function parseToCents(text: string): number | null {
  const m = /^(\d+)(?:[.,](\d{1,2}))?$/.exec(text.trim());
  if (!m) return null;
  const cents = Number(m[1]) * 100 + Number((m[2] ?? '').padEnd(2, '0'));
  return Number.isSafeInteger(cents) && cents > 0 ? cents : null;
}
