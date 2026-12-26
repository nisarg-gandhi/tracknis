// sin, cos, atan2, exp and friends from nothing but + - * / and square roots, which every browser and every server works out
// to the last digit alike. The built-in ones may differ in that digit. In the pit lane, where the limiter holds the car exactly at
// its speed, that was enough for another lap: the board, which drives every lap again, turned real ones away.
// The polynomials are the well-known ones from fdlibm (Sun Microsystems, free to use).
const { abs, round, sqrt } = Math;

/** Half pi in two parts, so little is lost when whole quarter turns are taken off. Good for angles of a few turns. */
const QUARTER = 1.57079632673412561417, REST = 6.07710050650619224932e-11;
const sinSmall = (x: number) => { const z = x * x; return x + x * z * (-1.66666666666666324348e-1 + z * (8.33333333332248946124e-3 + z * (-1.98412698298579493134e-4 + z * (2.75573137070700676789e-6 + z * (-2.50507602534068634195e-8 + z * 1.58969099521155010221e-10))))); };
const cosSmall = (x: number) => { const z = x * x, h = z / 2, w = 1 - h; return w + (1 - w - h + z * z * (4.16666666666666019037e-2 + z * (-1.38888888888741095749e-3 + z * (2.48015872894767294178e-5 + z * (-2.75573143513906633035e-7 + z * (2.08757232129817482790e-9 + z * -1.13596475577881948265e-11)))))); };
/** `turn` quarter turns further than `x`. */
function wave(x: number, turn: number) { const n = round(x / (QUARTER + REST)), r = x - n * QUARTER - n * REST, q = (((n + turn) % 4) + 4) % 4, v = q % 2 ? cosSmall(r) : sinSmall(r); return q > 1 ? -v : v; }
export const sin = (x: number) => wave(x, 0);
export const cos = (x: number) => wave(x, 1);

const AT = [3.33333333333329318027e-1, -1.99999999998764832476e-1, 1.42857142725034663711e-1, -1.11111104054623557880e-1, 9.09088713343650656196e-2, -7.69187620504482999495e-2, 6.66107313738753120669e-2, -5.83357013379057348645e-2, 4.97687799461593236017e-2, -3.65315727442169155270e-2, 1.62858201153657823623e-2] as const;
/** For 0 to 1: first brought close to 0, half, or 1. */
function atanSmall(x: number) {
  const base = x < .4375 ? 0 : x < .6875 ? 4.63647609000806093515e-1 : 7.85398163397448278999e-1, tail = x < .4375 ? 0 : x < .6875 ? 2.26987774529616870924e-17 : 3.06161699786838301793e-17;
  const t = x < .4375 ? x : x < .6875 ? (2 * x - 1) / (2 + x) : (x - 1) / (x + 1), z = t * t; let s = 0; for (let i = AT.length - 1; i >= 0; i--) s = AT[i]! + z * s; return base - (t * z * s - tail - t);
}
const HALF = 1.57079632679489655800, WHOLE = 3.14159265358979311600;
export function atan2(y: number, x: number) {
  const u = abs(x), v = abs(y); if (!u && !v) return 0;
  const a = v <= u ? atanSmall(v / u) : HALF - atanSmall(u / v), b = x < 0 ? WHOLE - a : a; return y < 0 ? -b : b;
}

const LN2 = 6.93147180369123816490e-1, LN2_REST = 1.90821492927058770002e-10;
/** Doubles or halves `v` as often as asked. */
const scale = (v: number, n: number) => { const f = n < 0 ? .5 : 2; for (let k = abs(n); k > 0; k--) v *= f; return v; };
export function exp(x: number) {
  if (x < -745) return 0; const n = round(x / (LN2 + LN2_REST)), hi = x - n * LN2, lo = n * LN2_REST, r = hi - lo, z = r * r;
  const c = r - z * (1.66666666666666019037e-1 + z * (-2.77777777770155933842e-3 + z * (6.61375632143793436117e-5 + z * (-1.65339022054652515390e-6 + z * 4.13813679705723846039e-8)))); return scale(1 - (lo - r * c / (2 - c) - hi), n);
}
function log(x: number) {
  let n = 0; while (x > 1.4142135623730951) { x /= 2; n++; } while (x < .7071067811865476) { x *= 2; n--; }
  const f = x - 1, s = f / (2 + f), z = s * s, r = z * (6.66666666666673513e-1 + z * (3.999999999940941908e-1 + z * (2.857142874366239149e-1 + z * (2.222219843214978396e-1 + z * (1.818357216161805012e-1 + z * (1.531383769920937332e-1 + z * 1.479819860511658591e-1)))))), h = f * f / 2;
  return n * LN2 - (h - (s * (h + r) + n * LN2_REST) - f);
}
/** Only for x from 0 up. */
export const pow = (x: number, y: number) => (x > 0 ? exp(y * log(x)) : 0);
export const hypot = (x: number, y: number) => sqrt(x * x + y * y);
