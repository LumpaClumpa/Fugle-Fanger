import { Cropper } from "./cropper.js";
import { progress, rarity } from "./game.js";
import * as birdMap from "./map.js";
import { rank, SURE, UNSURE } from "./ranking.js";
import { locate, placeOfPhoto } from "./place.js";
import { Scene, hoppingRobin } from "./scene.js";
import * as store from "./store.js";

const $ = (id) => document.getElementById(id);
const species = await (await fetch("species.json")).json();
const bySci = new Map(species.map((s) => [s.sci, s]));
const COMMON = species.slice(0, 30);
const nameOf = (sci) => bySci.get(sci)?.da ?? sci;
const showDate = (iso) => new Date(iso).toLocaleDateString("da-DK", { day: "numeric", month: "long", year: "numeric" });

const cropper = new Cropper($("frame"), $("zoom"));
const scene = new Scene($("scene"), $("say"));
$("working-robin").innerHTML = hoppingRobin;
let shownPoints = 0;
let current; // { image: ArrayBuffer, url } for the photo being identified
let place; // promise of { place } or { problem } for that photo
let urls = [];

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

const TABS = { album: () => showAlbum(), all: () => showAll(), map: () => showMap() };
let tab = "album"; // the tab a bird was opened from
let scrolled = 0;

function show(id) {
  if (TABS[id]) tab = id;
  for (const v of document.querySelectorAll(".view")) v.hidden = v.id !== id;
  $("nav").hidden = !TABS[id];
  for (const t of document.querySelectorAll("[data-tab]")) t.toggleAttribute("aria-current", t.dataset.tab === id);
  document.body.dataset.view = id;
  scrollTo(0, 0);
  $(id).querySelector("h1[tabindex]")?.focus({ preventScroll: true });
}

function dropImages() {
  for (const u of urls) URL.revokeObjectURL(u);
  urls = [];
}

function imageUrl(bytes) {
  const url = URL.createObjectURL(new Blob([bytes], { type: "image/jpeg" }));
  urls.push(url);
  return url;
}

await showAlbum();

// --- The model -----------------------------------------------------------

let waiting; // { id, resolve, reject }
let modelReady = false;
let runId = 0;
const starting = startWorker(); // not awaited, so the buttons work at once

async function startWorker() {
  // Wait briefly for the service worker, so that it can store the model for use without a signal.
  await navigator.serviceWorker?.register("sw.js").catch(console.error);
  if (navigator.serviceWorker && !navigator.serviceWorker.controller)
    await Promise.race([
      new Promise((r) => navigator.serviceWorker.addEventListener("controllerchange", r, { once: true })),
      new Promise((r) => setTimeout(r, 4000)),
    ]);
  const worker = new Worker("recognizer.js", { type: "module" });
  worker.onmessage = ({ data }) => {
    if (data.type === "progress") {
      $("load").hidden = data.value === 1;
      $("load").value = data.value;
    } else if (data.type === "ready") {
      modelReady = true;
    } else if (waiting && data.id === waiting.id) {
      if (data.type === "scores") { modelReady = true; waiting.resolve(data); }
      else waiting.reject(new Error(data.message));
      waiting = undefined;
    }
  };
  worker.onerror = (e) => { waiting?.reject(new Error(e.message)); waiting = undefined; };
  worker.postMessage({ type: "warmup" });
  return worker;
}

// Gives { logits, person }: the scores for each bird, and whether the photo shows a person.
async function recognise() {
  const [pixels, view] = [384, 416].map((size) => cropper.cut(size).getContext("2d").getImageData(0, 0, size, size).data);
  const worker = await starting;
  return new Promise((resolve, reject) => {
    waiting = { id: ++runId, resolve, reject };
    worker.postMessage({ type: "identify", id: runId, pixels, view }, [pixels.buffer, view.buffer]);
  });
}

// --- Album ---------------------------------------------------------------

async function showAlbum() {
  const catches = (await store.all()).sort((a, b) => b.date.localeCompare(a.date));
  showProgress(progress([...catches].reverse(), bySci), catches.length > 0);
  dropImages();
  const groups = groupBySci(catches);
  const kinds = groups.size;
  $("count").textContent = kinds === 0
    ? "Din samling er tom. Tag et billede af den første fugl, du ser."
    : `Du har fanget ${kinds} af ${species.length} fuglearter.`;
  $("caught").replaceChildren(...[...groups].map(([sci, list], i) => {
    const b = el("button", { className: "stamp" },
      ...stampContent(sci, imageUrl(list[0].image), list.length > 1 ? `Set ${list.length} gange` : showDate(list[0].date)));
    b.style.setProperty("--i", Math.min(i, 8));
    b.onclick = () => openBird(sci);
    return b;
  }));
  const missing = COMMON.filter((s) => !groups.has(s.sci));
  scene.refresh();
  scene.lines = robinLines(kinds, missing);
  show("album");
}

function stampContent(sci, src, note) {
  const r = rarity(bySci.get(sci));
  return [
    el("img", { src, alt: "" }),
    el("b", { textContent: nameOf(sci) }),
    el("span", { textContent: note }),
    el("span", { className: `rarity ${r.id}`, textContent: r.name }),
  ];
}

function countUp(node, from, to, write) {
  if (from === to || matchMedia("(prefers-reduced-motion: reduce)").matches) {
    node.textContent = write(to);
    return;
  }
  const run = (node.run = Symbol()); // a newer count on the same text stops this one
  const start = performance.now();
  const step = (now) => {
    if (node.run !== run) return;
    const k = Math.min(1, Math.max(0, (now - start) / 900));
    node.textContent = write(Math.round(from + (to - from) * (1 - (1 - k) ** 3)));
    if (k < 1) requestAnimationFrame(step);
  };
  step(start);
}

// What the robin says. It suggests birds that are still missing.
function robinLines(kinds, missing) {
  const pick = [...missing].sort(() => Math.random() - 0.5).slice(0, 4).map((s) => s.da.toLocaleLowerCase("da"));
  const lines = [
    kinds === 0 ? "Hej! Skal vi finde den første fugl?" : "Hej igen! Skal vi ud og kigge?",
    ...pick.map((name, i) => [`Mon vi kan finde en ${name}?`, `Hold øje med en ${name}.`][i % 2]),
    "Gå stille, så flyver de ikke.",
    "Zoom tæt ind, så kan jeg bedre se fuglen.",
  ];
  if ($("scene").dataset.time === "night") lines.splice(1, 0, "Det er mørkt nu. Måske er uglerne vågne.");
  if ($("scene").dataset.season === "winter") lines.push("Brr! Et foderbræt lokker mange fugle til.");
  return lines;
}

function badgeItem(b) {
  return el("li", { className: b.earned ? "earned" : "" },
    el("b", { textContent: b.name }), el("span", { textContent: b.earned ? "Klaret" : b.how }));
}

function showProgress(p, started) {
  $("level").hidden = !started;
  $("level-name").textContent = p.level;
  countUp($("points"), shownPoints, p.points, (n) => `${n} point`);
  shownPoints = p.points;
  const part = p.next ? p.next.part : 1;
  $("level-bar").setAttribute("aria-valuenow", Math.round(part * 100));
  // A moment's delay, so the bar is seen growing once the screen is up.
  setTimeout(() => $("level-bar").firstElementChild.style.setProperty("--part", part), 250);
  $("level-next").textContent = p.next ? `${p.next.missing} point til ${p.next.name}` : "Du er nået helt til tops.";
  $("badges").replaceChildren(...[...p.badges].sort((a, b) => b.earned - a.earned).map(badgeItem));
}

function groupBySci(catches) {
  const m = new Map();
  for (const c of catches) m.set(c.sci, [...(m.get(c.sci) ?? []), c]);
  return m;
}

async function openBird(sci) {
  scrolled = scrollY;
  await showBird(sci);
}

async function showBird(sci) {
  const list = (await store.all()).filter((c) => c.sci === sci).sort((a, b) => b.date.localeCompare(a.date));
  if (!list.length) return TABS[tab]();
  $("bird-name").textContent = nameOf(sci);
  $("bird-sci").textContent = sci;
  const r = rarity(bySci.get(sci));
  $("bird-rarity").replaceChildren(el("span", { className: `rarity ${r.id}`, textContent: r.name }));
  $("sightings").replaceChildren(...list.map((c) => {
    const del = el("button", { className: "quiet", textContent: "Slet" });
    // The first tap asks, the second deletes.
    del.onclick = async () => {
      if (!del.dataset.sure) {
        del.dataset.sure = "1";
        del.textContent = "Tryk igen for at slette";
        return;
      }
      await store.remove(c.id);
      showBird(sci);
    };
    return el("div", { className: "sighting" },
      el("img", { className: "photo", src: imageUrl(c.image), alt: `${nameOf(sci)}, ${showDate(c.date)}` }),
      el("div", {}, el("span", { textContent: showDate(c.date) }), del),
      el("button", { className: "quiet", textContent: c.lat === undefined ? "Sæt på kortet" : "Flyt på kortet", onclick: () => pickPlace(c) }));
  }));
  show("bird");
}

// --- All birds -----------------------------------------------------------

const byName = (a, b) => a.da.localeCompare(b.da, "da");
const SORTS = {
  name: () => byName,
  recent: (latest) => (a, b) => (latest.get(b.sci)?.date ?? "").localeCompare(latest.get(a.sci)?.date ?? "") || byName(a, b),
  rare: () => (a, b) => a.n - b.n || byName(a, b),
  common: () => (a, b) => b.n - a.n || byName(a, b),
};
let latest = new Map(); // species to its newest catch

async function showAll() {
  latest = new Map(byDate(await store.all()).map((c) => [c.sci, c]));
  listAll();
  show("all");
}

function listAll() {
  dropImages();
  const q = $("all-query").value.trim().toLocaleLowerCase("da");
  const which = $("all-show").value;
  const list = species
    .filter((s) => which === "all" || latest.has(s.sci) === (which === "caught"))
    .filter((s) => s.da.toLocaleLowerCase("da").includes(q) || s.sci.toLowerCase().includes(q))
    .sort(SORTS[$("all-sort").value](latest));
  $("all-count").textContent = `${species.filter((s) => latest.has(s.sci)).length} af ${species.length} fanget`;
  $("all-list").replaceChildren(...(list.length ? list.map(tile) : [el("p", { textContent: "Ingen fugle passer her." })]));
}

function tile(s) {
  const c = latest.get(s.sci);
  const r = rarity(s);
  const node = el(c ? "button" : "div", { className: `tile${c ? " got" : ""}` },
    el("img", { src: c ? imageUrl(c.image) : "icons/ukendt.svg", alt: c ? "" : "Mangler", loading: "lazy" }),
    el("b", { textContent: s.da }),
    el("span", { className: `rarity ${r.id}`, textContent: r.name }));
  if (c) node.onclick = () => openBird(s.sci);
  return node;
}

// --- Finding the phone ---------------------------------------------------

const PLACE_HELP = {
  denied: "Telefonen siger nej. Åbn Indstillinger, Anonymitet & sikkerhed, Lokalitetstjenester og Safari-websteder. Vælg \"Ved brug af appen\", luk Fugle Fanger helt, og åbn den igen.",
  missing: "Telefonen svarede ikke. Prøv igen, gerne udenfor.",
};

async function findMe() {
  const found = await locate();
  if (found.place) localStorage.setItem("place", "on");
  $("place-card").hidden = Boolean(found.place);
  if (found.problem) $("place-text").textContent = PLACE_HELP[found.problem];
  return found;
}

$("place-on").onclick = async () => {
  $("place-on").disabled = true;
  $("place-on").textContent = "Finder dig";
  await findMe();
  $("place-on").disabled = false;
  $("place-on").textContent = "Prøv igen";
};
// Once it has worked, find the phone as soon as the app opens, so the place is ready for the first photo.
if (localStorage.getItem("place") === "on") findMe();
else $("place-card").hidden = false;

// --- Map -----------------------------------------------------------------

async function showMap(sci = "") {
  const catches = (await store.all()).sort((a, b) => b.date.localeCompare(a.date));
  const placed = catches.filter((c) => c.lat !== undefined);
  const kinds = [...new Set(placed.map((c) => c.sci))].sort((a, b) => nameOf(a).localeCompare(nameOf(b), "da"));
  if (!kinds.includes(sci)) sci = "";
  $("map-title").textContent = "Dine fund";
  $("map-filter").hidden = kinds.length < 2;
  $("map-filter").replaceChildren(el("option", { value: "", textContent: "Alle fugle" }),
    ...kinds.map((k) => el("option", { value: k, textContent: nameOf(k) })));
  $("map-filter").value = sci;
  const without = catches.length - placed.length;
  $("map-note").textContent = !catches.length ? "Her kommer de fugle, du fanger."
    : without ? `${without} ${without === 1 ? "billede" : "billeder"} har ikke noget sted endnu. Tryk på fuglen i samlingen for at sætte den på kortet.` : "";
  $("cross").hidden = $("map-pick").hidden = true;
  dropImages();
  show("map");
  await withMap(() => birdMap.showCatches($("map-canvas"), placed.filter((c) => !sci || c.sci === sci)
    .map((c) => ({ lat: c.lat, lng: c.lng, src: imageUrl(c.image), name: nameOf(c.sci), open: () => openBird(c.sci) }))));
}

async function pickPlace(c) {
  $("map-title").textContent = `Hvor så du ${nameOf(c.sci)}?`;
  $("map-note").textContent = "Flyt kortet, så krydset står på stedet.";
  $("map-filter").hidden = true;
  $("cross").hidden = $("map-pick").hidden = false;
  show("map");
  $("nav").hidden = true;
  $("pick-cancel").onclick = () => showBird(c.sci);
  $("pick-save").onclick = async () => {
    await store.add({ ...c, ...birdMap.picked() });
    showMap(c.sci);
  };
  await withMap(() => birdMap.startPicking($("map-canvas"), c.lat === undefined ? undefined : c));
}

async function withMap(work) {
  try {
    await work();
  } catch (err) {
    console.error(err);
    $("map-note").textContent = "Kortet kunne ikke åbnes. Tjek, at der er internet, og prøv igen.";
    $("pick-save").disabled = true;
    return;
  }
  $("pick-save").disabled = false;
}

// --- Photo to bird -------------------------------------------------------

async function openPhoto(input) {
  const file = input.files[0];
  input.value = "";
  if (!file) return;
  // A new photo is taken here. An older one may carry its own position.
  place = input.id === "camera" ? findMe() : placeOfPhoto(file);
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const k = Math.min(1, 3000 / Math.max(img.naturalWidth, img.naturalHeight));
    const photo = el("canvas", { width: Math.round(img.naturalWidth * k), height: Math.round(img.naturalHeight * k) });
    photo.getContext("2d").drawImage(img, 0, 0, photo.width, photo.height);
    show("crop");
    cropper.open(photo);
  } catch {
    await showAlbum();
    $("count").textContent = "Billedet kunne ikke åbnes. Prøv et andet billede.";
    scrollTo(0, 0);
  } finally {
    URL.revokeObjectURL(url);
  }
}

async function identify() {
  const blob = await new Promise((r) => cropper.cut(900).toBlob(r, "image/jpeg", 0.88));
  const image = await blob.arrayBuffer();
  current = { image, url: imageUrl(image) };
  $("working-photo").src = $("result-photo").src = current.url;
  $("working-text").textContent = modelReady
    ? "Det tager et øjeblik."
    : "Første gang hentes fuglekenderen (ca. 55 MB). Det kan tage lidt tid.";
  show("working");
  try {
    const { logits, person } = await recognise();
    const ranked = rank(logits, species);
    if (person) showPerson(ranked); else showResult(ranked);
  } catch (err) {
    console.error(err);
    $("result-title").textContent = "Det gik ikke";
    $("result-text").textContent = "Fuglekenderen kunne ikke starte. Tjek, at der er internet, og prøv igen. Du kan også selv vælge fuglen.";
    $("choices").replaceChildren();
    offer(false);
    show("result");
  }
}

function choice(s, primary) {
  const b = primary
    ? el("button", { className: "primary", textContent: "Læg i samlingen" })
    : el("button", { className: "choice", textContent: s.da }, el("small", { textContent: s.sci }));
  b.onclick = () => keep(s, b);
  return b;
}

// On a photo of a person, no bird can be picked before the user says there is one.
function offer(person) {
  $("is-bird").hidden = !person;
  $("other").hidden = person;
}

function showPerson(ranked) {
  $("result-title").textContent = "Det er ikke en fugl";
  $("result-text").textContent = "Det ligner et menneske, og dem samler vi ikke på.";
  $("choices").replaceChildren();
  offer(true);
  $("is-bird").onclick = () => showResult(ranked);
  show("result");
}

function showResult(ranked) {
  offer(false);
  const [best] = ranked;
  if (best.score >= SURE) {
    $("result-title").textContent = best.species.da;
    $("result-text").textContent = `Det ligner helt klart denne fugl (${best.species.sci}).`;
    $("choices").replaceChildren(choice(best.species, true));
  } else {
    const lost = best.score < UNSURE;
    $("result-title").textContent = lost ? "Den er svær at se" : "Hvilken af dem er det?";
    $("result-text").textContent = lost
      ? "Zoom tættere ind, eller tag et nyt billede. Mine bedste gæt er:"
      : "Jeg er ikke helt sikker. Vælg den, der ligner mest.";
    $("choices").replaceChildren(...ranked.slice(0, 3).map((r) => choice(r.species, false)));
  }
  show("result");
}

async function keep(s, button) {
  button.disabled = true;
  try {
    const before = byDate(await store.all());
    const item = { id: crypto.randomUUID(), sci: s.sci, date: new Date().toISOString(), image: current.image };
    await store.add(item);
    current.id = item.id;
    celebrate(s, before, [...before, item]);
    addPlace(item, place);
  } catch (err) {
    console.error(err);
    button.disabled = false;
    $("result-title").textContent = "Fuglen blev ikke gemt";
    $("result-text").textContent = "Der er måske ikke plads på telefonen. Prøv igen.";
    show("result");
  }
}

// The position can arrive after the bird is saved, so it is added when it comes.
async function addPlace(item, position) {
  $("catch-pick").hidden = $("catch-map").hidden = true;
  birdMap.clearDrop();
  $("catch-place").textContent = "Finder stedet.";
  const { place: p, problem } = await position;
  const saved = (await store.all()).find((c) => c.id === item.id);
  if (p && saved && saved.lat === undefined) await store.add({ ...saved, ...p });
  if (current.id !== item.id) return; // a newer bird is on the screen
  $("catch-place").textContent = p ? "Stedet er sat på kortet."
    : problem === "old" ? "Billedet fortæller ikke, hvor det er taget."
      : "Telefonen ville ikke fortælle, hvor du er.";
  $("catch-pick").hidden = Boolean(p);
  $("catch-pick").onclick = () => pickPlace(item);
  const watching = () => current.id === item.id && !$("catch").hidden;
  // Without a connection there is no little map, but the place is saved all the same.
  if (p && watching()) birdMap.dropPin($("catch-map"), { ...p, src: current.url }, watching).catch(console.error);
}

const byDate = (catches) => catches.sort((a, b) => a.date.localeCompare(b.date));

function celebrate(s, catchesBefore, catchesAfter) {
  const before = progress(catchesBefore, bySci);
  const after = progress(catchesAfter, bySci);
  const isNew = !catchesBefore.some((c) => c.sci === s.sci);
  const won = after.badges.filter((b, i) => b.earned && !before.badges[i].earned);
  $("catch-title").textContent = isNew ? "Fanget!" : "Set igen!";
  $("catch-stamp").replaceChildren(...stampContent(s.sci, current.url, isNew ? "Ny i samlingen" : "Et billede mere til samlingen"));
  const levelUp = after.level === before.level ? "" : `. Du er nu ${after.level}!`;
  countUp($("catch-points"), 0, after.points - before.points, (n) => `+${n} point${levelUp}`);
  $("catch-badges").replaceChildren(...won.map((b) => el("li", { className: "earned" },
    el("b", { textContent: b.name }), el("span", { textContent: "Nyt mærke:" }))));
  $("feathers").replaceChildren(...Array.from({ length: isNew ? 14 : 5 }, (_, i) => {
    const f = el("i");
    f.style.cssText = `--x:${Math.round(Math.random() * 100)}%;--d:${(i % 7) * 0.12}s;--t:${Math.round(Math.random() * 360)}deg`;
    return f;
  }));
  show("catch");
}

function search() {
  const q = $("query").value.trim().toLocaleLowerCase("da");
  const hits = species.filter((s) => s.da.toLocaleLowerCase("da").includes(q) || s.sci.toLowerCase().includes(q));
  $("matches").replaceChildren(...(hits.length
    ? hits.slice(0, 12).map((s) => choice(s, false))
    : [el("p", { textContent: "Ingen fugl med det navn. Prøv en del af navnet." })]));
}

// The top flowers lean out of the way while the user reads further down.
addEventListener("scroll", () => $("flowers").classList.toggle("aside", scrollY > 60), { passive: true });

// --- Buttons -------------------------------------------------------------

$("camera").onchange = $("library").onchange = (e) => openPhoto(e.target);
$("identify").onclick = identify;
$("recrop").onclick = () => show("crop");
$("other").onclick = () => { $("query").value = ""; search(); show("search"); };
for (const t of document.querySelectorAll("[data-tab]")) t.onclick = TABS[t.dataset.tab];
$("all-query").oninput = $("all-show").onchange = $("all-sort").onchange = listAll;
$("bird-back").onclick = async () => {
  await TABS[tab]();
  scrollTo(0, scrolled);
};
$("map-filter").onchange = (e) => showMap(e.target.value);
$("catch-done").onclick = () => showAlbum();
$("query").oninput = search;
$("search-back").onclick = () => show("result");
for (const b of document.querySelectorAll("[data-home]")) b.onclick = () => showAlbum();

$("export").onclick = async () => {
  try {
    const file = await store.exportFile();
    if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file] });
    else {
      const url = URL.createObjectURL(file);
      el("a", { href: url, download: file.name }).click();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    }
    $("backup-status").textContent = "Kopien er lavet.";
  } catch (err) {
    if (err.name !== "AbortError") $("backup-status").textContent = "Kopien kunne ikke laves. Prøv igen.";
  }
};
$("import").onchange = async (e) => {
  const file = e.target.files[0];
  e.target.value = "";
  if (!file) return;
  try {
    const n = await store.importFile(file);
    await showAlbum();
    $("backup-status").textContent = `${n} ${n === 1 ? "billede" : "billeder"} er hentet ind.`;
  } catch {
    $("backup-status").textContent = "Filen kunne ikke læses. Vælg en kopi fra Fugle Fanger.";
  }
};
