// The collection, kept in IndexedDB on the phone.
// A catch is { id, sci, date, image, lat?, lng? } where image is the bytes of a JPEG.
import { valid } from "./place.js";

const open = new Promise((resolve, reject) => {
  const req = indexedDB.open("fugle-fanger", 1);
  req.onupgradeneeded = () => req.result.createObjectStore("catches", { keyPath: "id" });
  req.onsuccess = () => resolve(req.result);
  req.onerror = () => reject(req.error);
});

async function run(mode, work) {
  const tx = (await open).transaction("catches", mode);
  const req = work(tx.objectStore("catches"));
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve(req?.result);
    tx.onerror = tx.onabort = () => reject(tx.error);
  });
}

export const all = () => run("readonly", (s) => s.getAll());
export const remove = (id) => run("readwrite", (s) => s.delete(id));
export async function add(item) {
  await run("readwrite", (s) => s.put(item));
  navigator.storage?.persist?.().catch(() => {}); // Ask the phone not to clear it.
}

const toBase64 = (bytes) => new Promise((resolve, reject) => {
  const r = new FileReader();
  r.onload = () => resolve(r.result);
  r.onerror = () => reject(r.error);
  r.readAsDataURL(new Blob([bytes], { type: "image/jpeg" }));
});

export async function exportFile() {
  const catches = [];
  for (const c of await all()) catches.push({ ...c, image: await toBase64(c.image) });
  const day = new Date().toISOString().slice(0, 10);
  return new File([JSON.stringify({ app: "fugle-fanger", version: 1, catches })],
    `fugle-fanger-${day}.json`, { type: "application/json" });
}

export async function importFile(file) {
  const data = JSON.parse(await file.text());
  if (data.app !== "fugle-fanger" || !Array.isArray(data.catches)) throw new Error("Not a backup");
  const items = data.catches.map((c) => {
    const [head, body] = String(c.image).split(",");
    if (typeof c.id !== "string" || typeof c.sci !== "string" || Number.isNaN(Date.parse(c.date)) || head !== "data:image/jpeg;base64")
      throw new Error("Damaged backup");
    const place = valid(c) ? { lat: c.lat, lng: c.lng } : {};
    return { ...place, id: c.id, sci: c.sci, date: c.date, image: Uint8Array.from(atob(body), (x) => x.charCodeAt(0)).buffer };
  });
  await run("readwrite", (s) => { for (const i of items) s.put(i); });
  return items.length;
}
