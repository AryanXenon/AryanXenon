/* ============================================================================
 * scenes.js  —  All visual scene renderers + the Hormozi caption renderer.
 *
 * Each renderer: fn(ctx, scene, t, lt)  where
 *   t  = global clock seconds
 *   lt = local time within the scene (t - scene.t0)
 *
 * Scenes draw a background + a central motion graphic. The engine then layers
 * the headline, captions, vignette and grain on top.
 * ==========================================================================*/

const RED_WORDS = new Set(["STOP","QUIT","DATA","ADDICT","DON'T","PANIC","SUBSCRIBE","CHECKING"]);
const YEL_WORDS = new Set(["90%","2","TIMES","ONLY","24","HOURS","ALGORITHM","UPLOAD","FORGET","IMPROVE","SAVE","LUCK","\u2260"]);

function colorForHeadword(w) {
  const u = w.toUpperCase();
  if (RED_WORDS.has(u)) return '#ff2d4b';
  if (YEL_WORDS.has(u)) return '#ffd400';
  return '#ffffff';
}

/* ---- shared building blocks ---------------------------------------------- */

// Centered headline (top third). Pops in with easeOutBack, words colored.
function drawHeadline(ctx, lines, lt, W, opts = {}) {
  const { yTop = 250, size = 92, lineGap = 12, popDur = 0.35 } = opts;
  const pop = FX.easeOutBack(FX.clamp(lt / popDur));
  const scale = FX.lerp(0.7, 1, pop);
  const alpha = FX.clamp(lt / 0.18);
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(W / 2, yTop);
  ctx.scale(scale, scale);
  ctx.translate(-W / 2, -yTop);
  let y = yTop;
  for (const line of lines) {
    const words = line.split(' ');
    // measure total width
    let total = 0;
    const space = FX.measure(ctx, ' ', size);
    const widths = words.map(w => FX.measure(ctx, w, size));
    total = widths.reduce((a, b) => a + b, 0) + space * (words.length - 1);
    let x = W / 2 - total / 2;
    for (let i = 0; i < words.length; i++) {
      const wd = widths[i];
      FX.strokeText(ctx, words[i], x + wd / 2, y, size, {
        fill: colorForHeadword(words[i]), strokeW: size * 0.13, weight: 900
      });
      x += wd + space;
    }
    y += size + lineGap;
  }
  ctx.restore();
}

// Stylized "YouTube Studio" analytics phone.
function drawStudioPhone(ctx, cx, cy, scale, lt, opts = {}) {
  const { declining = true, flashRefresh = true, views = '142', accent = '#ff0033' } = opts;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  const w = 420, h = 760;
  // body
  ctx.fillStyle = '#0b0b12';
  ctx.shadowColor = 'rgba(0,0,0,0.6)'; ctx.shadowBlur = 60; ctx.shadowOffsetY = 30;
  FX.roundRect(ctx, -w/2, -h/2, w, h, 46); ctx.fill();
  ctx.shadowColor = 'transparent';
  // screen
  ctx.fillStyle = '#15151d';
  FX.roundRect(ctx, -w/2+16, -h/2+18, w-32, h-36, 34); ctx.fill();
  ctx.save();
  FX.roundRect(ctx, -w/2+16, -h/2+18, w-32, h-36, 34); ctx.clip();
  // top app bar
  ctx.fillStyle = accent; ctx.fillRect(-w/2+16, -h/2+18, w-32, 78);
  FX.strokeText(ctx, 'YouTube Studio', 0, -h/2+58, 30, { strokeW: 5, weight: 800 });
  // big metric
  const flicker = flashRefresh ? (Math.floor(lt * 6) % 2 === 0) : false;
  ctx.fillStyle = flicker ? '#ff6680' : '#ffffff';
  ctx.font = '900 120px Montserrat, sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText(views, 0, -h/2 + 210);
  ctx.fillStyle = '#8a8aa0'; ctx.font = '700 26px Montserrat, sans-serif';
  ctx.fillText('views  \u00b7  last 48h', 0, -h/2 + 290);
  // graph (declining)
  const gx = -w/2 + 50, gy = -h/2 + 360, gw = w - 100, gh = 230;
  ctx.strokeStyle = '#2a2a3a'; ctx.lineWidth = 2;
  for (let i = 0; i <= 4; i++) { const yy = gy + (gh/4)*i; ctx.beginPath(); ctx.moveTo(gx, yy); ctx.lineTo(gx+gw, yy); ctx.stroke(); }
  ctx.beginPath();
  const pts = 7;
  for (let i = 0; i < pts; i++) {
    const px = gx + (gw/(pts-1))*i;
    const base = declining ? (1 - i/(pts-1)) : (i/(pts-1));
    const noise = Math.sin(i*1.7 + lt*3) * 0.06;
    const py = gy + gh - (base*0.8 + 0.1 + noise) * gh;
    if (i===0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.strokeStyle = declining ? '#ff2d4b' : '#1ed760'; ctx.lineWidth = 7;
  ctx.lineJoin = 'round'; ctx.stroke();
  // refresh ripple where the "thumb" taps
  if (flashRefresh) {
    const rp = (lt * 1.6) % 1;
    ctx.strokeStyle = `rgba(255,255,255,${0.5*(1-rp)})`;
    ctx.lineWidth = 6;
    ctx.beginPath(); ctx.arc(0, h/2 - 120, 30 + rp*70, 0, Math.PI*2); ctx.stroke();
    // refresh icon
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 8;
    ctx.beginPath(); ctx.arc(0, h/2 - 120, 28, 0.4, Math.PI*1.7); ctx.stroke();
  }
  ctx.restore();
  ctx.restore();
}

// Warning triangle.
function drawWarning(ctx, x, y, s, blink) {
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = blink ? 1 : 0.35;
  ctx.fillStyle = '#ffd400';
  ctx.beginPath();
  ctx.moveTo(0, -s); ctx.lineTo(s*0.9, s*0.7); ctx.lineTo(-s*0.9, s*0.7); ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#1a1a1a';
  ctx.font = `900 ${s*1.1}px Montserrat`; ctx.textAlign='center'; ctx.textBaseline='middle';
  ctx.fillText('!', 0, s*0.05);
  ctx.restore();
}

/* ---- the scene renderer map ---------------------------------------------- */
const SCENES = {

  hook(ctx, sc, t, lt) {
    FX.bgRadial(ctx, SHORT.W, SHORT.H, '#3a0a12', '#080810');
    FX.speedLines(ctx, SHORT.W, SHORT.H, t, 'rgba(255,40,70,0.06)', 18);
    // shake decays over first 1s, then re-kicks on each fast cut
    const beat = (lt % 0.5) / 0.5;
    const sh = FX.shake(26, beat);
    ctx.save(); ctx.translate(sh.x, sh.y);
    const pulse = 1 + 0.03 * Math.sin(lt * 14);
    drawStudioPhone(ctx, SHORT.W/2, SHORT.H*0.56, 1.18 * pulse, lt,
      { declining: true, flashRefresh: true, views: ['142','118','97','142'][Math.floor(lt*3)%4] });
    ctx.restore();
    drawHeadline(ctx, sc.headline, lt, SHORT.W, { yTop: 300, size: 104 });
    // flash frames on cut
    if (beat < 0.08) { ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fillRect(0,0,SHORT.W,SHORT.H); }
  },

  quit(ctx, sc, t, lt) {
    FX.bgRadial(ctx, SHORT.W, SHORT.H, '#4a0a0a', '#0a0606');
    // red warning flashes
    const blink = Math.floor(t * 6) % 2 === 0;
    if (blink) { ctx.fillStyle = 'rgba(255,0,30,0.10)'; ctx.fillRect(0,0,SHORT.W,SHORT.H); }
    // crashing graph
    const gy = SHORT.H*0.50, gx = SHORT.W*0.16, gw = SHORT.W*0.68, gh = 420;
    ctx.strokeStyle = '#ff2d4b'; ctx.lineWidth = 14; ctx.lineJoin='round';
    ctx.beginPath();
    const p = FX.easeInCubic(FX.clamp(lt/1.2));
    ctx.moveTo(gx, gy - gh*0.2);
    ctx.lineTo(gx+gw*0.35, gy - gh*0.35);
    ctx.lineTo(gx+gw*0.6, gy - gh*0.1);
    ctx.lineTo(gx+gw, gy + gh*0.5*p);
    ctx.stroke();
    // arrow head crashing down
    const ex = gx+gw, ey = gy + gh*0.5*p;
    ctx.fillStyle = '#ff2d4b';
    ctx.beginPath(); ctx.moveTo(ex, ey+26); ctx.lineTo(ex-22, ey-10); ctx.lineTo(ex+22, ey-10); ctx.closePath(); ctx.fill();
    drawWarning(ctx, SHORT.W*0.20, SHORT.H*0.34, 60, blink);
    drawWarning(ctx, SHORT.W*0.80, SHORT.H*0.34, 60, !blink);
    drawHeadline(ctx, sc.headline, lt, SHORT.W, { yTop: 280, size: 100 });
  },

  luck(ctx, sc, t, lt) {
    FX.bgGradient(ctx, SHORT.W, SHORT.H, '#1a1030', '#080612', 120);
    FX.particles(ctx, SHORT.W, SHORT.H, t, 30);
    // YouTube logo (rounded rect + play triangle)
    const cy = SHORT.H*0.55;
    ctx.save();
    ctx.translate(SHORT.W*0.32, cy);
    const s = 1 + 0.05*Math.sin(lt*6);
    ctx.scale(s, s);
    ctx.fillStyle = '#ff0033';
    FX.roundRect(ctx, -130, -90, 260, 180, 44); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.moveTo(-40,-50); ctx.lineTo(60,0); ctx.lineTo(-40,50); ctx.closePath(); ctx.fill();
    ctx.restore();
    // not-equals
    FX.strokeText(ctx, '\u2260', SHORT.W*0.52, cy, 130, { fill:'#ffd400', strokeW: 18 });
    // rolling die
    ctx.save();
    ctx.translate(SHORT.W*0.72, cy);
    ctx.rotate(Math.sin(lt*8) * 0.5 + lt*2);
    const d = 150;
    ctx.fillStyle = '#fff';
    FX.roundRect(ctx, -d/2, -d/2, d, d, 28); ctx.fill();
    ctx.fillStyle = '#111';
    const pip = (px,py)=>{ctx.beginPath();ctx.arc(px,py,14,0,Math.PI*2);ctx.fill();};
    const face = (Math.floor(lt*6)%6)+1;
    const o = d*0.27;
    if (face%2===1) pip(0,0);
    if (face>=2){pip(-o,-o);pip(o,o);}
    if (face>=4){pip(o,-o);pip(-o,o);}
    if (face>=6){pip(-o,0);pip(o,0);}
    ctx.restore();
    drawHeadline(ctx, sc.headline, lt, SHORT.W, { yTop: 300, size: 116 });
  },

  save(ctx, sc, t, lt) {
    FX.bgRadial(ctx, SHORT.W, SHORT.H, '#10243a', '#060912');
    // expanding rings
    for (let i=0;i<3;i++){
      const rp = ((lt*0.9)+(i/3))%1;
      ctx.strokeStyle = `rgba(255,212,0,${0.4*(1-rp)})`; ctx.lineWidth=8;
      ctx.beginPath(); ctx.arc(SHORT.W/2, SHORT.H*0.55, 80+rp*340, 0, Math.PI*2); ctx.stroke();
    }
    // bouncing bookmark/save icon
    const b = FX.easeOutElastic(FX.clamp(lt/0.9));
    const sc2 = FX.lerp(0.2, 1, b);
    ctx.save();
    ctx.translate(SHORT.W/2, SHORT.H*0.55);
    ctx.scale(sc2, sc2);
    ctx.fillStyle = '#ffd400';
    ctx.shadowColor='rgba(255,212,0,0.6)'; ctx.shadowBlur=50;
    // bookmark shape
    ctx.beginPath();
    ctx.moveTo(-90,-130); ctx.lineTo(90,-130); ctx.lineTo(90,150);
    ctx.lineTo(0,80); ctx.lineTo(-90,150); ctx.closePath(); ctx.fill();
    ctx.restore();
    drawHeadline(ctx, sc.headline, lt, SHORT.W, { yTop: 250, size: 86 });
  },

  addict(ctx, sc, t, lt) {
    FX.bgRadial(ctx, SHORT.W, SHORT.H, '#102a14', '#060a07');
    // many flying analytics chips
    for (let i=0;i<10;i++){
      const seed=i*53.1;
      const x=(Math.sin(seed)*0.5+0.5)*SHORT.W;
      const y=((Math.cos(seed*1.3)*0.5+0.5)*SHORT.H + lt*120*((i%3)+1))%SHORT.H;
      ctx.save(); ctx.translate(x,y); ctx.rotate(Math.sin(seed)*0.4); ctx.globalAlpha=0.5;
      ctx.fillStyle = i%2? '#1ed760':'#ff2d4b';
      FX.roundRect(ctx,-60,-34,120,68,12); ctx.fill();
      ctx.fillStyle='#04120a'; ctx.font='800 30px Montserrat'; ctx.textAlign='center'; ctx.textBaseline='middle';
      ctx.fillText(i%2?'CTR':'\u2197', 0,0);
      ctx.restore();
    }
    const gi = 0.5 + 0.5*Math.sin(lt*20); // glitch pulse
    FX.glitch(ctx, SHORT.W, SHORT.H, 0.35*gi, () => {
      drawStudioPhone(ctx, SHORT.W/2, SHORT.H*0.57, 1.0, lt,
        { declining: true, flashRefresh: true, views: ['58','61','49','58'][Math.floor(lt*5)%4] });
    });
    drawHeadline(ctx, sc.headline, lt, SHORT.W, { yTop: 270, size: 124 });
  },

  top2(ctx, sc, t, lt) {
    FX.bgGradient(ctx, SHORT.W, SHORT.H, '#f4f4fa', '#cfd6e6', 120);
    FX.speedLines(ctx, SHORT.W, SHORT.H, t, 'rgba(0,0,0,0.04)', 14);
    // clean desk bar
    ctx.fillStyle = '#2a2a3a'; ctx.fillRect(0, SHORT.H*0.74, SHORT.W, SHORT.H*0.26);
    ctx.fillStyle = '#1ed760';
    FX.roundRect(ctx, SHORT.W*0.12, SHORT.H*0.62, SHORT.W*0.36, 120, 18); ctx.fill();
    ctx.fillStyle = '#3a86ff';
    FX.roundRect(ctx, SHORT.W*0.52, SHORT.H*0.62, SHORT.W*0.36, 120, 18); ctx.fill();
    // GIANT 2 slamming in
    const slam = FX.easeOutBack(FX.clamp(lt/0.45));
    const sc2 = FX.lerp(3.2, 1, FX.easeOutCubic(FX.clamp(lt/0.5)));
    ctx.save();
    ctx.translate(SHORT.W/2, SHORT.H*0.42);
    ctx.scale(sc2*FX.lerp(0.6,1,slam), sc2*FX.lerp(0.6,1,slam));
    FX.strokeText(ctx, '2', 0, 0, 360, { fill:'#ff0033', stroke:'#111', strokeW: 40 });
    ctx.restore();
    // dark banner so the white headline reads on the bright workspace
    const bandY = 140, bandH = 300;
    const bg = ctx.createLinearGradient(0, bandY, 0, bandY + bandH);
    bg.addColorStop(0, 'rgba(10,10,18,0.94)');
    bg.addColorStop(0.62, 'rgba(10,10,18,0.88)');
    bg.addColorStop(1, 'rgba(10,10,18,0.0)');
    ctx.fillStyle = bg; ctx.fillRect(0, bandY, SHORT.W, bandH);
    drawHeadline(ctx, ['TOP CREATORS','CHECK ONLY'], lt, SHORT.W,
      { yTop: 230, size: 76 });
  },

  analyse(ctx, sc, t, lt) {
    FX.bgGradient(ctx, SHORT.W, SHORT.H, '#0c1e2e', '#060a12', 120);
    // calm bar chart
    const bx = SHORT.W*0.18, by = SHORT.H*0.62, bw = SHORT.W*0.64, n=6;
    const heights=[0.4,0.7,0.55,0.9,0.5,0.75];
    for(let i=0;i<n;i++){
      const h = heights[i]*320*FX.easeOutCubic(FX.clamp((lt-i*0.05)/0.4));
      ctx.fillStyle = i===3? '#ffd400':'#2e6fb0';
      const w=bw/n*0.6, x=bx+(bw/n)*i+(bw/n)*0.2;
      FX.roundRect(ctx, x, by-h, w, h, 10); ctx.fill();
    }
    // magnifying glass scanning to the weak bar
    const mx = FX.lerp(bx, bx+(bw/n)*3+(bw/n)*0.3, FX.easeInOutCubic(FX.clamp(lt/1.2)));
    ctx.save(); ctx.translate(mx, by-160);
    ctx.strokeStyle='#fff'; ctx.lineWidth=12;
    ctx.beginPath(); ctx.arc(0,0,70,0,Math.PI*2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(50,50); ctx.lineTo(110,110); ctx.stroke();
    ctx.restore();
    drawHeadline(ctx, sc.headline, lt, SHORT.W, { yTop: 270, size: 84 });
  },

  wait24(ctx, sc, t, lt) {
    FX.bgRadial(ctx, SHORT.W, SHORT.H, '#251038', '#070510');
    // dramatic slow zoom
    const z = FX.lerp(1.0, 1.12, FX.easeInOutCubic(FX.clamp(lt/2.6)));
    ctx.save(); FX.zoom(ctx, SHORT.W, SHORT.H, z);
    // countdown ring
    const cx=SHORT.W/2, cy=SHORT.H*0.50, R=240;
    ctx.lineWidth=26; ctx.strokeStyle='#2a2a44';
    ctx.beginPath(); ctx.arc(cx,cy,R,0,Math.PI*2); ctx.stroke();
    const sweep = (lt/ (sc.t1-sc.t0));
    ctx.strokeStyle='#ffd400'; ctx.lineCap='round';
    ctx.beginPath(); ctx.arc(cx,cy,R,-Math.PI/2, -Math.PI/2 + Math.PI*2*sweep); ctx.stroke();
    // clock text counting down from 24:00
    const hrs = Math.max(0, 24 - Math.floor(sweep*24));
    FX.strokeText(ctx, `${String(hrs).padStart(2,'0')}:00`, cx, cy, 130, { fill:'#fff', strokeW: 16 });
    FX.strokeText(ctx, 'HOURS', cx, cy+110, 48, { fill:'#ffd400', strokeW: 8 });
    ctx.restore();
    drawHeadline(ctx, sc.headline, lt, SHORT.W, { yTop: 250, size: 100 });
  },

  algorithm(ctx, sc, t, lt) {
    FX.bgRadial(ctx, SHORT.W, SHORT.H, '#06182a', '#03060f');
    // neural network nodes
    const cx=SHORT.W/2, cy=SHORT.H*0.50;
    const nodes=[];
    for(let i=0;i<14;i++){
      const a=i/14*Math.PI*2 + lt*0.4;
      const r= (i%2? 200:300) + 30*Math.sin(lt*3+i);
      nodes.push([cx+Math.cos(a)*r, cy+Math.sin(a)*r]);
    }
    ctx.strokeStyle='rgba(58,134,255,0.35)'; ctx.lineWidth=2;
    for(let i=0;i<nodes.length;i++)for(let j=i+1;j<nodes.length;j++){
      if((i*j)%5!==0)continue;
      ctx.beginPath(); ctx.moveTo(nodes[i][0],nodes[i][1]); ctx.lineTo(nodes[j][0],nodes[j][1]); ctx.stroke();
    }
    // audience icons appearing
    const appeared = Math.floor(FX.clamp(lt/2.2)*nodes.length);
    nodes.forEach((p,idx)=>{
      if(idx>appeared)return;
      ctx.fillStyle = idx%3? '#3a86ff':'#1ed760';
      ctx.beginPath(); ctx.arc(p[0],p[1]-10,16,0,Math.PI*2); ctx.fill();
      ctx.fillRect(p[0]-16,p[1]+4,32,22);
    });
    // scanning line
    const sy = cy-280 + (lt*220)%560;
    ctx.strokeStyle='rgba(0,255,200,0.5)'; ctx.lineWidth=4;
    ctx.beginPath(); ctx.moveTo(cx-320,sy); ctx.lineTo(cx+320,sy); ctx.stroke();
    // core
    ctx.fillStyle='#00e5ff'; ctx.shadowColor='#00e5ff'; ctx.shadowBlur=40;
    ctx.beginPath(); ctx.arc(cx,cy,40+8*Math.sin(lt*8),0,Math.PI*2); ctx.fill();
    ctx.shadowColor='transparent';
    drawHeadline(ctx, sc.headline, lt, SHORT.W, { yTop: 250, size: 84 });
  },

  panic(ctx, sc, t, lt) {
    FX.bgRadial(ctx, SHORT.W, SHORT.H, '#3a0712', '#0a0406');
    // heartbeat red flash synced ~ every 0.5s
    const hb = (lt % 0.55) / 0.55;
    const flash = Math.pow(1-hb, 3);
    ctx.fillStyle = `rgba(255,0,30,${0.18*flash})`; ctx.fillRect(0,0,SHORT.W,SHORT.H);
    // ECG line
    const ey = SHORT.H*0.55, ex0=0, exw=SHORT.W;
    ctx.strokeStyle='#ff3b5c'; ctx.lineWidth=8; ctx.lineJoin='round';
    ctx.beginPath();
    for(let x=0;x<=exw;x+=8){
      const phase = ((x/exw)*4 + lt*2)%1;
      let y = ey;
      if(phase>0.45&&phase<0.5) y = ey-160*((phase-0.45)/0.05);
      else if(phase>=0.5&&phase<0.56) y = ey+120*((phase-0.5)/0.06)-160;
      else if(phase>=0.56&&phase<0.6) y = ey-40 + (160-40)*((phase-0.56)/0.04);
      ctx.lineTo(x, y);
    }
    ctx.stroke();
    // panic emoji-ish face
    const shake=FX.shake(10,(lt%0.3)/0.3);
    ctx.save(); ctx.translate(SHORT.W/2+shake.x, SHORT.H*0.40+shake.y);
    ctx.fillStyle='#ffd400'; ctx.beginPath(); ctx.arc(0,0,110,0,Math.PI*2); ctx.fill();
    ctx.fillStyle='#111';
    ctx.beginPath(); ctx.arc(-40,-20,18,0,Math.PI*2); ctx.arc(40,-20,18,0,Math.PI*2); ctx.fill();
    ctx.beginPath(); ctx.arc(0,55,30,0,Math.PI*2); ctx.fill();
    ctx.restore();
    drawHeadline(ctx, sc.headline, lt, SHORT.W, { yTop: 250, size: 116 });
  },

  rule(ctx, sc, t, lt) {
    // pure black for maximum kinetic-typography contrast
    ctx.fillStyle = '#000'; ctx.fillRect(0,0,SHORT.W,SHORT.H);
    FX.speedLines(ctx, SHORT.W, SHORT.H, t, 'rgba(255,255,255,0.04)', 20);
    // intro micro-caption handled by engine; kinetic words centered
    const words = sc.kinetic;
    const cy = SHORT.H*0.46;
    words.forEach((kw, i) => {
      const on = t >= kw.t0;
      if (!on) return;
      const klt = t - kw.t0;
      // slam in (overshoot), then settle and drift up as next arrives
      const pop = FX.easeOutBack(FX.clamp(klt/0.30));
      const fade = (i < words.length-1 && t >= words[i+1].t0) ? 0.32 : 1;
      const yOff = (i < words.length-1 && t >= words[i+1].t0)
        ? -(i===0?260:130) : (i===1?130: i===2?0: -0);
      // simple stack: keep all three visible, last centered
      const baseY = cy + (i-1)*180;
      ctx.save();
      ctx.globalAlpha = fade;
      ctx.translate(SHORT.W/2, baseY);
      const s = FX.lerp(0.4, 1, pop);
      ctx.scale(s, s);
      FX.strokeText(ctx, kw.word, 0, 0, 150, { fill: kw.color, stroke:'#000', strokeW: 24, weight: 900 });
      // impact flash ring
      if (klt < 0.25) {
        const rp = klt/0.25;
        ctx.strokeStyle = `rgba(255,255,255,${0.7*(1-rp)})`; ctx.lineWidth=10;
        ctx.beginPath(); ctx.arc(0,0, 60+rp*300, 0, Math.PI*2); ctx.stroke();
      }
      ctx.restore();
      // arrow between words
      if (i < words.length-1 && t >= words[i+1].t0) {
        FX.strokeText(ctx, '\u2193', SHORT.W/2, baseY+95, 60, { fill:'#666', strokeW: 8 });
      }
    });
  },

  cta(ctx, sc, t, lt) {
    FX.bgRadial(ctx, SHORT.W, SHORT.H, '#1a0030', '#080010');
    // comedic zoom punch-in
    const z = 1 + 0.12*Math.abs(Math.sin(lt*5))*FX.clamp(1-lt/2);
    ctx.save(); FX.zoom(ctx, SHORT.W, SHORT.H, z);
    // angry algorithm bot
    const bob = Math.sin(lt*8)*14;
    ctx.save(); ctx.translate(SHORT.W/2, SHORT.H*0.46+bob);
    const sIn = FX.easeOutBack(FX.clamp(lt/0.4));
    ctx.scale(sIn, sIn);
    // body
    ctx.fillStyle='#ff0033'; ctx.shadowColor='rgba(255,0,51,0.5)'; ctx.shadowBlur=40;
    FX.roundRect(ctx,-160,-150,320,300,50); ctx.fill(); ctx.shadowColor='transparent';
    // angry eyebrows + eyes
    ctx.fillStyle='#fff';
    ctx.beginPath(); ctx.arc(-70,-20,40,0,Math.PI*2); ctx.arc(70,-20,40,0,Math.PI*2); ctx.fill();
    ctx.fillStyle='#111';
    ctx.beginPath(); ctx.arc(-60,-10,18,0,Math.PI*2); ctx.arc(80,-10,18,0,Math.PI*2); ctx.fill();
    ctx.strokeStyle='#111'; ctx.lineWidth=16; ctx.lineCap='round';
    ctx.beginPath(); ctx.moveTo(-110,-70); ctx.lineTo(-30,-40); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(110,-70); ctx.lineTo(30,-40); ctx.stroke();
    // grumpy mouth
    ctx.beginPath(); ctx.arc(0,110,50,Math.PI*1.15,Math.PI*1.85); ctx.stroke();
    // antenna
    ctx.beginPath(); ctx.moveTo(0,-150); ctx.lineTo(0,-200); ctx.stroke();
    ctx.fillStyle='#ffd400'; ctx.beginPath(); ctx.arc(0,-210,16,0,Math.PI*2); ctx.fill();
    ctx.restore();
    ctx.restore();
    // subscribe button mockup pulsing
    const pb = 1 + 0.06*Math.sin(lt*10);
    ctx.save(); ctx.translate(SHORT.W/2, SHORT.H*0.70); ctx.scale(pb,pb);
    ctx.fillStyle='#ff0033'; FX.roundRect(ctx,-220,-55,440,110,55); ctx.fill();
    FX.strokeText(ctx,'SUBSCRIBE',0,0,56,{fill:'#fff',strokeW:6});
    ctx.restore();
    drawHeadline(ctx, ['SUBSCRIBE','OR ELSE \uD83D\uDE06'], lt, SHORT.W, { yTop: 230, size: 84 });
  }
};

/* ---- Hormozi caption renderer -------------------------------------------- */
// Draws the active caption beat: big Montserrat ExtraBold, white + black stroke,
// keyword words highlighted yellow/red with a rounded marker, pop-in per beat.
function drawCaption(ctx, beat, t) {
  if (!beat) return;
  const lt = t - beat.t0;
  const pop = FX.easeOutBack(FX.clamp(lt / 0.16));
  const baseY = SHORT.H * 0.78;        // lower third
  const maxW = SHORT.W * 0.86;

  // layout words into lines that fit maxW at chosen size
  let size = 116;                       // ExtraBold, large -> fills ~28% width per line
  let lines = layoutWords(ctx, beat.words, size, maxW);
  while (lines.length > 2 && size > 78) { size -= 8; lines = layoutWords(ctx, beat.words, size, maxW); }

  const lineH = size * 1.12;
  const totalH = lines.length * lineH;
  let y = baseY - totalH / 2 + lineH / 2;

  ctx.save();
  // subtle pop scale around the block center
  ctx.translate(SHORT.W/2, baseY);
  ctx.scale(FX.lerp(0.86,1,pop), FX.lerp(0.86,1,pop));
  ctx.translate(-SHORT.W/2, -baseY);

  for (const line of lines) {
    // measure line width
    const space = FX.measure(ctx, ' ', size, 800);
    const widths = line.map(w => FX.measure(ctx, w.text, size, 800));
    const total = widths.reduce((a,b)=>a+b,0) + space*(line.length-1);
    let x = SHORT.W/2 - total/2;
    for (let i=0;i<line.length;i++){
      const w = line[i], wd = widths[i];
      if (w.hl) {
        // highlight marker box behind the word
        ctx.fillStyle = w.hl === 'r' ? '#ff2d4b' : '#ffd400';
        FX.roundRect(ctx, x - 10, y - size*0.62, wd + 20, size*1.18, 12);
        ctx.fill();
        FX.strokeText(ctx, w.text, x + wd/2, y, size, {
          fill: w.hl === 'r' ? '#fff' : '#111', stroke:'#000', strokeW: size*0.10, weight: 800
        });
      } else {
        FX.strokeText(ctx, w.text, x + wd/2, y, size, {
          fill:'#fff', stroke:'#000', strokeW: size*0.14, weight: 800
        });
      }
      x += wd + space;
    }
    y += lineH;
  }
  ctx.restore();
}

function layoutWords(ctx, words, size, maxW) {
  const space = FX.measure(ctx, ' ', size, 800);
  const lines = []; let cur = []; let curW = 0;
  for (const w of words) {
    const wd = FX.measure(ctx, w.text, size, 800);
    const add = (cur.length? space:0) + wd;
    if (curW + add > maxW && cur.length) { lines.push(cur); cur=[]; curW=0; }
    cur.push(w); curW += (cur.length>1? space:0) + wd;
  }
  if (cur.length) lines.push(cur);
  return lines;
}

if (typeof window !== 'undefined') {
  window.SCENES = SCENES;
  window.drawCaption = drawCaption;
}
