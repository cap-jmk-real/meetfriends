const POSTCODE_RE = /\b\d{5}\b/;
const BERLIN_RE = /\bBerlin\b/i;

export function isCompleteBerlinAddress(address?: string): boolean {
  if (!address) return false;
  return BERLIN_RE.test(address) && POSTCODE_RE.test(address);
}

export function ensureFullBerlinAddress(
  base: string,
  reversePostcode?: string,
): string {
  const hasPostcode = POSTCODE_RE.test(base);
  const hasBerlin = BERLIN_RE.test(base);
  const streetPart = (base.split(",")[0] ?? "").trim();

  let result = base.trim();

  if (!hasPostcode) {
    const pc = reversePostcode?.trim();
    if (pc && hasBerlin) {
      const matched = base.match(/^(.*?)\s*Berlin$/i);
      const head = matched?.[1]?.trim() || streetPart;
      result = [head, `${pc} Berlin`].filter(Boolean).join(", ");
    } else if (pc) {
      result = `${result}, ${pc} Berlin`;
    } else if (/\S/.test(streetPart)) {
      result = hasBerlin ? result : `${result}, Berlin`;
    }
  } else if (!hasBerlin) {
    result = `${result} Berlin`;
  }

  return result.replace(/,\s*,/g, ",").replace(/^,\s*/, "").trim();
}