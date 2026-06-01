/* Headless validation of the timeline data model (no browser needed). */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const sandbox = { window: {}, Math, console };
vm.createContext(sandbox);
const code = fs.readFileSync(path.join(__dirname, '..', 'js', 'captions.js'), 'utf8');
vm.runInContext(code, sandbox);
const SHORT = sandbox.window.SHORT;

let errors = 0;
const fail = m => { console.log('  \u2717 ' + m); errors++; };
const ok = m => console.log('  \u2713 ' + m);

// 1. scenes contiguous, no gaps/overlaps
const s = SHORT.scenes;
for (let i = 0; i < s.length; i++) {
  if (i > 0 && Math.abs(s[i].t0 - s[i - 1].t1) > 1e-6)
    fail(`gap/overlap between ${s[i-1].id} (ends ${s[i-1].t1}) and ${s[i].id} (starts ${s[i].t0})`);
  if (s[i].t1 <= s[i].t0) fail(`scene ${s[i].id} has non-positive duration`);
}
if (Math.abs(s[s.length - 1].t1 - SHORT.duration) > 1e-6)
  fail(`last scene ends at ${s[s.length-1].t1} but duration is ${SHORT.duration}`);
else ok(`scenes contiguous and end exactly at duration ${SHORT.duration}s`);

// 2. duration in the required 30-35s window
if (SHORT.duration < 30 || SHORT.duration > 35) fail(`duration ${SHORT.duration}s outside 30-35s`);
else ok(`duration ${SHORT.duration}s within required 30-35s window`);

// 3. captions inside their scene bounds and ordered
let capCount = 0;
for (const sc of s) {
  let prev = -1;
  for (const c of (sc.captions || [])) {
    capCount++;
    if (c.t0 < sc.t0 - 1e-6 || c.t1 > sc.t1 + 1e-6)
      fail(`caption [${c.t0},${c.t1}] outside scene ${sc.id} [${sc.t0},${sc.t1}]`);
    if (c.t1 <= c.t0) fail(`caption in ${sc.id} non-positive duration`);
    if (c.t0 < prev - 1e-6) fail(`caption order issue in ${sc.id}`);
    prev = c.t1;
  }
}
ok(`${capCount} caption beats validated within scene bounds`);

// 4. audio cues ordered and within duration
let prevT = -1;
for (const cue of SHORT.audioCues) {
  if (cue.t < prevT - 1e-6) fail(`audio cue out of order at ${cue.t}`);
  if (cue.t > SHORT.duration + 1e-6) fail(`audio cue ${cue.type} at ${cue.t} beyond duration`);
  prevT = cue.t;
}
ok(`${SHORT.audioCues.length} audio cues ordered and within duration`);

// 5. every scene has a known type + headline
const known = ['hook','quit','luck','save','addict','top2','analyse','wait24','algorithm','panic','rule','cta'];
for (const sc of s) {
  if (!known.includes(sc.type)) fail(`unknown scene type ${sc.type}`);
  if (!sc.headline || !sc.headline.length) fail(`scene ${sc.id} missing headline`);
}
ok('all scenes have known type + headline');

// 6. required highlight keywords appear somewhere in captions/headlines/kinetic
const must = ['STOP','90%','QUIT','DATA','ADDICT','2','24','HOURS','ALGORITHM','UPLOAD','FORGET','IMPROVE','SUBSCRIBE'];
const blob = JSON.stringify(s).toUpperCase();
const missing = must.filter(w => !blob.includes(w.toUpperCase()));
if (missing.length) fail(`missing highlight keywords: ${missing.join(', ')}`);
else ok('all required highlight keywords present in the edit');

// 7. sceneAt / captionAt sampling sanity at 30fps
let sampleErr = 0;
for (let t = 0; t < SHORT.duration; t += 1 / 30) {
  const sc = SHORT.sceneAt(t);
  if (!sc) sampleErr++;
}
if (sampleErr) fail(`${sampleErr} frames had no scene`); else ok('sceneAt() resolves a scene for every frame');

console.log('\n' + (errors ? `FAILED with ${errors} error(s)` : 'ALL TIMELINE CHECKS PASSED'));
process.exit(errors ? 1 : 0);
