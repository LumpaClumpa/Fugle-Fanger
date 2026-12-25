// The map of catches. Leaflet is only loaded when the map is first opened.
const DENMARK = [[54.5, 8], [57.8, 12.8]];
let loading, map, pins, drawPins;

function load() {
  loading ??= new Promise((resolve, reject) => {
    const css = Object.assign(document.createElement("link"), { rel: "stylesheet", href: "vendor/leaflet/leaflet.css" });
    const js = Object.assign(document.createElement("script"), { src: "vendor/leaflet/leaflet.js", onload: resolve, onerror: reject });
    document.head.append(css, js);
  }).catch((err) => { loading = undefined; throw err; });
  return loading;
}

async function ready(box) {
  await load();
  if (!map) {
    map = L.map(box, { zoomControl: false }).fitBounds(DENMARK);
    L.control.zoom({ zoomInTitle: "Zoom ind", zoomOutTitle: "Zoom ud" }).addTo(map);
    map.attributionControl.setPrefix(false);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19, attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(map);
    pins = L.layerGroup().addTo(map);
    map.on("zoomend", () => drawPins?.());
  }
  map.invalidateSize();
}

// catches: [{ lat, lng, src, name, open }], newest first.
export async function showCatches(box, catches) {
  await ready(box);
  map.closePopup();
  drawPins = () => {
    pins.clearLayers();
    // Catches closer than a thumb's width share one pin.
    const groups = [];
    for (const c of catches) {
      const at = map.project([c.lat, c.lng]);
      const near = groups.find((g) => g.at.distanceTo(at) < 48);
      if (near) near.list.push(c); else groups.push({ at, list: [c] });
    }
    for (const [i, { list }] of groups.entries()) {
      const face = document.createElement("div");
      face.style.setProperty("--i", Math.min(i, 10));
      face.append(Object.assign(new Image(), { src: list[0].src, alt: "" }));
      if (list.length > 1) face.append(Object.assign(document.createElement("b"), { textContent: list.length }));
      const names = document.createElement("div");
      for (const [name, c] of new Map(list.map((c) => [c.name, c]))) {
        const b = Object.assign(document.createElement("button"), { className: "quiet", textContent: name });
        b.onclick = c.open;
        names.append(b);
      }
      L.marker([list[0].lat, list[0].lng], {
        icon: L.divIcon({ html: face, className: "pin", iconSize: [52, 52] }), title: list[0].name, alt: list[0].name,
      }).bindPopup(names, { minWidth: 180, maxHeight: 260 }).addTo(pins);
    }
  };
  if (catches.length) map.fitBounds(L.latLngBounds(catches.map((c) => [c.lat, c.lng])).pad(0.3), { maxZoom: 15, animate: false });
  else map.fitBounds(DENMARK, { animate: false });
  drawPins();
}

// Clears the pins, so the user can move the map under a fixed cross.
export async function startPicking(box, from) {
  await ready(box);
  map.closePopup();
  drawPins = undefined;
  pins.clearLayers();
  if (from) map.setView([from.lat, from.lng], 15, { animate: false });
  else map.fitBounds(DENMARK, { animate: false });
}

export function picked() {
  const { lat, lng } = map.getCenter().wrap();
  return { lat, lng };
}
