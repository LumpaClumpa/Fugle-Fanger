// Turns raw model scores into Danish birds. Species rarely or never seen in
// Denmark count for less. The exponent and limits come from a test on 395
// photos of common Danish birds: at 80 % and above, the first guess was right 98 % of the time.
export const SURE = 0.8;
export const UNSURE = 0.3;

export function rank(logits, species) {
  const max = logits.reduce((a, b) => Math.max(a, b), -Infinity);
  const scored = species
    .filter((s) => s.c.length)
    .map((s) => ({
      species: s,
      score: s.c.reduce((sum, i) => sum + Math.exp(logits[i] - max), 0) * (s.n + 10) ** 0.3,
    }));
  const total = scored.reduce((sum, x) => sum + x.score, 0);
  for (const x of scored) x.score /= total;
  return scored.sort((a, b) => b.score - a.score);
}
