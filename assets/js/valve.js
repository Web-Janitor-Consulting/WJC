// The shutoff valve, in the basement of the home page. The words and the drawing are the HTML;
// everything else is the site's one stylesheet, so turning the wheel turns that off.
const link = document.querySelector('link[href*="/css/main.css"]');
if (link && !link.sheet) await new Promise((done) => link.addEventListener("load", done)); // Safari doesn't wait for it
const paint = link?.sheet;
const valve = document.querySelector("#valve button");
const note = document.getElementById("note");
const calm = matchMedia("(prefers-reduced-motion: reduce)");
let turning = false;

// For the moment the paint drains. Not in the stylesheet, because it has to outlive the paint.
document.head.insertAdjacentHTML("beforeend", `<style>
  .pouring::view-transition-group(root) { background: #000; }  /* the ink line along the top of the paint */
  .pouring::view-transition-old(root), .pouring::view-transition-new(root) { animation: none; mix-blend-mode: normal; }
</style>`);

valve.hidden = !paint; // no script or no paint, no valve

valve.addEventListener("click", async () => {
  if (turning) return;
  const off = !paint.disabled;
  if (calm.matches || !document.startViewTransition) return turn(off);

  turning = true;
  if (off) {
    valve.classList.add("turning");
    await new Promise((done) => setTimeout(done, 600));
  }
  document.documentElement.classList.add("pouring");
  const change = document.startViewTransition(() => turn(off));
  await change.ready.then(() => pour(off), () => {});
  await change.finished;
  document.documentElement.classList.remove("pouring");
  valve.classList.remove("turning");
  turning = false;
});

function turn(off) {
  const before = valve.getBoundingClientRect().top;
  paint.disabled = off;
  valve.textContent = off ? "Turn the paint back on" : "Shut off the paint";
  note.textContent = off
    ? "Caution: raw HTML. That’s this page with the paint shut off. Nothing broke. Scroll up, it’s all still there."
    : "";
  // keep the valve where it was while the page changes height around it
  scrollBy({ top: valve.getBoundingClientRect().top - before, behavior: "instant" });
}

// Drain the painted page downward to show the bare one, or fill it back up.
function pour(off) {
  const steps = Array.from({ length: 31 }, (_, i) => i / 30);
  const painted = steps.map((t) => `polygon(${[...surface(t, 0), "100% 101%", "0% 101%"]})`);
  const bare = steps.map((t) => `polygon(${["0% -2%", ...surface(t, 1), "100% -2%"]})`);
  const run = (layer, clipPath) => document.documentElement.animate({ clipPath }, {
    pseudoElement: `::view-transition-${layer}(root)`,
    duration: 1500, easing: "cubic-bezier(.4, 0, .6, 1)", fill: "both", direction: off ? "normal" : "reverse",
  });
  run(off ? "old" : "new", painted);
  run(off ? "new" : "old", bare);
}

// The top of the paint at time t, left to right. It sloshes on the way down.
function surface(t, lift) {
  return Array.from({ length: 65 }, (_, i) => {
    const x = i / 64;
    const w = x * Math.min(innerWidth / 1400, 1.5); // same size waves on a phone, just fewer
    const slosh = 3 * Math.sin(9 * w + 11 * t) + 2 * Math.sin(17 * w - 8 * t) + Math.sin(31 * w + 14 * t);
    return `${100 * x}% ${(108 * t - 4 + slosh * Math.sin(Math.PI * t) - lift).toFixed(2)}%`;
  });
}
