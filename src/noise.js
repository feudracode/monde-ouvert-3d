// Bruit de Perlin 2D avec graine + fBm. Valeurs approx. dans [-0.7, 0.7].
export function makeNoise(seed = 1337) {
  let s = seed >>> 0;
  const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
  const perm = [...Array(256).keys()];
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [perm[i], perm[j]] = [perm[j], perm[i]];
  }
  const p = new Uint8Array(512).map((_, i) => perm[i & 255]);
  const g = [[1, 1], [-1, 1], [1, -1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]];
  const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
  const lerp = (a, b, t) => a + (b - a) * t;

  const noise = (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = x - xi, yf = y - yi, X = xi & 255, Y = yi & 255;
    const d = (a, b, dx, dy) => { const v = g[p[p[X + a] + Y + b] & 7]; return v[0] * dx + v[1] * dy; };
    const u = fade(xf), v = fade(yf);
    return lerp(lerp(d(0, 0, xf, yf), d(1, 0, xf - 1, yf), u),
                lerp(d(0, 1, xf, yf - 1), d(1, 1, xf - 1, yf - 1), u), v);
  };

  const fbm = (x, y, octaves = 4) => {
    let a = 1, f = 1, sum = 0, norm = 0;
    for (let i = 0; i < octaves; i++) { sum += noise(x * f, y * f) * a; norm += a; a *= 0.5; f *= 2; }
    return sum / norm;
  };
  return { noise, fbm };
}
