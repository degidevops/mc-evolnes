/**
 * Perbandingan dua dokumen JSON hasil parse.
 *
 * `canonicalJson` (per docs/SCHEMAS.md §3.1) berarti "bandingkan struktur
 * yang di-parse", bukan byte mentah. Perbandingan dilakukan secara struktural
 * rekursif; urutan key tidak relevan. Angka dibandingkan dengan === setelah
 * parse (IEEE-754); string dibandingkan apa adanya.
 */

export interface JsonCompareOptions {
  /** Bila true, objek aktual boleh memiliki key tambahan di luar expected. Default: false. */
  allowExtraKeys?: boolean;
}

export function jsonDeepEqual(actual: unknown, expected: unknown, opts: JsonCompareOptions = {}): boolean {
  const allowExtra = opts.allowExtraKeys === true;

  if (expected === null || typeof expected !== "object") {
    return Object.is(actual, expected) || actual === expected;
  }
  if (Array.isArray(expected)) {
    if (!Array.isArray(actual) || actual.length !== expected.length) return false;
    return expected.every((item, i) => jsonDeepEqual(actual[i], item, opts));
  }
  if (actual === null || typeof actual !== "object" || Array.isArray(actual)) return false;

  const expObj = expected as Record<string, unknown>;
  const actObj = actual as Record<string, unknown>;
  const expKeys = Object.keys(expObj);
  const actKeys = Object.keys(actObj);

  if (!allowExtra) {
    if (actKeys.length !== expKeys.length) return false;
    for (const key of actKeys) {
      if (!Object.prototype.hasOwnProperty.call(expObj, key)) return false;
    }
  } else {
    for (const key of expKeys) {
      if (!Object.prototype.hasOwnProperty.call(actObj, key)) return false;
    }
  }
  return expKeys.every((key) => jsonDeepEqual(actObj[key], expObj[key], opts));
}

/** Parse file/string sebagai JSON dengan error yang jelas. */
export function parseJson(text: string, what: string): unknown {
  try {
    return JSON.parse(text);
  } catch (err) {
    throw new Error(`${what} is not valid JSON: ${(err as Error).message}`);
  }
}
