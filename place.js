// Where a photo was taken: { lat, lng }, or undefined when nobody knows.

export const here = () => new Promise((resolve) => {
  if (!navigator.geolocation) return resolve();
  navigator.geolocation.getCurrentPosition(
    ({ coords }) => resolve({ lat: coords.latitude, lng: coords.longitude }),
    () => resolve(),
    { enableHighAccuracy: true, timeout: 20000, maximumAge: 60000 });
});

export const valid = (p) => Number.isFinite(p?.lat) && Number.isFinite(p?.lng) && Math.abs(p.lat) <= 90 && Math.abs(p.lng) <= 180;

// Reads the GPS position that phones store inside a JPEG (EXIF).
export async function fromPhoto(file) {
  try {
    const v = new DataView(await file.slice(0, 262144).arrayBuffer());
    if (v.getUint16(0) !== 0xffd8) return;
    let at = 2;
    while (v.getUint16(at) !== 0xffe1 || v.getUint32(at + 4) !== 0x45786966) {
      if (v.getUint8(at) !== 0xff || v.getUint16(at) === 0xffda) return;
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
    const gpsAt = find(u32(4), 0x8825);
    if (gpsAt === undefined) return;
    const gps = u32(gpsAt);
    const read = (refTag, tag, negative) => {
      const part = (i) => u32(u32(find(gps, tag)) + i * 8) / u32(u32(find(gps, tag)) + i * 8 + 4);
      const deg = part(0) + part(1) / 60 + part(2) / 3600;
      return String.fromCharCode(v.getUint8(base + find(gps, refTag))) === negative ? -deg : deg;
    };
    const p = { lat: read(1, 2, "S"), lng: read(3, 4, "W") };
    return valid(p) && (p.lat || p.lng) ? p : undefined;
  } catch {
    // A photo without readable data simply has no position.
  }
}
