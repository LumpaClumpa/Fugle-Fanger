// Points, levels and badges. Everything is worked out from the collection,
// so nothing extra has to be saved, and old catches count too.

// n is how many times the species is reported in Denmark on iNaturalist.
const RARITIES = [
  { min: 1000, id: "common", name: "Almindelig", points: 10 },
  { min: 300, id: "uncommon", name: "Usædvanlig", points: 25 },
  { min: 50, id: "rare", name: "Sjælden", points: 50 },
  { min: 0, id: "epic", name: "Meget sjælden", points: 100 },
];
const AGAIN = 2; // points for seeing a species you already have

const LEVELS = [
  [0, "Fuglespire"], [50, "Fuglekigger"], [150, "Fugleven"], [350, "Fuglekender"], [700, "Fugleekspert"], [1200, "Fuglemester"],
];

const WATER = new Set(["Anas", "Mareca", "Spatula", "Aythya", "Bucephala", "Mergus", "Mergellus", "Somateria", "Tadorna",
  "Cygnus", "Anser", "Branta", "Clangula", "Melanitta", "Aix", "Netta"]);
const RAPTORS = new Set(["Buteo", "Haliaeetus", "Accipiter", "Astur", "Falco", "Milvus", "Circus", "Pandion", "Aquila", "Pernis"]);
const OWLS = new Set(["Strix", "Asio", "Tyto", "Athene", "Bubo", "Aegolius"]);
const TITS = new Set(["Parus", "Cyanistes", "Periparus", "Poecile", "Lophophanes"]);
const genus = (sci) => sci.split(" ")[0];
const kindsIn = (st, set) => [...st.kinds].filter((s) => set.has(genus(s))).length;

const BADGES = [
  { id: "first", name: "Første fugl", how: "Fang din første fugl", test: (st) => st.kinds.size >= 1 },
  { id: "five", name: "Godt i gang", how: "Fang 5 arter", test: (st) => st.kinds.size >= 5 },
  { id: "ten", name: "Samler", how: "Fang 10 arter", test: (st) => st.kinds.size >= 10 },
  { id: "twentyfive", name: "Storsamler", how: "Fang 25 arter", test: (st) => st.kinds.size >= 25 },
  { id: "day", name: "Rigtig fugletur", how: "Fang 3 arter på én dag", test: (st) => st.bestDay >= 3 },
  { id: "pond", name: "Ved søen", how: "Fang 3 slags ænder, gæs eller svaner", test: (st) => kindsIn(st, WATER) >= 3 },
  { id: "tits", name: "Mejsebold", how: "Fang 3 slags mejser", test: (st) => kindsIn(st, TITS) >= 3 },
  { id: "raptor", name: "Skarpe kløer", how: "Fang en rovfugl", test: (st) => kindsIn(st, RAPTORS) >= 1 },
  { id: "owl", name: "Natteravn", how: "Fang en ugle", test: (st) => kindsIn(st, OWLS) >= 1 },
  { id: "early", name: "Morgenfugl", how: "Fang en fugl før klokken 8", test: (st) => st.early },
  { id: "rare", name: "Sjældent syn", how: "Fang en sjælden fugl", test: (st) => st.rare },
  { id: "loyal", name: "Gode venner", how: "Fang den samme art 5 gange", test: (st) => st.mostOfOne >= 5 },
];

export const rarity = (species) => RARITIES.find((r) => (species?.n ?? 1000) >= r.min);

export function progress(catches, bySci) {
  const counts = new Map();
  const days = new Map();
  const st = { kinds: new Set(), bestDay: 0, mostOfOne: 0, early: false, rare: false };
  let points = 0;
  for (const c of catches) {
    const r = rarity(bySci.get(c.sci));
    points += st.kinds.has(c.sci) ? AGAIN : r.points;
    st.kinds.add(c.sci);
    counts.set(c.sci, (counts.get(c.sci) ?? 0) + 1);
    st.mostOfOne = Math.max(st.mostOfOne, counts.get(c.sci));
    const when = new Date(c.date);
    const day = days.get(when.toDateString()) ?? new Set();
    days.set(when.toDateString(), day.add(c.sci));
    st.bestDay = Math.max(st.bestDay, day.size);
    st.early ||= when.getHours() >= 4 && when.getHours() < 8;
    st.rare ||= r.points >= 50;
  }
  const at = LEVELS.findLastIndex(([min]) => points >= min);
  const [from, level] = LEVELS[at];
  const next = LEVELS[at + 1];
  return {
    points,
    level,
    next: next && { name: next[1], missing: next[0] - points, part: (points - from) / (next[0] - from) },
    badges: BADGES.map((b) => ({ id: b.id, name: b.name, how: b.how, earned: b.test(st) })),
  };
}
