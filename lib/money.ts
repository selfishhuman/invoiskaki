// Keep decimal input as text until the final conversion to integer sen.
function safe(value: bigint) {
  const n = Number(value)
  if (!Number.isSafeInteger(n))
    throw new RangeError("Amount exceeds safe integer range")
  return n
}

export function toSen(ringgit: string): number {
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(ringgit.trim())
  if (!match)
    throw new RangeError("Expected ringgit with up to two decimal places")
  return safe(BigInt(match[1]) * 100n + BigInt((match[2] ?? "").padEnd(2, "0")))
}

export function formatRM(sen: number): string {
  if (!Number.isSafeInteger(sen)) throw new RangeError("Expected integer sen")
  const digits = Math.abs(sen).toString().padStart(3, "0")
  return (
    (sen < 0 ? "-" : "") +
    "RM" +
    digits.slice(0, -2).replace(/\B(?=(\d{3})+(?!\d))/g, ",") +
    "." +
    digits.slice(-2)
  )
}

export function lineSen(qty: number, unitPrice: number, discount = 0): number {
  if (
    !Number.isFinite(qty) ||
    qty <= 0 ||
    ![unitPrice, discount].every((n) => Number.isSafeInteger(n) && n >= 0)
  )
    throw new RangeError("Invalid quantity, price or discount")
  const [decimal, exp = "0"] = String(qty).split("e")
  const [whole, fraction = ""] = decimal.split(".")
  const scale = fraction.length - Number(exp)
  const divisor = 10n ** BigInt(Math.max(0, scale))
  const product =
    BigInt(whole + fraction) *
    BigInt(unitPrice) *
    10n ** BigInt(Math.max(0, -scale))
  const net = (product + divisor / 2n) / divisor - BigInt(discount)
  if (net < 0n) throw new RangeError("Discount exceeds line amount")
  return safe(net)
}
