import { Cropper } from "./cropper.js";
import { rank, SURE, UNSURE } from "./ranking.js";
import * as store from "./store.js";

const $ = (id) => document.getElementById(id);
const species = await (await fetch("species.json")).json();
const bySci = new Map(species.map((s) => [s.sci, s]));
const COMMON = species.slice(0, 30);
const nameOf = (sci) => bySci.get(sci)?.da ?? sci;
const showDate = (iso) => new Date(iso).toLocaleDateString("da-DK", { day: "numeric", month: "long", year: "numeric" });

const cropper = new Cropper($("frame"), $("zoom"));
let current; // { image: ArrayBuffer, url } for the photo being identified
let urls = [];

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

function show(id) {
  for (const v of document.querySelectorAll(".view")) v.hidden = v.id !== id;
  scrollTo(0, 0);
  $(id).querySelector("h1[tabindex]")?.focus({ preventScroll: true });
}

function imageUrl(bytes) {
  const url = URL.createObjectURL(new Blob([bytes], { type: "image/jpeg" }));
  urls.push(url);
  return url;
}

await showAlbum();

// --- The model -----------------------------------------------------------

// Wait briefly for the service worker, so that it can store the model for use without a signal.
await navigator.serviceWorker?.register("sw.js").catch(console.error);
if (navigator.serviceWorker && !navigator.serviceWorker.controller)
  await Promise.race([
    new Promise((r) => navigator.serviceWorker.addEventListener("controllerchange", r, { once: true })),
    new Promise((r) => setTimeout(r, 4000)),
  ]);
const worker = new Worker("recognizer.js", { type: "module" });
let waiting; // { id, resolve, reject }
let modelReady = false;
let runId = 0;

worker.onmessage = ({ data }) => {
  if (data.type === "progress") {
    $("load").hidden = data.value === 1;
    $("load").value = data.value;
  } else if (data.type === "ready") {
    modelReady = true;
  } else if (waiting && data.id === waiting.id) {
    if (data.type === "scores") { modelReady = true; waiting.resolve(data.logits); }
    else waiting.reject(new Error(data.message));
    waiting = undefined;
  }
};
worker.onerror = (e) => { waiting?.reject(new Error(e.message)); waiting = undefined; };
worker.postMessage({ type: "warmup" });

function recognise(canvas) {
  const { data } = canvas.getContext("2d").getImageData(0, 0, 384, 384);
  return new Promise((resolve, reject) => {
    waiting = { id: ++runId, resolve, reject };
    worker.postMessage({ type: "identify", id: runId, pixels: data }, [data.buffer]);
  });
}

// --- Album ---------------------------------------------------------------

async function showAlbum(newest) {
  const catches = (await store.all()).sort((a, b) => b.date.localeCompare(a.date));
  for (const u of urls) URL.revokeObjectURL(u);
  urls = [];
  const groups = groupBySci(catches);
  const kinds = groups.size;
  $("count").textContent = kinds === 0
    ? "Din samling er tom. Tag et billede af den første fugl, du ser."
    : `Du har fanget ${kinds} ${kinds === 1 ? "fugleart" : "fuglearter"}.`;
  $("caught").replaceChildren(...[...groups].map(([sci, list]) => {
    const b = el("button", { className: "stamp" + (sci === newest ? " new" : "") },
      el("img", { src: imageUrl(list[0].image), alt: "" }),
      el("b", { textContent: nameOf(sci) }),
      el("span", { textContent: list.length > 1 ? `Set ${list.length} gange` : showDate(list[0].date) }));
    b.onclick = () => showBird(sci);
    return b;
  }));
  const missing = COMMON.filter((s) => !groups.has(s.sci));
  $("wanted-wrap").hidden = missing.length === 0;
  $("wanted").replaceChildren(...missing.map((s) => el("div", { className: "slot", textContent: s.da })));
  show("album");
}

function groupBySci(catches) {
  const m = new Map();
  for (const c of catches) m.set(c.sci, [...(m.get(c.sci) ?? []), c]);
  return m;
}

async function showBird(sci) {
  const list = (await store.all()).filter((c) => c.sci === sci).sort((a, b) => b.date.localeCompare(a.date));
  if (!list.length) return showAlbum();
  $("bird-name").textContent = nameOf(sci);
  $("bird-sci").textContent = sci;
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
      el("div", {}, el("span", { textContent: showDate(c.date) }), del));
  }));
  show("bird");
}

// --- Photo to bird -------------------------------------------------------

async function openPhoto(input) {
  const file = input.files[0];
  input.value = "";
  if (!file) return;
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
    : "Første gang hentes fuglekenderen (ca. 50 MB). Det kan tage lidt tid.";
  show("working");
  try {
    showResult(rank(await recognise(cropper.cut(384)), species));
  } catch (err) {
    console.error(err);
    $("result-title").textContent = "Det gik ikke";
    $("result-text").textContent = "Fuglekenderen kunne ikke starte. Tjek, at der er internet, og prøv igen. Du kan også selv vælge fuglen.";
    $("choices").replaceChildren();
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

function showResult(ranked) {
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
    await store.add({ id: crypto.randomUUID(), sci: s.sci, date: new Date().toISOString(), image: current.image });
    showAlbum(s.sci);
  } catch (err) {
    console.error(err);
    button.disabled = false;
    $("result-title").textContent = "Fuglen blev ikke gemt";
    $("result-text").textContent = "Der er måske ikke plads på telefonen. Prøv igen.";
    show("result");
  }
}

function search() {
  const q = $("query").value.trim().toLocaleLowerCase("da");
  const hits = species.filter((s) => s.da.toLocaleLowerCase("da").includes(q) || s.sci.toLowerCase().includes(q));
  $("matches").replaceChildren(...(hits.length
    ? hits.slice(0, 12).map((s) => choice(s, false))
    : [el("p", { textContent: "Ingen fugl med det navn. Prøv en del af navnet." })]));
}

// --- Buttons -------------------------------------------------------------

$("camera").onchange = $("library").onchange = (e) => openPhoto(e.target);
$("identify").onclick = identify;
$("recrop").onclick = () => show("crop");
$("other").onclick = () => { $("query").value = ""; search(); show("search"); };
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
