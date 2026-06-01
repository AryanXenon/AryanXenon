/* ============================================================================
 * effects.js  —  Easing, transforms, and reusable visual effect helpers.
 * Pure functions operating on a 2D canvas context. No state.
 * ==========================================================================*/

const FX = {
  // ---- Easing ------------------------------------------------------------
  clamp(v, a = 0, b = 1) { return v < a ? a : v > b ? b : v; },
  lerp(a, b, t) { return a + (b - a) * t; },

  easeOutCubic(t)  { return 1 - Math.pow(1 - t, 3); },
  easeInCubic(t)   { return t * t * t; },
  easeInOutCubic(t){ return t < 0.5 ? 4*t*t*t : 1 - Math.pow(-2*t+2,3)/2; },
  easeOutBack(t)   { const c1=1.70158, c3=c1+1; return 1 + c3*Math.pow(t-1,3) + c1*Math.pow(t-1,2); },
  easeOutElastic(t){
    const c4 = (2*Math.PI)/3;
    return t===0 ? 0 : t===1 ? 1 : Math.pow(2,-10*t)*Math.sin((t*10-0.75)*c4)+1;
  },
  easeOutExpo(t)   { return t===1 ? 1 : 1 - Math.pow(2, -10*t); },

  // progress 0..1 across [t0,t1]
  prog(t, t0, t1) { return this.clamp((t - t0) / Math.max(0.0001, (t1 - t0))); },

  // ---- Camera / transforms ----------------------------------------------
  // Apply a zoom around the canvas center. scale>1 zooms in.
  zoom(ctx, W, H, scale, cx = W/2, cy = H/2) {
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);
    ctx.translate(-cx, -cy);
  },

  // Camera shake: returns {x,y} offset. amp in px, decays over life 0..1.
  shake(amp, life = 1) {
    const a = amp * (1 - this.easeOutCubic(this.clamp(life)));
    return { x: (Math.random() * 2 - 1) * a, y: (Math.random() * 2 - 1) * a };
  },

  // ---- Backgrounds -------------------------------------------------------
  bgGradient(ctx, W, H, c0, c1, angle = 90) {
    const rad = angle * Math.PI / 180;
    const x = Math.cos(rad), y = Math.sin(rad);
    const g = ctx.createLinearGradient(W/2 - x*W/2, H/2 - y*H/2, W/2 + x*W/2, H/2 + y*H/2);
    g.addColorStop(0, c0); g.addColorStop(1, c1);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  },

  bgRadial(ctx, W, H, inner, outer, cx = W/2, cy = H*0.42) {
    const g = ctx.createRadialGradient(cx, cy, 60, cx, cy, Math.max(W, H));
    g.addColorStop(0, inner); g.addColorStop(1, outer);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  },

  // Animated diagonal speed-lines / energy streaks behind content.
  speedLines(ctx, W, H, t, color = 'rgba(255,255,255,0.05)', count = 16) {
    ctx.save();
    ctx.strokeStyle = color; ctx.lineWidth = 6;
    for (let i = 0; i < count; i++) {
      const p = ((i / count) + (t * 0.15)) % 1;
      const x = p * (W + 400) - 200;
      ctx.beginPath(); ctx.moveTo(x, -50); ctx.lineTo(x - 220, H + 50); ctx.stroke();
    }
    ctx.restore();
  },

  // Vignette to push contrast (creator look).
  vignette(ctx, W, H, strength = 0.55) {
    const g = ctx.createRadialGradient(W/2, H/2, H*0.30, W/2, H/2, H*0.72);
    g.addColorStop(0, 'rgba(0,0,0,0)');
    g.addColorStop(1, `rgba(0,0,0,${strength})`);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  },

  // Floating particles / dust for depth.
  particles(ctx, W, H, t, n = 40, color = 'rgba(255,255,255,0.25)') {
    ctx.save(); ctx.fillStyle = color;
    for (let i = 0; i < n; i++) {
      const seed = i * 97.13;
      const x = (Math.sin(seed) * 0.5 + 0.5) * W;
      const y = ((Math.cos(seed * 1.7) * 0.5 + 0.5) * H + t * (20 + (i % 5) * 18)) % H;
      const r = 1.5 + (i % 4);
      ctx.globalAlpha = 0.25 + 0.4 * (0.5 + 0.5 * Math.sin(t * 2 + seed));
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  },

  // ---- Glitch ------------------------------------------------------------
  // RGB-split + slice glitch on a callback that draws the content.
  glitch(ctx, W, H, intensity, drawFn) {
    if (intensity <= 0.001) { drawFn(); return; }
    const off = 14 * intensity;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.85;
    ctx.translate(-off, 0); ctx.filter = 'none';
    ctx.save(); ctx.translate(off * 2, 0); drawFn(); ctx.restore(); // shifted copy
    ctx.restore();
    drawFn(); // main
    // horizontal slice tears
    const slices = Math.floor(4 + intensity * 8);
    for (let i = 0; i < slices; i++) {
      if (Math.random() > 0.55) continue;
      const y = Math.random() * H, h = 6 + Math.random() * 40;
      const dx = (Math.random() * 2 - 1) * 40 * intensity;
      const img = ctx.getImageData(0, y, W, h);
      ctx.putImageData(img, dx, y);
    }
  },

  // ---- Text --------------------------------------------------------------
  // Draw heavy text with black stroke (caption / headline base).
  strokeText(ctx, text, x, y, size, opts = {}) {
    const {
      fill = '#ffffff', stroke = '#000000', strokeW = Math.max(6, size * 0.14),
      weight = 900, align = 'center', baseline = 'middle', italic = false,
      shadow = true
    } = opts;
    ctx.save();
    ctx.font = `${italic ? 'italic ' : ''}${weight} ${size}px Montserrat, sans-serif`;
    ctx.textAlign = align; ctx.textBaseline = baseline;
    if (shadow) { ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = size * 0.18; ctx.shadowOffsetY = size * 0.06; }
    ctx.lineJoin = 'round'; ctx.miterLimit = 2;
    ctx.lineWidth = strokeW; ctx.strokeStyle = stroke;
    ctx.strokeText(text, x, y);
    ctx.shadowColor = 'transparent';
    ctx.fillStyle = fill; ctx.fillText(text, x, y);
    ctx.restore();
  },

  measure(ctx, text, size, weight = 900) {
    ctx.save();
    ctx.font = `${weight} ${size}px Montserrat, sans-serif`;
    const w = ctx.measureText(text).width;
    ctx.restore();
    return w;
  },

  // Rounded rect path helper.
  roundRect(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  },

  // ---- Color -------------------------------------------------------------
  hlColor(code) {
    if (code === 'y') return '#ffd400';
    if (code === 'r') return '#ff2d4b';
    return '#ffffff';
  }
};

if (typeof window !== 'undefined') window.FX = FX;
