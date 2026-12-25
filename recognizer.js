// Runs the bird model off the main thread, so the page never freezes.
import * as ort from "./vendor/ort.wasm.min.mjs";

ort.env.wasm.numThreads = 1; // Threads need special server headers that GitHub Pages does not send.
ort.env.wasm.wasmPaths = new URL("./vendor/", import.meta.url).href;

const SIZE = 384;
const MEAN = [0.5191, 0.5306, 0.4877];
const STD = [0.2316, 0.2304, 0.2588];
let session;

async function download(url) {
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
    postMessage({ type: "progress", value: Math.min(1, got / total) });
  }
  const out = new Uint8Array(got);
  let at = 0;
  for (const c of chunks) { out.set(c, at); at += c.length; }
  return out;
}

function load() {
  session ??= download("./model/fugle.onnx")
    .then((bytes) => ort.InferenceSession.create(bytes, { executionProviders: ["wasm"] }))
    .catch((err) => { session = undefined; throw err; });
  return session;
}

onmessage = async ({ data }) => {
  try {
    const s = await load();
    if (data.type === "warmup") return postMessage({ type: "ready" });
    const px = data.pixels;
    const n = SIZE * SIZE;
    const input = new Float32Array(3 * n);
    for (let i = 0; i < n; i++)
      for (let c = 0; c < 3; c++) input[c * n + i] = (px[i * 4 + c] / 255 - MEAN[c]) / STD[c];
    const { y } = await s.run({ x: new ort.Tensor("float32", input, [1, 3, SIZE, SIZE]) });
    postMessage({ type: "scores", id: data.id, logits: y.data });
  } catch (err) {
    postMessage({ type: "error", id: data.id, message: String(err) });
  }
};
