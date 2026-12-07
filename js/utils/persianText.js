// Persian text normalization and collation ported from the legacy accounting catalog sorter.
const PERSIAN_ORDER = "0123456789آاٱبپتثجچحخدذرزژسشصضطظعغفقکگلمنوهی";
const RANK = new Map(Array.from(PERSIAN_ORDER, (character, index) => [character, index]));
const TRANSLATION = new Map(Object.entries({
  "ي":"ی","ى":"ی","ك":"ک","ة":"ه","ۀ":"ه","ؤ":"و","إ":"ا","أ":"ا","ٱ":"ا",
  "ـ":"","\u200c":"","\u200d":""
}));
export function normalizePersian(value) {
  const source = String(value ?? "").normalize("NFKC").replace(/[يىكةۀؤإأٱـ\u200c\u200d]/g, character => TRANSLATION.get(character) ?? character).toLocaleLowerCase("fa");
  return Array.from(source).filter(character => !/\p{M}/u.test(character) && !/\s/u.test(character)).join("");
}
export function comparePersian(left, right) {
  const a = Array.from(normalizePersian(left));
  const b = Array.from(normalizePersian(right));
  const length = Math.min(a.length, b.length);
  for (let index = 0; index < length; index++) {
    const ac = a[index], bc = b[index];
    const ar = RANK.has(ac) ? RANK.get(ac) : 1000 + ac.codePointAt(0);
    const br = RANK.has(bc) ? RANK.get(bc) : 1000 + bc.codePointAt(0);
    if (ar !== br) return ar - br;
  }
  return a.length - b.length;
}
export function searchPersian(haystack, needle) {
  const query = normalizePersian(needle);
  return !query || normalizePersian(haystack).includes(query);
}
