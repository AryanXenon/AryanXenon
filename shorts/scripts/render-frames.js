/* Headless smoke-render: draws representative frames of every scene using the
 * real effects.js + captions.js + scenes.js code, to catch runtime errors and
 * produce preview PNGs. Mirrors Engine.drawFrame(). */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { createCanvas, GlobalFonts } = require('@napi-rs/canvas');

const ROOT = path.join(__dirname, '..');
const W = 1080, H = 1920;
const canvas = createCanvas(W, H);
const ctx = canvas.getContext('2d');

// Build a shared sandbox so effects/captions/scenes see each other's globals.
const sandbox = { window: {}, Math, console, document: undefined };
sandbox.global = sandbox;
vm.createContext(sandbox);
for (const f of ['effects.js', 'captions.js', 'scenes.js']) {
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', f), 'utf8'), sandbox);
}
const { FX, SHORT, SCENES, drawCaption } = sandbox.window;

// Mirror Engine.drawFrame (visual parts only; no audio/raf).
function grain() {
  ctx.save(); ctx.globalAlpha = 0.04; ctx.fillStyle = '#fff';
  for (let i = 0; i < 120; i++) ctx.fillRect(Math.random()*W, Math.random()*H, 2, 2);
  ctx.restore();
}
function drawFrame(t) {
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  const scene = SHORT.sceneAt(t); const lt = t - scene.t0;
  ctx.save(); (SCENES[scene.type] || SCENES.hook)(ctx, scene, t, lt); ctx.restore();
  const beat = SHORT.captionAt(scene, t); if (beat) drawCaption(ctx, beat, t);
  FX.vignette(ctx, W, H, 0.5); grain();
  const p = FX.clamp(t / SHORT.duration);
  ctx.fillStyle = 'rgba(255,255,255,0.15)'; ctx.fillRect(0, H-10, W, 10);
  ctx.fillStyle = '#ff0033'; ctx.fillRect(0, H-10, W*p, 10);
}

const outDir = path.join(ROOT, 'preview');
fs.mkdirSync(outDir, { recursive: true });

let failures = 0;
// one frame near the middle of each scene + a couple of kinetic moments
const samples = [];
for (const sc of SHORT.scenes) samples.push({ id: sc.id, t: (sc.t0 + sc.t1) / 2 });
samples.push({ id: 'rule-upload', t: 27.9 });
samples.push({ id: 'rule-forget', t: 29.0 });
samples.push({ id: 'rule-improve', t: 30.3 });

for (const s of samples) {
  try {
    drawFrame(s.t);
    const png = canvas.toBuffer('image/png');
    fs.writeFileSync(path.join(outDir, `${String(s.t).padStart(5,'0')}_${s.id}.png`), png);
    console.log(`  \u2713 rendered ${s.id} @ ${s.t.toFixed(2)}s (${(png.length/1024).toFixed(0)} KB)`);
  } catch (e) {
    failures++;
    console.log(`  \u2717 ERROR rendering ${s.id} @ ${s.t}s: ${e.message}\n    ${e.stack.split('\n')[1]}`);
  }
}

// Also stress-test every frame at 30fps for runtime exceptions (no file output).
let frameErr = 0, firstErr = null;
for (let t = 0; t < SHORT.duration; t += 1/30) {
  try { drawFrame(t); } catch (e) { frameErr++; if (!firstErr) firstErr = `${t.toFixed(2)}s: ${e.message}`; }
}
console.log(`\nFull 30fps pass: ${Math.ceil(SHORT.duration*30)} frames, ${frameErr} errors` +
            (firstErr ? ` (first: ${firstErr})` : ''));
console.log(failures || frameErr ? '\nRENDER SMOKE TEST FAILED' : '\nRENDER SMOKE TEST PASSED');
process.exit(failures || frameErr ? 1 : 0);
