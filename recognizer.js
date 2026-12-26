// Runs the bird model, and a small one that spots people, off the main thread, so the page never freezes.
import * as ort from "./vendor/ort.wasm.min.mjs";

ort.env.wasm.numThreads = 1; // Threads need special server headers that GitHub Pages does not send.
ort.env.wasm.wasmPaths = new URL("./vendor/", import.meta.url).href;

const SIZE = 384;
const MEAN = [0.5191, 0.5306, 0.4877];
const STD = [0.2316, 0.2304, 0.2588];
let session;
let people;

async function download(url, onProgress = () => {}) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Model download failed: ${res.status}`);
  const total = Number(res.headers.get("content-length"));
  if (!res.body || !total) return new Uint8Array(await res.arrayBuffer());
  const chunks = [];
  let got = 0;
  for (const reader = res.body.getReader(); ;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    got += value.length;
    onProgress(Math.min(1, got / total));
  }
  const out = new Uint8Array(got);
  let at = 0;
  for (const c of chunks) { out.set(c, at); at += c.length; }
  return out;
}

function load() {
  session ??= download("./model/fugle.onnx", (value) => postMessage({ type: "progress", value }))
    .then((bytes) => ort.InferenceSession.create(bytes, { executionProviders: ["wasm"] }))
    .catch((err) => { session = undefined; throw err; });
  return session;
}

// The bird model answers with a bird whatever it is shown, so YOLOX looks for a person first.
const VIEW = 416;
const PERSON = 5; // where the scores for a person and a bird are in each row of the answer
const BIRD = 19;
// A person counts when they fill a fifth of the picture and stand out more than any bird. In a test this
// caught 96 % of 300 photos of people, and stopped 1 % of 383 photos of birds.
const PERSON_SURE = 0.5;
const PERSON_PART = 0.2;

async function seesPerson(px) {
  people ??= download("./model/menneske.onnx")
    .then((bytes) => ort.InferenceSession.create(bytes, { executionProviders: ["wasm"] }))
    .catch((err) => { people = undefined; throw err; });
  const s = await people;
  const n = VIEW * VIEW;
  const input = new Float32Array(3 * n);
  for (let i = 0; i < n; i++)
    for (let c = 0; c < 3; c++) input[c * n + i] = px[i * 4 + 2 - c]; // blue, green, red
  const out = (await s.run({ images: new ort.Tensor("float32", input, [1, 3, VIEW, VIEW]) })).output;
  const width = out.dims[2];
  let person = 0, bird = 0, at = 0;
  for (const stride of [8, 16, 32]) {
    for (let k = (VIEW / stride) ** 2; k > 0; k--, at += width) {
      const [w, h] = [2, 3].map((j) => Math.min(1, (Math.exp(out.data[at + j]) * stride) / VIEW));
      bird = Math.max(bird, out.data[at + 4] * out.data[at + BIRD]);
      if (w * h > PERSON_PART) person = Math.max(person, out.data[at + 4] * out.data[at + PERSON]);
    }
  }
  return person > PERSON_SURE && person > bird;
}

// Without an answer the bird is shown as usual.
const checkPerson = (px) => seesPerson(px).catch((err) => { console.error(err); return false; });

onmessage = async ({ data }) => {
  try {
    const s = await load();
    if (data.type === "warmup") {
      postMessage({ type: "ready" });
      await checkPerson(new Uint8ClampedArray(VIEW * VIEW * 4)); // fetches it, so it is there without a signal
      return;
    }
    const px = data.pixels;
    const n = SIZE * SIZE;
    const input = new Float32Array(3 * n);
    for (let i = 0; i < n; i++)
      for (let c = 0; c < 3; c++) input[c * n + i] = (px[i * 4 + c] / 255 - MEAN[c]) / STD[c];
    const { y } = await s.run({ x: new ort.Tensor("float32", input, [1, 3, SIZE, SIZE]) });
    postMessage({ type: "scores", id: data.id, logits: y.data, person: await checkPerson(data.view) });
  } catch (err) {
    postMessage({ type: "error", id: data.id, message: String(err) });
  }
};
