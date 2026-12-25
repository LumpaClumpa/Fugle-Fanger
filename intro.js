// The greeting shown each time the app opens. A tap skips it.
const intro = document.getElementById("intro");
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
let timer;

function close() {
  clearTimeout(timer);
  intro.classList.add("leaving");
  setTimeout(() => { intro.hidden = true; }, still ? 0 : 400);
}
function play() {
  intro.classList.remove("leaving");
  intro.hidden = false;
  timer = setTimeout(close, still ? 3000 : 6800);
}
intro.addEventListener("click", close);
document.getElementById("replay").addEventListener("click", play);
play();
