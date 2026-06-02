/* Sample average luminance of the top region (headline) and lower third
 * (captions) for each scene, to verify text will be legible. */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { createCanvas } = require('@napi-rs/canvas');

const ROOT = path.join(__dirname, '..');
const W = 1080, H = 1920;
const canvas = createCanvas(W, H);
const ctx = canvas.getContext('2d');
const sandbox = { window: {}, Math, console };
sandbox.global = sandbox;
vm.createContext(sandbox);
for (const f of ['effects.js', 'captions.js', 'scenes.js'])
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', f), 'utf8'), sandbox);
const { FX, SHORT, SCENES, drawCaption } = sandbox.window;

function drawFrame(t) {
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  const sc = SHORT.sceneAt(t); const lt = t - sc.t0;
  ctx.save(); (SCENES[sc.type] || SCENES.hook)(ctx, sc, t, lt); ctx.restore();
  const beat = SHORT.captionAt(sc, t); if (beat) drawCaption(ctx, beat, t);
  FX.vignette(ctx, W, H, 0.5);
}
function avgLum(x, y, w, h) {
  const d = ctx.getImageData(x, y, w, h).data;
  let s = 0;
  for (let i = 0; i < d.length; i += 4) s += 0.299*d[i] + 0.587*d[i+1] + 0.114*d[i+2];
  return s / (d.length / 4);
}

console.log('scene        headlineBandLum  captionBandLum');
for (const sc of SHORT.scenes) {
  drawFrame((sc.t0 + sc.t1) / 2);
  const head = avgLum(0, 230, W, 320).toFixed(0);
  const cap = avgLum(0, Math.floor(H*0.70), W, Math.floor(H*0.16)).toFixed(0);
  console.log(sc.id.padEnd(12), String(head).padStart(10), String(cap).padStart(14));
}
