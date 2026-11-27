/** Lowercase, remove accents and punctuation, keep Latin/Arabic letters and digits. */
export function normalize(s: string): string {
  return s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[ً-ْـ]/g, "") // Arabic diacritics and tatweel
    .replace(/[^a-z0-9؀-ۿ]+/g, " ")
    .trim();
}

/** True if the normalized text contains the phrase as whole words. */
export function hasPhrase(text: string, phrase: string): boolean {
  return phrase.length > 0 && ` ${text} `.includes(` ${phrase} `);
}

/** True if any of the words/phrases appears as whole words. */
export function hasAny(text: string, words: string[]): boolean {
  return words.some((w) => hasPhrase(text, w));
}

export const hasArabicScript = (s: string) => /[؀-ۿ]/.test(s);

export const formatNumber = (n: number) => new Intl.NumberFormat("fr-FR").format(n);
