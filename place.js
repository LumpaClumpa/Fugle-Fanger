// Where a photo was taken: { lat, lng }, or undefined when nobody knows.

const FRESH = 2 * 60e3;
const USABLE = 15 * 60e3;
let last; // { lat, lng, at }: the latest position the phone gave us

function ask(options, limit) {
  return new Promise((resolve, reject) => {
    // Some iPhones never answer from a Home Screen app, so there is a limit of our own.
    const timer = setTimeout(() => reject(new Error("no answer")), limit);
    navigator.geolocation.getCurrentPosition(({ coords }) => {
      clearTimeout(timer);
      last = { lat: coords.latitude, lng: coords.longitude, at: Date.now() };
      resolve();
    }, (err) => { clearTimeout(timer); reject(err); }, options);
  });
}

// Finds the phone. Returns { place } or { problem: "denied" | "missing" }.
export async function locate() {
  const age = () => (last ? Date.now() - last.at : Infinity);
  const found = () => ({ place: { lat: last.lat, lng: last.lng } });
  if (age() < FRESH) return found();
  if (!navigator.geolocation) return { problem: "missing" };
  try {
    // The long limit leaves time to answer the question from the phone.
    await ask({ enableHighAccuracy: true, timeout: 12000, maximumAge: FRESH }, 40000);
    return found();
  } catch (err) {
    if (err.code === 1) return { problem: "denied" };
  }
  try {
    // Indoors GPS can fail, but Wi-Fi and masts often give a good enough place.
    await ask({ enableHighAccuracy: false, timeout: 10000, maximumAge: USABLE }, 12000);
    return found();
  } catch (err) {
    if (age() < USABLE) return found();
    return { problem: err.code === 1 ? "denied" : "missing" };
  }
}

export const valid = (p) => Number.isFinite(p?.lat) && Number.isFinite(p?.lng) && Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180;

// An older photo may carry its own position. A photo taken just now was taken here.
export async function placeOfPhoto(file) {
  const { place, taken } = await readExif(file);
  if (place) return { place };
  return taken && Math.abs(Date.now() - taken) < USABLE ? locate() : { problem: "old" };
}

// Reads the GPS position and the time that phones store inside a JPEG.
async function readExif(file) {
  const out = {};
  try {
    const v = new DataView(await file.slice(0, 262144).arrayBuffer());
    if (v.getUint16(0) !== 0xffd8) return out;
    let at = 2;
    while (v.getUint16(at) !== 0xffe1 || v.getUint32(at + 4) !== 0x45786966) {
      if (v.getUint8(at) !== 0xff || v.getUint16(at) === 0xffda) return out;
      at += 2 + v.getUint16(at + 2);
    }
    const base = at + 10;
    const le = v.getUint16(base) === 0x4949;
    const u16 = (o) => v.getUint16(base + o, le);
    const u32 = (o) => v.getUint32(base + o, le);
    // Returns the position of a tag's value field.
    const find = (dir, tag) => {
      for (let i = 0, n = u16(dir); i < n; i++) if (u16(dir + 2 + i * 12) === tag) return dir + 10 + i * 12;
    };
    const exifAt = find(u32(4), 0x8769);
    const timeAt = exifAt === undefined ? undefined : find(u32(exifAt), 0x9003);
    if (timeAt !== undefined) {
      const text = Array.from({ length: 19 }, (_, i) => String.fromCharCode(v.getUint8(base + u32(timeAt) + i))).join("");
      const [y, mo, d, h, mi, sec] = text.split(/[: ]/).map(Number);
      out.taken = new Date(y, mo - 1, d, h, mi, sec).getTime();
    }
    const gpsAt = find(u32(4), 0x8825);
    if (gpsAt === undefined) return out;
    const gps = u32(gpsAt);
    const read = (refTag, tag, negative) => {
      const part = (i) => u32(u32(find(gps, tag)) + i * 8) / u32(u32(find(gps, tag)) + i * 8 + 4);
      const deg = part(0) + part(1) / 60 + part(2) / 3600;
      return String.fromCharCode(v.getUint8(base + find(gps, refTag))) === negative ? -deg : deg;
    };
    const p = { lat: read(1, 2, "S"), lng: read(3, 4, "W") };
    if (valid(p) && (p.lat || p.lng)) out.place = p;
  } catch {
    // A photo without readable data simply has no position.
  }
  return out;
}
