/**
 * Statistik binomial eksak untuk perbandingan berpasangan (McNemar).
 * Tanpa dependensi eksternal; aman untuk n kecil, yang justru kasus kita.
 */

/** log(n!) via log-gamma (Lanczos) untuk stabilitas numerik. */
function logGamma(z: number): number {
  const p = [
    676.5203681218851, -1259.1392167224028, 771.32342877765313,
    -176.61502916214059, 12.507343278686905, -0.13857109526572012,
    9.9843695780195716e-6, 1.5056327351493116e-7,
  ];
  if (z < 0.5) return Math.log(Math.PI / Math.sin(Math.PI * z)) - logGamma(1 - z);
  const zz = z - 1;
  let x = 0.99999999999980993;
  for (let i = 0; i < p.length; i += 1) x += p[i]! / (zz + i + 1);
  const t = zz + p.length - 0.5;
  return 0.5 * Math.log(2 * Math.PI) + (zz + 0.5) * Math.log(t) - t + Math.log(x);
}

function logChoose(n: number, k: number): number {
  if (k < 0 || k > n) return -Infinity;
  return logGamma(n + 1) - logGamma(k + 1) - logGamma(n - k + 1);
}

/** p two-sided untuk X ~ Binomial(n, 0.5): P(|X - n/2| >= |k - n/2|)... exact: 2 * P(X <= min(k, n-k)), dibatasi 1. */
export function exactBinomialTwoSidedP(k: number, n: number): number {
  if (n <= 0) return 1;
  const lower = Math.min(k, n - k);
  let tail = 0;
  for (let i = 0; i <= lower; i += 1) {
    tail += Math.exp(logChoose(n, i) - n * Math.LN2);
  }
  return Math.min(1, 2 * tail);
}

/** McNemar exact test untuk sel konkordansi (b, c). Mengembalikan p dua sisi. */
export function mcnemarExact(b: number, c: number): number {
  const n = b + c;
  if (n === 0) return 1;
  return exactBinomialTwoSidedP(Math.min(b, c), n);
}
