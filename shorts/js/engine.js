/* ============================================================================
 * engine.js  —  The render loop + master clock + cue scheduler.
 *
 * Drives one canvas. On every frame it:
 *   1. advances the clock,
 *   2. fires any audio cues whose time has passed,
 *   3. draws the active scene, caption, headline overlay, grain + vignette,
 *      progress bar.
 *
 * Exposes window.Engine with play/pause/seek/restart + an onTick hook so the
 * UI can update timecode / scrubber / active-scene highlight.
 * ==========================================================================*/

const Engine = (() => {
  let canvas, ctx;
  let playing = false;
  let clock = 0;            // seconds
  let lastTs = 0;           // performance.now() of last frame
  let rafId = null;
  let cueIdx = 0;           // next audio cue to fire
  let onTick = null;        // (clock, scene) => void
  let onEnd = null;         // () => void
  let audioEnabled = true;  // false => silent preview (no SFX)

  function attach(canvasEl) {
    canvas = canvasEl;
    ctx = canvas.getContext('2d', { alpha: false });
    drawFrame(0); // poster frame
  }

  function setHooks(h) { onTick = h.onTick || null; onEnd = h.onEnd || null; }

  // ---- cue scheduling ------------------------------------------------------
  function resetCues(toTime) {
    cueIdx = 0;
    while (cueIdx < SHORT.audioCues.length && SHORT.audioCues[cueIdx].t < toTime) cueIdx++;
  }
  function fireDueCues() {
    if (!audioEnabled) return;
    while (cueIdx < SHORT.audioCues.length && SHORT.audioCues[cueIdx].t <= clock) {
      AudioEngine.cue(SHORT.audioCues[cueIdx].type);
      cueIdx++;
    }
  }

  // ---- the master draw -----------------------------------------------------
  function drawFrame(t) {
    const { W, H } = SHORT;
    ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);

    const scene = SHORT.sceneAt(t);
    const lt = t - scene.t0;

    // scene background + central motion graphic
    const renderer = SCENES[scene.type] || SCENES.hook;
    ctx.save();
    renderer(ctx, scene, t, lt);
    ctx.restore();

    // caption beat (skip on rule scene's kinetic words after intro caption)
    const beat = SHORT.captionAt(scene, t);
    if (beat) drawCaption(ctx, beat, t);

    // global grain + vignette for that bright-contrast creator look
    FX.vignette(ctx, W, H, 0.5);
    grain(t);

    // cross-scene flash on cut (first 80ms of a scene)
    if (lt < 0.08 && scene.id !== 'hook') {
      ctx.fillStyle = `rgba(255,255,255,${0.10 * (1 - lt / 0.08)})`;
      ctx.fillRect(0, 0, W, H);
    }

    // progress bar (retention cue)
    const p = FX.clamp(t / SHORT.duration);
    ctx.fillStyle = 'rgba(255,255,255,0.15)'; ctx.fillRect(0, H - 10, W, 10);
    ctx.fillStyle = '#ff0033'; ctx.fillRect(0, H - 10, W * p, 10);
  }

  let grainBuf = null;
  function grain(t) {
    // cheap film grain: sparse random dots, regenerated occasionally
    ctx.save();
    ctx.globalAlpha = 0.04;
    ctx.fillStyle = '#fff';
    const n = 120;
    for (let i = 0; i < n; i++) {
      const x = Math.random() * SHORT.W, y = Math.random() * SHORT.H;
      ctx.fillRect(x, y, 2, 2);
    }
    ctx.restore();
  }

  // ---- loop ----------------------------------------------------------------
  function frame(ts) {
    if (!playing) return;
    if (!lastTs) lastTs = ts;
    const dt = Math.min(0.05, (ts - lastTs) / 1000); // clamp big gaps
    lastTs = ts;
    clock += dt;

    if (clock >= SHORT.duration) {
      clock = SHORT.duration;
      drawFrame(clock);
      if (onTick) onTick(clock, SHORT.sceneAt(clock));
      stop();
      if (onEnd) onEnd();
      return;
    }

    fireDueCues();
    drawFrame(clock);
    if (onTick) onTick(clock, SHORT.sceneAt(clock));
    rafId = requestAnimationFrame(frame);
  }

  // ---- public controls -----------------------------------------------------
  function play(opts = {}) {
    audioEnabled = opts.audio !== false;
    if (audioEnabled) {
      AudioEngine.init();
      AudioEngine.startMusic();
      if (opts.withVoiceover && AudioEngine.hasVoiceover()) AudioEngine.playVoiceover();
    }
    playing = true; lastTs = 0;
    resetCues(clock);
    rafId = requestAnimationFrame(frame);
  }

  function stop() {
    playing = false;
    if (rafId) cancelAnimationFrame(rafId);
    rafId = null; lastTs = 0;
    AudioEngine.stopAll();
  }

  function restart() {
    stop();
    clock = 0; cueIdx = 0;
    drawFrame(0);
    if (onTick) onTick(0, SHORT.sceneAt(0));
  }

  function seek(t) {
    clock = FX.clamp(t, 0, SHORT.duration);
    resetCues(clock);
    drawFrame(clock);
    if (onTick) onTick(clock, SHORT.sceneAt(clock));
  }

  return {
    attach, setHooks, play, stop, restart, seek,
    get playing() { return playing; },
    get clock() { return clock; },
    get canvas() { return canvas; }
  };
})();

if (typeof window !== 'undefined') window.Engine = Engine;
