/* ============================================================================
 * captions.js  —  The timeline / sync backbone of the Short.
 *
 * Everything is keyed to one master clock (seconds). The engine reads SHORT
 * to decide which scene to draw, which caption beat to pop, and which audio
 * cue to fire. Edit timings here and the whole edit re-syncs.
 *
 * Caption beats use Hormozi style: 1–4 words pop at a time, keywords colored.
 *   hl: null = white, 'y' = yellow highlight, 'r' = red highlight
 * ==========================================================================*/

// Small helper so caption lines read cleanly below.
function L(t0, t1, ...words) {
  // each word is [text, hl?]  -> {text, hl}
  return {
    t0, t1,
    words: words.map(w => Array.isArray(w) ? { text: w[0], hl: w[1] || null }
                                            : { text: w, hl: null })
  };
}

const SHORT = {
  W: 1080,
  H: 1920,
  fps: 30,
  duration: 33.6,

  // Keyword list (for reference / auto-highlighting fallback)
  highlightWords: ['STOP','90%','QUIT','DATA','ADDICT','2','24','HOURS',
                   'ALGORITHM','UPLOAD','FORGET','IMPROVE','SUBSCRIBE'],

  // ---- SCENES -------------------------------------------------------------
  // type drives which renderer in scenes.js is used.
  scenes: [
    {
      id: 'hook', type: 'hook', t0: 0.0, t1: 3.2,
      headline: ['STOP CHECKING', 'YT STUDIO!'],
      captions: [
        L(0.05, 0.70, ['AGAR','y'], 'TUM'),
        L(0.70, 1.35, 'VIDEO', 'DAALNE', 'KE'),
        L(1.35, 1.95, ['5 MIN','y'], 'BAAD'),
        L(1.95, 3.15, ['YT STUDIO','r'], 'CHECK?')
      ]
    },
    {
      id: 'quit', type: 'quit', t0: 3.2, t1: 5.5,
      headline: ['90% CREATORS', 'QUIT HERE'],
      captions: [
        L(3.25, 3.85, 'ISS','AADAT','KO'),
        L(3.85, 4.55, ['CHODO','r']),
        L(4.55, 5.45, 'VARNA', ['90%','y'])
      ]
    },
    {
      id: 'luck', type: 'luck', t0: 5.5, t1: 7.7,
      headline: ['YOUTUBE', '\u2260 LUCK'],
      captions: [
        L(5.55, 6.35, 'YOUTUBE', ['QUIT','r']),
        L(6.35, 7.00, 'PHIR','KEHTE','HO'),
        L(7.00, 7.65, 'YOUTUBE', '=', ['LUCK?','y'])
      ]
    },
    {
      id: 'save', type: 'save', t0: 7.7, t1: 10.1,
      headline: ['SAVE THIS', 'BEFORE YOU FORGET'],
      captions: [
        L(7.75, 8.40, ['HAANJI','y'], 'MITRO'),
        L(8.40, 9.00, 'ISS','REEL','KO'),
        L(9.00, 9.70, ['SAVE','y'], 'KARLO'),
        L(9.70, 10.05, 'VARNA','PACHTAOGE')
      ]
    },
    {
      id: 'addict', type: 'addict', t0: 10.1, t1: 13.7,
      headline: ['DATA', 'ADDICT'],
      captions: [
        L(10.15, 10.85, 'BAAR','BAAR'),
        L(10.85, 11.70, ['YT STUDIO','r'], 'CHECK'),
        L(11.70, 12.45, 'TUMHE','CREATOR','NAHI'),
        L(12.45, 13.65, ['DATA','r'], ['ADDICT','r'])
      ]
    },
    {
      id: 'top2', type: 'top2', t0: 13.7, t1: 16.5,
      headline: ['TOP CREATORS', 'CHECK ONLY'],
      captions: [
        L(13.75, 14.55, 'BADE','BADE','CREATORS'),
        L(14.55, 15.15, 'DIN','MEIN','SIRF'),
        L(15.15, 16.45, ['2','y'], ['BAAR','y'], 'CHECK')
      ]
    },
    {
      id: 'analyse', type: 'analyse', t0: 16.5, t1: 18.7,
      headline: ['ANALYSE,', "DON'T OBSESS"],
      captions: [
        L(16.55, 17.15, 'WOH','BHI','SIRF'),
        L(17.15, 17.85, ['WEAK','y'], ['POINTS','y']),
        L(17.85, 18.65, 'ANALYSE','KARNE')
      ]
    },
    {
      id: 'wait24', type: 'wait24', t0: 18.7, t1: 21.5,
      headline: ['WAIT', '24 HOURS'],
      captions: [
        L(18.75, 19.45, 'VIDEO','DAALNE','KE'),
        L(19.45, 20.45, ['24','y'], ['HOURS','y'], 'TAK'),
        L(20.45, 21.45, 'MAT','OPEN','KARO')
      ]
    },
    {
      id: 'algorithm', type: 'algorithm', t0: 21.5, t1: 24.3,
      headline: ['ALGORITHM', 'IS TESTING'],
      captions: [
        L(21.55, 22.25, ['ALGORITHM','y'], 'KO'),
        L(22.25, 22.95, 'TIME','CHAHIYE'),
        L(22.95, 24.25, ['AUDIENCE','y'], 'TEST')
      ]
    },
    {
      id: 'panic', type: 'panic', t0: 24.3, t1: 26.5,
      headline: ["DON'T", 'PANIC'],
      captions: [
        L(24.35, 25.20, 'AUR','AAP','PEHLE','HI'),
        L(25.20, 26.45, ['STRESS','r'], 'HO','JAATE','HO')
      ]
    },
    {
      id: 'rule', type: 'rule', t0: 26.5, t1: 31.1,
      headline: ['THE RULE'],
      // kinetic words handled specially by the 'rule' renderer
      kinetic: [
        { word: 'UPLOAD',  t0: 27.40, t1: 28.55, color: '#ffffff' },
        { word: 'FORGET',  t0: 28.55, t1: 29.70, color: '#ffd400' },
        { word: 'IMPROVE', t0: 29.70, t1: 31.05, color: '#1ed760' }
      ],
      captions: [
        L(26.55, 27.40, 'YEH','RULE', ['YAAD','y'], 'RAKHO')
      ]
    },
    {
      id: 'cta', type: 'cta', t0: 31.1, t1: 33.6,
      headline: ['SUBSCRIBE', 'OR ELSE \uD83D\uDE06'],
      captions: [
        L(31.15, 32.10, ['SUBSCRIBE','r'], 'KAR','DO'),
        L(32.10, 32.85, 'WARNA','ALGORITHM'),
        L(32.85, 33.55, ['NARAZ','y'], 'HO','JAYEGA')
      ]
    }
  ],

  // ---- DISCRETE AUDIO CUES ------------------------------------------------
  // type maps to a synth in audio.js. Fired once when the clock crosses t.
  audioCues: [
    { t: 0.00, type: 'impact'  },
    { t: 0.35, type: 'tick'    },
    { t: 0.70, type: 'tick'    },
    { t: 1.35, type: 'tick'    },
    { t: 1.95, type: 'whoosh'  },
    { t: 3.20, type: 'bass'    },
    { t: 3.85, type: 'glitch'  },
    { t: 4.55, type: 'impact'  },
    { t: 5.50, type: 'whoosh'  },
    { t: 6.35, type: 'impact'  },
    { t: 7.70, type: 'ding'    },  // SAVE bounce
    { t: 9.00, type: 'pop'     },
    { t: 10.10, type: 'glitch' },
    { t: 11.70, type: 'glitch' },
    { t: 12.45, type: 'impact' },  // DATA ADDICT
    { t: 13.70, type: 'whoosh' },
    { t: 15.15, type: 'impact' },  // giant 2
    { t: 16.50, type: 'whoosh' },
    { t: 17.15, type: 'pop'    },
    { t: 18.70, type: 'riser'  },  // cinematic rise into the rule build-up
    { t: 19.45, type: 'impact' },  // 24 HOURS
    { t: 21.50, type: 'glitch' },
    { t: 21.55, type: 'digital'},
    { t: 24.30, type: 'heartbeatStart' },
    { t: 26.45, type: 'heartbeatStop'  },
    { t: 26.50, type: 'riser'  },  // build into kinetic typography
    { t: 27.40, type: 'impact' },  // UPLOAD
    { t: 28.55, type: 'impact' },  // FORGET
    { t: 29.70, type: 'impact' },  // IMPROVE
    { t: 31.05, type: 'whoosh' },
    { t: 31.10, type: 'ding'   },  // CTA
    { t: 31.15, type: 'impact' }   // SUBSCRIBE
  ]
};

// Returns the scene active at time t (seconds).
SHORT.sceneAt = function (t) {
  const s = this.scenes;
  for (let i = 0; i < s.length; i++) {
    if (t >= s[i].t0 && t < s[i].t1) return s[i];
  }
  return t < s[0].t0 ? s[0] : s[s.length - 1];
};

// Returns the caption beat active at time t for a given scene (or null).
SHORT.captionAt = function (scene, t) {
  if (!scene || !scene.captions) return null;
  for (const c of scene.captions) {
    if (t >= c.t0 && t < c.t1) return c;
  }
  return null;
};

if (typeof window !== 'undefined') window.SHORT = SHORT;
