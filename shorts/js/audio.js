/* ============================================================================
 * audio.js  —  Web Audio sound-design engine.
 *
 * All SFX are synthesized (no asset files needed). A music bed loops under the
 * whole edit. Everything routes into a single masterGain whose output can be
 * captured for export, mixed with the user's voiceover.
 *
 * Public API (window.AudioEngine):
 *   init()                         create/resume the AudioContext
 *   cue(type, when=now)            fire a one-shot SFX
 *   startMusic(when) / stopMusic() music bed control
 *   heartbeat(on)                  toggle heartbeat loop
 *   setMuted(bool)
 *   loadVoiceover(file) -> Promise decode an uploaded audio file
 *   playVoiceover(when)            start the decoded voiceover
 *   stopAll()
 *   getStreamTrack()               MediaStreamTrack of the full mix (for export)
 * ==========================================================================*/

const AudioEngine = (() => {
  let ctx = null;
  let master = null;        // master gain -> destination + stream
  let musicGain = null;     // music bed level
  let sfxGain = null;       // sfx level
  let voiceGain = null;     // voiceover level
  let streamDest = null;    // MediaStreamAudioDestinationNode (for recording)
  let muted = false;

  let musicNodes = [];      // active music oscillators (to stop)
  let heartbeatTimer = null;
  let voiceBuffer = null;   // decoded voiceover AudioBuffer
  let voiceSource = null;

  function init() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return ctx; }
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    master = ctx.createGain(); master.gain.value = muted ? 0 : 0.9;
    sfxGain = ctx.createGain(); sfxGain.gain.value = 0.9;
    musicGain = ctx.createGain(); musicGain.gain.value = 0.22;
    voiceGain = ctx.createGain(); voiceGain.gain.value = 1.0;
    sfxGain.connect(master); musicGain.connect(master); voiceGain.connect(master);

    // master -> speakers AND -> recording stream
    master.connect(ctx.destination);
    streamDest = ctx.createMediaStreamDestination();
    master.connect(streamDest);

    // gentle master limiter-ish compressor to avoid clipping when many hits stack
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -10; comp.ratio.value = 6; comp.attack.value = 0.003; comp.release.value = 0.25;
    // route through compressor: rebuild master chain
    master.disconnect();
    master.connect(comp); comp.connect(ctx.destination); comp.connect(streamDest);
    return ctx;
  }

  function now() { return ctx ? ctx.currentTime : 0; }

  // ---- low-level synth helpers ---------------------------------------------
  function env(node, when, peak, a, d, dest = sfxGain) {
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, when);
    g.gain.exponentialRampToValueAtTime(peak, when + a);
    g.gain.exponentialRampToValueAtTime(0.0001, when + a + d);
    node.connect(g); g.connect(dest);
    return g;
  }

  function noiseBuffer(dur = 1) {
    const len = Math.floor(ctx.sampleRate * dur);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  // ---- one-shot SFX --------------------------------------------------------
  const SFX = {
    impact(when) {
      // sub boom + click transient
      const o = ctx.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(180, when);
      o.frequency.exponentialRampToValueAtTime(45, when + 0.18);
      env(o, when, 1.0, 0.004, 0.30); o.start(when); o.stop(when + 0.35);
      const n = ctx.createBufferSource(); n.buffer = noiseBuffer(0.12);
      const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 1200;
      n.connect(hp); env(hp, when, 0.5, 0.001, 0.10); n.start(when); n.stop(when + 0.12);
    },
    bass(when) {
      const o = ctx.createOscillator(); o.type = 'sine';
      o.frequency.setValueAtTime(90, when);
      o.frequency.exponentialRampToValueAtTime(38, when + 0.4);
      env(o, when, 1.0, 0.006, 0.55); o.start(when); o.stop(when + 0.6);
    },
    tick(when) {
      const o = ctx.createOscillator(); o.type = 'square';
      o.frequency.setValueAtTime(2400, when);
      env(o, when, 0.18, 0.001, 0.04); o.start(when); o.stop(when + 0.05);
    },
    pop(when) {
      const o = ctx.createOscillator(); o.type = 'triangle';
      o.frequency.setValueAtTime(520, when);
      o.frequency.exponentialRampToValueAtTime(1100, when + 0.06);
      env(o, when, 0.4, 0.002, 0.08); o.start(when); o.stop(when + 0.1);
    },
    whoosh(when) {
      const n = ctx.createBufferSource(); n.buffer = noiseBuffer(0.5);
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 0.8;
      bp.frequency.setValueAtTime(300, when);
      bp.frequency.exponentialRampToValueAtTime(3500, when + 0.28);
      n.connect(bp); env(bp, when, 0.5, 0.05, 0.30); n.start(when); n.stop(when + 0.4);
    },
    glitch(when) {
      for (let i = 0; i < 5; i++) {
        const tt = when + i * 0.03;
        const o = ctx.createOscillator(); o.type = i % 2 ? 'square' : 'sawtooth';
        o.frequency.setValueAtTime(400 + Math.random() * 3000, tt);
        env(o, tt, 0.16, 0.001, 0.03); o.start(tt); o.stop(tt + 0.04);
      }
      const n = ctx.createBufferSource(); n.buffer = noiseBuffer(0.1);
      const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 2000;
      n.connect(hp); env(hp, when, 0.25, 0.001, 0.08); n.start(when); n.stop(when + 0.1);
    },
    digital(when) {
      // shimmering arp for the algorithm scene
      const notes = [880, 1320, 1760, 1320];
      notes.forEach((f, i) => {
        const tt = when + i * 0.08;
        const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = f;
        env(o, tt, 0.18, 0.005, 0.18); o.start(tt); o.stop(tt + 0.2);
      });
    },
    ding(when) {
      const o = ctx.createOscillator(); o.type = 'sine'; o.frequency.value = 1568; // G6
      const o2 = ctx.createOscillator(); o2.type = 'sine'; o2.frequency.value = 2093; // C7
      env(o, when, 0.5, 0.003, 0.5); env(o2, when, 0.3, 0.003, 0.6);
      o.start(when); o.stop(when + 0.6); o2.start(when); o2.stop(when + 0.7);
    },
    riser(when) {
      // cinematic rising tension into a reveal
      const dur = 1.6;
      const o = ctx.createOscillator(); o.type = 'sawtooth';
      o.frequency.setValueAtTime(120, when);
      o.frequency.exponentialRampToValueAtTime(900, when + dur);
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass';
      lp.frequency.setValueAtTime(400, when);
      lp.frequency.exponentialRampToValueAtTime(6000, when + dur);
      o.connect(lp);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, when);
      g.gain.exponentialRampToValueAtTime(0.5, when + dur * 0.85);
      g.gain.exponentialRampToValueAtTime(0.0001, when + dur + 0.15);
      lp.connect(g); g.connect(sfxGain);
      o.start(when); o.stop(when + dur + 0.2);
      // noise sweep on top
      const n = ctx.createBufferSource(); n.buffer = noiseBuffer(dur + 0.2);
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass';
      bp.frequency.setValueAtTime(500, when);
      bp.frequency.exponentialRampToValueAtTime(8000, when + dur);
      n.connect(bp); env(bp, when, 0.25, dur * 0.8, 0.2); n.start(when); n.stop(when + dur + 0.2);
    }
  };

  function cue(type, when) {
    if (!ctx) return;
    when = when == null ? now() + 0.001 : when;
    if (type === 'heartbeatStart') return heartbeat(true);
    if (type === 'heartbeatStop')  return heartbeat(false);
    const fn = SFX[type];
    if (fn) fn(when);
  }

  // ---- heartbeat loop ------------------------------------------------------
  function oneHeart(when) {
    const o = ctx.createOscillator(); o.type = 'sine';
    o.frequency.setValueAtTime(70, when);
    o.frequency.exponentialRampToValueAtTime(40, when + 0.12);
    env(o, when, 0.8, 0.005, 0.16); o.start(when); o.stop(when + 0.2);
    const o2t = when + 0.18;
    const o2 = ctx.createOscillator(); o2.type = 'sine';
    o2.frequency.setValueAtTime(64, o2t);
    o2.frequency.exponentialRampToValueAtTime(38, o2t + 0.12);
    env(o2, o2t, 0.55, 0.005, 0.16); o2.start(o2t); o2.stop(o2t + 0.2);
  }
  function heartbeat(on) {
    if (!ctx) return;
    if (on) {
      if (heartbeatTimer) return;
      const tick = () => { oneHeart(now() + 0.01); };
      tick();
      heartbeatTimer = setInterval(tick, 560); // ~107 bpm anxious
    } else {
      if (heartbeatTimer) { clearInterval(heartbeatTimer); heartbeatTimer = null; }
    }
  }

  // ---- music bed -----------------------------------------------------------
  // Upbeat, simple loop: pulsing bass + plucky arp + soft kick. Generated.
  function startMusic(when) {
    if (!ctx) return;
    when = when == null ? now() + 0.02 : when;
    const tempo = 110, beat = 60 / tempo, bars = Math.ceil(SHORT.duration / (beat * 4)) + 1;
    const scale = [0, 3, 5, 7, 10]; // minor pentatonic, energetic
    const root = 196; // G3
    for (let bar = 0; bar < bars; bar++) {
      const bt = when + bar * beat * 4;
      // kick on each beat
      for (let b = 0; b < 4; b++) {
        const kt = bt + b * beat;
        const k = ctx.createOscillator(); k.type = 'sine';
        k.frequency.setValueAtTime(140, kt);
        k.frequency.exponentialRampToValueAtTime(50, kt + 0.10);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, kt);
        g.gain.exponentialRampToValueAtTime(0.5, kt + 0.004);
        g.gain.exponentialRampToValueAtTime(0.0001, kt + 0.18);
        k.connect(g); g.connect(musicGain); k.start(kt); k.stop(kt + 0.2);
        musicNodes.push(k);
        // hat (off-beats)
        const ht = kt + beat / 2;
        const n = ctx.createBufferSource(); n.buffer = noiseBuffer(0.05);
        const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 7000;
        const hg = ctx.createGain();
        hg.gain.setValueAtTime(0.12, ht); hg.gain.exponentialRampToValueAtTime(0.0001, ht + 0.05);
        n.connect(hp); hp.connect(hg); hg.connect(musicGain); n.start(ht); n.stop(ht + 0.06);
        musicNodes.push(n);
      }
      // bass note per bar
      const bassF = root * Math.pow(2, scale[bar % scale.length] / 12) / 2;
      const bo = ctx.createOscillator(); bo.type = 'sawtooth'; bo.frequency.value = bassF;
      const blp = ctx.createBiquadFilter(); blp.type = 'lowpass'; blp.frequency.value = 600;
      const bg = ctx.createGain();
      bg.gain.setValueAtTime(0.0001, bt);
      bg.gain.linearRampToValueAtTime(0.18, bt + 0.05);
      bg.gain.setValueAtTime(0.18, bt + beat * 3.5);
      bg.gain.exponentialRampToValueAtTime(0.0001, bt + beat * 4);
      bo.connect(blp); blp.connect(bg); bg.connect(musicGain); bo.start(bt); bo.stop(bt + beat * 4);
      musicNodes.push(bo);
      // plucky arp (8th notes)
      for (let s = 0; s < 8; s++) {
        const at = bt + s * (beat / 2);
        const f = root * 2 * Math.pow(2, scale[(bar + s) % scale.length] / 12);
        const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = f;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, at);
        g.gain.exponentialRampToValueAtTime(0.09, at + 0.01);
        g.gain.exponentialRampToValueAtTime(0.0001, at + 0.18);
        o.connect(g); g.connect(musicGain); o.start(at); o.stop(at + 0.2);
        musicNodes.push(o);
      }
    }
  }
  function stopMusic() {
    musicNodes.forEach(n => { try { n.stop(); } catch (e) {} });
    musicNodes = [];
  }

  // ---- voiceover -----------------------------------------------------------
  function loadVoiceover(file) {
    init();
    return file.arrayBuffer()
      .then(buf => ctx.decodeAudioData(buf))
      .then(decoded => { voiceBuffer = decoded; return decoded.duration; });
  }
  function playVoiceover(when) {
    if (!ctx || !voiceBuffer) return;
    when = when == null ? now() + 0.02 : when;
    voiceSource = ctx.createBufferSource();
    voiceSource.buffer = voiceBuffer;
    voiceSource.connect(voiceGain);
    voiceSource.start(when);
  }
  function hasVoiceover() { return !!voiceBuffer; }
  function voiceoverDuration() { return voiceBuffer ? voiceBuffer.duration : 0; }

  // ---- control -------------------------------------------------------------
  function setMuted(m) {
    muted = m;
    if (master) master.gain.value = m ? 0 : 0.9;
  }
  function stopAll() {
    heartbeat(false);
    stopMusic();
    if (voiceSource) { try { voiceSource.stop(); } catch (e) {} voiceSource = null; }
  }
  function getStreamTrack() {
    return streamDest ? streamDest.stream.getAudioTracks()[0] : null;
  }

  return {
    init, cue, startMusic, stopMusic, heartbeat, setMuted, stopAll,
    loadVoiceover, playVoiceover, hasVoiceover, voiceoverDuration,
    getStreamTrack, get ctx() { return ctx; }
  };
})();

if (typeof window !== 'undefined') window.AudioEngine = AudioEngine;
