/* Headless full render -> silent MP4 preview using the real engine code.
 * Streams raw RGBA frames into a static ffmpeg. (Audio is added in-browser
 * via the Record & Export button; this MP4 is a visuals-only preview.) */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { spawn } = require('child_process');
const { createCanvas } = require('@napi-rs/canvas');
const ffmpeg = require('@ffmpeg-installer/ffmpeg').path;

const ROOT = path.join(__dirname, '..');
const W = 1080, H = 1920, FPS = 30;
const canvas = createCanvas(W, H);
const ctx = canvas.getContext('2d');

const sandbox = { window: {}, Math, console };
sandbox.global = sandbox;
vm.createContext(sandbox);
for (const f of ['effects.js', 'captions.js', 'scenes.js'])
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'js', f), 'utf8'), sandbox);
const { FX, SHORT, SCENES, drawCaption } = sandbox.window;

function grain() {
  ctx.save(); ctx.globalAlpha = 0.04; ctx.fillStyle = '#fff';
  for (let i = 0; i < 120; i++) ctx.fillRect(Math.random()*W, Math.random()*H, 2, 2);
  ctx.restore();
}
function drawFrame(t) {
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  const sc = SHORT.sceneAt(t); const lt = t - sc.t0;
  ctx.save(); (SCENES[sc.type] || SCENES.hook)(ctx, sc, t, lt); ctx.restore();
  const beat = SHORT.captionAt(sc, t); if (beat) drawCaption(ctx, beat, t);
  FX.vignette(ctx, W, H, 0.5); grain();
  const p = FX.clamp(t / SHORT.duration);
  ctx.fillStyle = 'rgba(255,255,255,0.15)'; ctx.fillRect(0, H-10, W, 10);
  ctx.fillStyle = '#ff0033'; ctx.fillRect(0, H-10, W*p, 10);
}

const out = path.join(ROOT, 'preview', 'yt-studio-addict-short_preview.mp4');
fs.mkdirSync(path.dirname(out), { recursive: true });

const args = [
  '-y', '-f', 'rawvideo', '-pix_fmt', 'rgba',
  '-s', `${W}x${H}`, '-r', String(FPS), '-i', 'pipe:0',
  '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-preset', 'veryfast',
  '-crf', '20', '-movflags', '+faststart', out
];
const proc = spawn(ffmpeg, args, { stdio: ['pipe', 'inherit', 'inherit'] });

const total = Math.ceil(SHORT.duration * FPS);
let i = 0;
function pump() {
  while (i < total) {
    drawFrame(i / FPS);
    const buf = Buffer.from(ctx.getImageData(0, 0, W, H).data.buffer);
    i++;
    if (!proc.stdin.write(buf)) { proc.stdin.once('drain', pump); return; }
    if (i % 60 === 0) process.stdout.write(`\r  rendered ${i}/${total} frames`);
  }
  process.stdout.write(`\r  rendered ${total}/${total} frames\n`);
  proc.stdin.end();
}
pump();
proc.on('close', code => {
  if (code === 0) {
    const mb = (fs.statSync(out).size / 1048576).toFixed(2);
    console.log(`\nDONE -> ${path.relative(ROOT, out)} (${mb} MB, ${SHORT.duration}s @ ${FPS}fps)`);
  } else {
    console.log(`\nffmpeg exited with code ${code}`);
    process.exit(code);
  }
});
