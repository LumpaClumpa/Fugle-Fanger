// The living picture at the top of the collection: a robin on a branch,
// under a sky that follows the clock and the season in Denmark.
const calm = matchMedia("(prefers-reduced-motion: reduce)");

const ROBIN = `
  <g class="robin"><path d="M94 166 V196 M112 166 V196" stroke="#4a3a2c" stroke-width="4" stroke-linecap="round"/><g class="robin-body">
    <path class="tail" d="M62 128 L8 158 L18 168 L76 146 Z" fill="#5b4c3a"/>
    <path d="M52 132 C54 82 88 34 132 34 C162 34 180 56 178 84 C176 134 148 172 104 172 C76 172 56 158 52 132 Z" fill="#f4efe4"/>
    <path d="M52 132 C54 82 88 34 132 34 C142 34 151 36 158 41 C138 48 128 62 124 82 C119 112 92 138 52 132 Z" fill="#76624a"/>
    <path d="M158 41 C172 49 179 65 178 84 C176 106 168 124 154 136 C132 130 120 112 124 86 C127 62 138 47 158 41 Z" fill="#d9602a"/>
    <path class="wing" d="M58 124 C74 92 100 84 118 92 C116 120 92 144 46 148 Z" fill="#5b4c3a"/>
    <path class="beak-low" d="M177 80 L195 82 L177 88 Z" fill="#3b3128"/>
    <path class="beak-top" d="M177 72 L199 81 L177 83 Z" fill="#3b3128"/>
    <g class="eye"><circle cx="153" cy="67" r="6.5" fill="#1b1612"/><circle cx="155.2" cy="64.8" r="2" fill="#fff"/></g>
  </g></g>`;

export function timeOfDay(now) {
  const start = new Date(now.getFullYear(), 0, 0);
  const winter = Math.cos((2 * Math.PI * ((now - start) / 864e5 + 10)) / 365); // 1 at midwinter, -1 at midsummer
  const hour = now.getHours() + now.getMinutes() / 60;
  const rise = 6.6 + 2 * winter;
  const set = 18.9 - 3.2 * winter;
  if (Math.abs(hour - rise) < 0.75) return "dawn";
  if (Math.abs(hour - set) < 0.75) return "dusk";
  return hour > rise && hour < set ? "day" : "night";
}

export const season = (now) => ["winter", "spring", "summer", "autumn"][Math.floor(((now.getMonth() + 1) % 12) / 3)];

function sing() {
  const Audio = window.AudioContext ?? window.webkitAudioContext;
  if (!Audio) return;
  sing.ctx ??= new Audio();
  const ctx = sing.ctx;
  ctx.resume();
  let t = ctx.currentTime + 0.03;
  for (let i = 0; i < 7; i++) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const long = 0.05 + Math.random() * 0.09;
    const pitch = 3000 + Math.random() * 2200;
    osc.frequency.setValueAtTime(pitch, t);
    osc.frequency.exponentialRampToValueAtTime(pitch * (0.7 + Math.random() * 0.7), t + long);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.09, t + long * 0.3);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + long);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + long + 0.02);
    t += long + 0.02 + Math.random() * 0.05;
  }
}

function restart(node, name) {
  node.classList.remove(name);
  void node.getBoundingClientRect(); // lets the same animation play again
  node.classList.add(name);
}

export class Scene {
  #box; #say; #lines = []; #at = 0;

  constructor(box, say) {
    this.#box = box;
    this.#say = say;
    const flakes = Array.from({ length: 16 }, (_, i) =>
      `<i style="--x:${(i * 6.3 + Math.random() * 5).toFixed(1)}%;--d:-${(Math.random() * 9).toFixed(1)}s;--s:${(7 + Math.random() * 5).toFixed(1)}s;--k:${(0.6 + Math.random() * 0.7).toFixed(2)}"></i>`).join("");
    box.innerHTML = `
      <svg viewBox="0 0 390 230" preserveAspectRatio="xMidYMax slice" aria-hidden="true">
        <g class="stars" fill="#fff"><circle cx="40" cy="96" r="1.6"/><circle cx="96" cy="22" r="1.4"/><circle cx="168" cy="34" r="1.8"/><circle cx="214" cy="84" r="1.3"/><circle cx="262" cy="20" r="1.7"/><circle cx="366" cy="104" r="1.5"/><circle cx="18" cy="30" r="1.3"/></g>
        <circle class="orb" cx="336" cy="44" r="20"/>
        <g class="cloud c1"><ellipse cx="60" cy="84" rx="40" ry="11"/><ellipse cx="74" cy="75" rx="21" ry="13"/></g>
        <g class="cloud c2"><ellipse cx="60" cy="40" rx="30" ry="8"/><ellipse cx="50" cy="33" rx="15" ry="10"/></g>
        <g class="flock" fill="none" stroke-width="2.2" stroke-linecap="round"><path d="M0 60 q6 -7 12 0 q6 -7 12 0"/><path d="M28 48 q5 -6 10 0 q5 -6 10 0"/><path d="M34 70 q5 -6 10 0 q5 -6 10 0"/></g>
        <path class="hill far" d="M0 196 C70 164 150 176 220 190 S340 176 390 164 V230 H0 Z"/>
        <path class="hill" d="M0 214 C90 192 190 214 270 208 S360 200 390 204 V230 H0 Z"/>
        <path d="M404 178 C330 194 270 188 196 200" fill="none" stroke="#6b5a47" stroke-width="8" stroke-linecap="round"/>
        <path class="frost" d="M400 174 C330 190 270 184 200 196" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round"/>
        <g transform="translate(222 66) scale(.62)">${ROBIN}</g>
      </svg>
      <div class="flakes" aria-hidden="true">${flakes}</div>`;
    box.addEventListener("click", () => this.poke());
    this.refresh();
    setInterval(() => {
      if (!calm.matches && !document.hidden && box.offsetParent) restart(box, "hop");
    }, 7000);
    document.addEventListener("visibilitychange", () => this.refresh());
  }

  refresh() {
    const now = new Date();
    this.#box.dataset.time = timeOfDay(now);
    this.#box.dataset.season = season(now);
  }

  // What the robin can say, one line per tap.
  set lines(lines) {
    this.#lines = lines;
    this.#at = 0;
    this.#say.textContent = lines[0];
  }

  poke() {
    this.#at = (this.#at + 1) % this.#lines.length;
    this.#say.textContent = this.#lines[this.#at];
    restart(this.#say, "pop");
    restart(this.#box, "sing");
    sing();
  }
}

export const hoppingRobin = `<svg viewBox="0 0 210 200" aria-hidden="true">${ROBIN}</svg>`;
