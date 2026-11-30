/** FNV-1a 32-bit string hash (unsigned). Shared by the gradient art and item colors. */
export function hash(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** The two hues and angle GradientArt derives from a seed. */
export function gradientHues(seed) {
  const h = hash(seed);
  const h1 = h % 360;
  const h2 = (h1 + 50 + ((h >> 9) % 140)) % 360;
  const angle = (h >> 3) % 360;
  return { h1, h2, angle };
}
