// Lets the user drag and pinch a photo inside a square frame.
export class Cropper {
  #canvas; #slider; #photo; #scale = 1; #x = 0; #y = 0; #points = new Map();

  constructor(canvas, slider) {
    this.#canvas = canvas;
    this.#slider = slider;
    canvas.addEventListener("pointerdown", (e) => {
      canvas.setPointerCapture(e.pointerId);
      this.#points.set(e.pointerId, [e.clientX, e.clientY]);
    });
    canvas.addEventListener("pointermove", (e) => this.#move(e));
    for (const type of ["pointerup", "pointercancel"])
      canvas.addEventListener(type, (e) => this.#points.delete(e.pointerId));
    slider.addEventListener("input", () => this.#zoomTo(this.#max ** Number(slider.value)));
    addEventListener("resize", () => this.#photo && this.#draw());
  }

  // x and y are the centre of the frame in photo pixels.
  open(photo) {
    this.#photo = photo;
    this.#scale = 1;
    this.#x = photo.width / 2;
    this.#y = photo.height / 2;
    this.#points.clear();
    this.#slider.value = 0;
    this.#draw();
  }

  get #base() { return Math.min(this.#photo.width, this.#photo.height); }
  get #side() { return this.#base / this.#scale; }
  get #max() { return Math.max(1.01, Math.min(10, this.#base / 120)); }

  #middle() {
    const p = [...this.#points.values()];
    const x = p.reduce((s, q) => s + q[0], 0) / p.length;
    const y = p.reduce((s, q) => s + q[1], 0) / p.length;
    return { x, y, spread: p.length > 1 ? Math.hypot(p[0][0] - p[1][0], p[0][1] - p[1][1]) : 0 };
  }

  #move(e) {
    if (!this.#points.has(e.pointerId)) return;
    const before = this.#middle();
    this.#points.set(e.pointerId, [e.clientX, e.clientY]);
    const after = this.#middle();
    const box = this.#canvas.getBoundingClientRect();
    // Keep the spot under the fingers where it was, also while zooming.
    const spotX = this.#x + ((before.x - box.left) / box.width - 0.5) * this.#side;
    const spotY = this.#y + ((before.y - box.top) / box.height - 0.5) * this.#side;
    if (before.spread && after.spread)
      this.#scale = Math.min(this.#max, Math.max(1, this.#scale * after.spread / before.spread));
    this.#x = spotX - ((after.x - box.left) / box.width - 0.5) * this.#side;
    this.#y = spotY - ((after.y - box.top) / box.height - 0.5) * this.#side;
    this.#slider.value = Math.log(this.#scale) / Math.log(this.#max);
    this.#draw();
  }

  #zoomTo(scale) { this.#scale = scale; this.#draw(); }

  #draw() {
    const half = this.#side / 2;
    this.#x = Math.min(this.#photo.width - half, Math.max(half, this.#x));
    this.#y = Math.min(this.#photo.height - half, Math.max(half, this.#y));
    const size = Math.round((this.#canvas.clientWidth || 384) * Math.min(3, devicePixelRatio));
    this.#canvas.width = this.#canvas.height = size;
    this.#paint(this.#canvas, size);
  }

  #paint(canvas, size) {
    const g = canvas.getContext("2d", { willReadFrequently: size === 384 });
    g.imageSmoothingQuality = "high";
    const s = this.#side;
    g.drawImage(this.#photo, this.#x - s / 2, this.#y - s / 2, s, s, 0, 0, size, size);
  }

  // The framed part as a new square canvas. Halves step by step to stay sharp.
  cut(size) {
    let step = size;
    while (step * 2 <= this.#side) step *= 2;
    let out = Object.assign(document.createElement("canvas"), { width: step, height: step });
    this.#paint(out, step);
    while (step > size) {
      step /= 2;
      const half = Object.assign(document.createElement("canvas"), { width: step, height: step });
      const g = half.getContext("2d");
      g.imageSmoothingQuality = "high";
      g.drawImage(out, 0, 0, step, step);
      out = half;
    }
    return out;
  }
}
