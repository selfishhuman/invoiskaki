// Recognise small spoken quantities and ringgit/sen amounts before checking transcript evidence.
// Preserve all other wording; unsupported numbers stay missing for seller review.
export function spokenNumbers(text: string) {
  const words: Record<string, number> = {
    zero: 0,
    one: 1,
    two: 2,
    three: 3,
    four: 4,
    five: 5,
    six: 6,
    seven: 7,
    eight: 8,
    nine: 9,
    ten: 10,
    eleven: 11,
    twelve: 12,
    thirteen: 13,
    fourteen: 14,
    fifteen: 15,
    sixteen: 16,
    seventeen: 17,
    eighteen: 18,
    nineteen: 19,
    twenty: 20,
    thirty: 30,
    forty: 40,
    fifty: 50,
    sixty: 60,
    seventy: 70,
    eighty: 80,
    ninety: 90,
    kosong: 0,
    satu: 1,
    dua: 2,
    tiga: 3,
    empat: 4,
    lima: 5,
    enam: 6,
    tujuh: 7,
    lapan: 8,
    sembilan: 9,
    sepuluh: 10,
    sebelas: 11,
  }
  return text
    .toLowerCase()
    .replace(/\b[a-z]+\b/g, (w) =>
      Object.hasOwn(words, w) ? String(words[w]) : w,
    )
    .replace(
      /\b([2-9]) puluh(?: ([1-9])\b)?/g,
      (_, a: string, b: string | undefined) => String(+a * 10 + Number(b || 0)),
    )
    .replace(/\b([2-9]) belas\b/g, (_, n: string) => String(10 + Number(n)))
    .replace(/\b([2-9])0[- ]([1-9])\b/g, "$1$2")
    .replace(
      /\b(\d+) ringgit(?: and| dan)? (\d{1,2}) (?:sen|cents?)\b/g,
      (_, a: string, b: string) => a + "." + b.padStart(2, "0"),
    )
    .replace(
      /\b(\d+) (?:sen|cents?)\b/g,
      (_, s: string) =>
        String(Math.floor(+s / 100)) + "." + String(+s % 100).padStart(2, "0"),
    )
}
