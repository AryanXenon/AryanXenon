/* ============================================================================
 * app.js  —  UI controller. Wires buttons to the Engine, handles voiceover
 * loading and the Record & Export flow (canvas.captureStream + audio mix ->
 * MediaRecorder -> downloadable .webm).
 * ==========================================================================*/

(function () {
  const $ = id => document.getElementById(id);
  const canvas = $('stage');
  Engine.attach(canvas);

  const els = {
    play: $('playBtn'), restart: $('restartBtn'), record: $('recordBtn'),
    voice: $('voiceInput'), mute: $('muteSfx'),
    status: $('status'), tc: $('tc'), total: $('total'),
    scrub: $('scrubFill'), recDot: $('recDot'), list: $('timelineList')
  };

  els.total.textContent = SHORT.duration.toFixed(2);

  // ---- build timeline list -------------------------------------------------
  SHORT.scenes.forEach(s => {
    const li = document.createElement('li');
    li.dataset.id = s.id;
    li.innerHTML = `<span class="t">${s.t0.toFixed(1)}-${s.t1.toFixed(1)}s</span>` +
                   `<span class="s">${labelFor(s)}</span>`;
    els.list.appendChild(li);
  });
  function labelFor(s) {
    const map = {
      hook: 'HOOK \u00b7 Stop checking YT Studio',
      quit: '90% creators quit',
      luck: 'YouTube \u2260 Luck',
      save: 'SAVE this',
      addict: 'Data addict',
      top2: 'Top creators check 2x',
      analyse: "Analyse, don't obsess",
      wait24: 'Wait 24 hours',
      algorithm: 'Algorithm is testing',
      panic: "Don't panic",
      rule: 'UPLOAD \u2192 FORGET \u2192 IMPROVE',
      cta: 'CTA \u00b7 Subscribe'
    };
    return map[s.type] || s.id;
  }

  // ---- engine hooks --------------------------------------------------------
  let recording = false;
  Engine.setHooks({
    onTick(t, scene) {
      els.tc.textContent = t.toFixed(2);
      els.scrub.style.width = (t / SHORT.duration * 100).toFixed(1) + '%';
      [...els.list.children].forEach(li =>
        li.classList.toggle('active', li.dataset.id === scene.id));
    },
    onEnd() {
      if (recording) finishRecording();
      else setIdle('Done. Press Play to watch again, or Record & Export to save the video.');
      els.play.innerHTML = '&#9654; Play';
    }
  });

  function setIdle(msg) { els.status.textContent = msg; }

  // ---- play / restart ------------------------------------------------------
  els.play.addEventListener('click', () => {
    if (Engine.playing) {
      Engine.stop();
      els.play.innerHTML = '&#9654; Play';
      setIdle('Paused.');
      return;
    }
    if (Engine.clock >= SHORT.duration) Engine.restart();
    AudioEngine.setMuted(els.mute.checked);
    Engine.play({ audio: true, withVoiceover: true });
    els.play.innerHTML = '&#10073;&#10073; Pause';
    setIdle('Playing preview...');
  });

  els.restart.addEventListener('click', () => {
    Engine.restart();
    els.play.innerHTML = '&#9654; Play';
    setIdle('Reset to start.');
  });

  els.mute.addEventListener('change', () => {
    AudioEngine.setMuted(els.mute.checked);
  });

  // ---- voiceover loading ---------------------------------------------------
  els.voice.addEventListener('change', e => {
    const file = e.target.files[0];
    if (!file) return;
    setIdle('Decoding voiceover...');
    AudioEngine.loadVoiceover(file)
      .then(dur => {
        const delta = (dur - SHORT.duration);
        setIdle(`Voiceover loaded (${dur.toFixed(1)}s). Visuals run ${SHORT.duration}s. ` +
          (Math.abs(delta) > 1.5
            ? `Tip: trim/pad your VO to ~${SHORT.duration}s for tightest sync.`
            : 'Timing is a good match \u2014 hit Record & Export.'));
      })
      .catch(() => setIdle('Could not decode that audio file. Try MP3/WAV/M4A.'));
  });

  // ---- record & export -----------------------------------------------------
  let recorder = null, chunks = [];

  function pickMime() {
    const cands = [
      'video/webm;codecs=vp9,opus',
      'video/webm;codecs=vp8,opus',
      'video/webm'
    ];
    return cands.find(c => window.MediaRecorder && MediaRecorder.isTypeSupported(c)) || 'video/webm';
  }

  els.record.addEventListener('click', () => {
    if (recording) return;
    if (!window.MediaRecorder) {
      setIdle('MediaRecorder not supported in this browser. Use Chrome/Edge to export.');
      return;
    }
    startRecording();
  });

  function startRecording() {
    Engine.restart();
    AudioEngine.init();
    AudioEngine.setMuted(false); // must hear/mix audio into the recording track

    // video track from canvas
    const fps = SHORT.fps;
    const vStream = canvas.captureStream(fps);
    // audio track from the master mix (sfx + music + voiceover)
    const aTrack = AudioEngine.getStreamTrack();
    const tracks = [...vStream.getVideoTracks()];
    if (aTrack) tracks.push(aTrack);
    const mixed = new MediaStream(tracks);

    chunks = [];
    const mime = pickMime();
    recorder = new MediaRecorder(mixed, { mimeType: mime, videoBitsPerSecond: 12_000_000 });
    recorder.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
    recorder.onstop = downloadRecording;

    recording = true;
    els.record.classList.add('active');
    els.recDot.hidden = false;
    els.play.innerHTML = '&#10073;&#10073; Pause';
    setIdle('Recording the full edit in real time (~' + SHORT.duration + 's). Please keep this tab focused...');

    recorder.start(100);
    // start playback with audio + voiceover, synced to the recorder
    Engine.play({ audio: true, withVoiceover: true });
  }

  function finishRecording() {
    if (recorder && recorder.state !== 'inactive') {
      // small tail so the last frame/audio is captured
      setTimeout(() => { try { recorder.stop(); } catch (e) {} }, 250);
    }
  }

  function downloadRecording() {
    recording = false;
    els.record.classList.remove('active');
    els.recDot.hidden = true;
    const blob = new Blob(chunks, { type: 'video/webm' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `yt-studio-addict-short_${SHORT.W}x${SHORT.H}.webm`;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 1000);
    const mb = (blob.size / 1048576).toFixed(1);
    setIdle(`Exported ${mb} MB .webm \u2705  To get MP4: ffmpeg -i <file>.webm -c:v libx264 -pix_fmt yuv420p out.mp4`);
  }

  setIdle('Ready. Press Play to preview, or Record & Export to save a video file.');
})();
