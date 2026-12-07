// Token amounts are integers in base units on-chain (XLM and Stellar USDC use
// 7 decimals: 1 XLM = 10_000_000 stroops). These helpers convert to and from
// decimal strings without floating point.

/** "1.5" -> 15000000n (with 7 decimals). Throws on bad input or too many decimals. */
export function parseAmount(value: string, decimals = 7): bigint {
  const s = value.trim();
  const m = /^(\d+)(?:\.(\d*))?$/.exec(s);
  if (!m) throw new Error(`Not a valid amount: "${value}"`);
  const whole = m[1]!;
  const frac = m[2] ?? "";
  if (frac.length > decimals) throw new Error(`At most ${decimals} decimal places allowed`);
  return BigInt(whole + frac.padEnd(decimals, "0"));
}

/** 15000000n -> "1.5" (with 7 decimals). Trailing zeros are dropped. */
export function formatAmount(units: bigint, decimals = 7, opts: { minFraction?: number } = {}): string {
  const neg = units < 0n;
  const abs = neg ? -units : units;
  const base = 10n ** BigInt(decimals);
  const whole = abs / base;
  let frac = (abs % base).toString().padStart(decimals, "0").replace(/0+$/, "");
  if (opts.minFraction && frac.length < opts.minFraction) frac = frac.padEnd(opts.minFraction, "0");
  return (neg ? "-" : "") + whole.toString() + (frac ? "." + frac : "");
}

/** Date -> unix seconds as the contract expects for slot times. */
export const toUnixSeconds = (d: Date): bigint => BigInt(Math.floor(d.getTime() / 1000));

/** Contract timestamp (unix seconds) -> Date. */
export const fromUnixSeconds = (s: bigint | number): Date => new Date(Number(s) * 1000);
