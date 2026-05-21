/* ════════════════════════════════════════════════════════
   Defiant Words — Interactive Poster
   Letter-level physics on body text only (brown 44pt).
   All animation constants are ~10x slower than friction5 spec
   for a graceful, dream-like response.
════════════════════════════════════════════════════════ */

/* ─── Physics constants (slowed ~10x from friction5 defaults) ─── */
const MAX_SC      = 2.0;     // target scale of a hovered word
const GROW_E      = 0.005;   // ease-in toward MAX_SC  (was 0.055)
const SHRINK_E    = 0.005;   // ease-out back to 1     (was 0.08)
const SPRING      = 0.065;   // restoring force toward rest (was 0.065)
const DAMP        = 0.90;    // per-frame velocity decay   (was 0.80)
const WORD_REP_K  = 500;    // strength of active-word push (was 5000)
const WORD_REP_R  = 380;     // active-word push radius
const CUR_K       = 100;     // strength of cursor push     (was 2000)
const CUR_R       = 140;     // cursor push radius
const MAX_V       = 20;       // velocity clamp             (was 28)
const MAX_D       = 500;     // displacement clamp

/* ─── State ─── */
const LETTERS = [];
const WORDS   = [];
let activeWordIdx = -1;
let mx = 0, my = 0;
const poster = document.getElementById('poster');
let SS = 1;  /* poster-to-viewport scale */

/* ─── Stage scaling ─── */
function fit() {
  SS = Math.min(innerWidth / 1080, innerHeight / 1920);
  poster.style.transform = `translate(-50%,-50%) scale(${SS})`;
}
window.addEventListener('resize', fit);
fit();

/* ─── Phase 1: build letter spans from pre-split word data ─── */
const P1_WORDS = [["To", "reside", "in", "a", "land", "where", "one", "was", "not", "born", "and", "bred", "means", "that", "deciphering", "a", "non-native", "text", "demands", "absolute", "cognitive", "devotion.", "It", "is", "a", "solitary", "marathon", "for", "the", "gaze:", "first", "absorbing", "the", "phonetic", "sounds,", "and", "then", "recalling", "the", "definitions", "ingrained", "in", "one\u2019s", "mother", "tongue.", "Should", "the", "slightest", "distraction", "infiltrate", "this", "concentration,","the", "sequence", "halts", "abruptly.", "No", "longer", "able", "to", "internalize", "the", "significance,", "one\u2019s", "vision", "freezes", "upon", "the", "very", "expression", "where", "the", "eyes", "chanced", "to", "rest.", "Even", "upon", "re-perusal,", "the", "mind", "remains", "stranded", "on", "that", "identical", "term", "until", "mental", "clarity", "is", "restored."]];
const P2_WORDS = [["It", "becomes", "a", "defiant", "entity,", "slipping", "from", "sight", "despite", "earnest", "attempts", "to", "comprehend", "it.", "It", "drives", "itself", "like", "a", "stake", "into", "the", "textual", "current.", "Ultimately,", "only", "that", "lone", "token", "remains,", "while", "all", "surrounding", "nuance", "evaporates."]];

function buildBlock(container, wordLines, cssClass) {
  wordLines.forEach((words, lineIdx) => {
    if (lineIdx > 0) container.appendChild(document.createElement('br'));
    words.forEach((word, wi) => {
      if (!word) return;
      const wIdx = WORDS.length;
      const lIdxs = [];
      for (let ci = 0; ci < word.length; ci++) {
        const el = document.createElement('span');
        el.className = cssClass;
        el.textContent = word[ci];
        container.appendChild(el);
        lIdxs.push(LETTERS.length);
        LETTERS.push({
          el, wordIdx: wIdx, blockEl: container,
          rx: 0, ry: 0, rw: 0, rh: 0,
          restSCx: 0, restSCy: 0,
          dx: 0, dy: 0, vx: 0, vy: 0,
          scale: 1, curSCx: 0, curSCy: 0
        });
      }
      if (lIdxs.length) {
        WORDS.push({
          letterIdxs: lIdxs, blockEl: container,
          restSCx: 0, restSCy: 0, restW: 0, restH: 0, scale: 1
        });
      }
      if (wi < words.length - 1) container.appendChild(document.createTextNode(' '));
    });
  });
}

buildBlock(document.getElementById('p1'), P1_WORDS, 'ltr-body');
buildBlock(document.getElementById('p2'), P2_WORDS, 'ltr-body');

/* ─── Phase 2: measure layout, fit title, switch to absolute, start loop ─── */
document.fonts.ready.then(() =>
  requestAnimationFrame(() => requestAnimationFrame(measure))
);

function measure() {
  /* Fit title to container width using horizontal scale.
     Shadow layer is also offset downward to create a drop-blur effect. */
  const tw = document.querySelector('.title-wrap');
  const tm = document.getElementById('tm');
  const tg = document.getElementById('tg');
const sx = Math.min(1, tw.offsetWidth / Math.max(tm.offsetWidth, 1));
  const SHADOW_OFFSET = 14;
  tm.style.transform = `scaleX(${sx})`;
  tg.style.transform = `translateY(${SHADOW_OFFSET}px) scaleX(${sx})`;

  const sr   = poster.getBoundingClientRect();
  const p1El = document.getElementById('p1');
  const p2El = document.getElementById('p2');

  /* Position p2 directly below p1 using measured height.
     P1_TOP is read from the actual rendered position of #p1 so it stays correct
     regardless of what top value is set in the HTML.
     getBoundingClientRect forces layout reflow so p2 positions update immediately. */
  const P1_TOP = (p1El.getBoundingClientRect().top - sr.top) / SS;
  const p1H = p1El.getBoundingClientRect().height / SS;
  p2El.style.top = (P1_TOP + p1H) + 'px';

  /* Container heights captured for restoration after innerHTML='' */
  const blockH = {
    p1: p1H,
    p2: p2El.getBoundingClientRect().height / SS
  };

  /* Measure every letter's position in current flow layout */
  LETTERS.forEach(l => {
    const br = l.blockEl.getBoundingClientRect();
    const lr = l.el.getBoundingClientRect();
    l.rx = (lr.left - br.left) / SS;
    l.ry = (lr.top  - br.top)  / SS;
    l.rw = lr.width  / SS;
    l.rh = lr.height / SS;
    l.restSCx = (br.left - sr.left) / SS + l.rx + l.rw * 0.5;
    l.restSCy = (br.top  - sr.top)  / SS + l.ry + l.rh * 0.5;
    l.curSCx = l.restSCx;
    l.curSCy = l.restSCy;
  });

  /* Compute bounding box of each word — used for hover detection and bbox repulsion */
  WORDS.forEach(w => {
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    w.letterIdxs.forEach(li => {
      const l = LETTERS[li];
      x0 = Math.min(x0, l.restSCx - l.rw * 0.5);
      y0 = Math.min(y0, l.restSCy - l.rh * 0.5);
      x1 = Math.max(x1, l.restSCx + l.rw * 0.5);
      y1 = Math.max(y1, l.restSCy + l.rh * 0.5);
    });
    w.restSCx = (x0 + x1) * 0.5;
    w.restSCy = (y0 + y1) * 0.5;
    w.restW   = x1 - x0;
    w.restH   = y1 - y0;
  });

  /* Reposition static footer elements based on where the body text actually ends */
  //const ftTop = Math.max(P1_TOP + p1H + blockH.p2 + 32, 1510);
  const ftTop = P1_TOP + p1H + blockH.p2;

  /* Footer offsets match the actual CSS:
     .mono-big  line-height:60px × 2 lines = 120px  +8px gap = f-ct at +128
     .mono-mid  line-height:46px × 2 lines =  92px  +8px gap = f-ws at +228 */
  document.getElementById('f-dc').style.top   = (ftTop - 40) + 'px';
  document.getElementById('f-dc2').style.top   = (ftTop +230) + 'px';
  document.getElementById('f-ct').style.top   = (ftTop + 100) + 'px';
  document.getElementById('f-ws').style.top   = (ftTop + 290) + 'px';
  document.getElementById('f-desc').style.top = (ftTop  -40) + 'px';

  /* Switch p1/p2 containers from flow to absolute letter layout.
     Critical: KEEP position:absolute. Do NOT override to relative. */
  [p1El, p2El].forEach(el => {
    el.innerHTML = '';
    el.style.height   = (blockH[el.id] || 200) + 'px';
    el.style.overflow = 'visible';
  });

  /* Re-attach each letter span as absolutely positioned within its container */
  LETTERS.forEach(l => {
    Object.assign(l.el.style, {
      position:        'absolute',
      left:            l.rx + 'px',
      top:             l.ry + 'px',
      whiteSpace:      'nowrap',
      transformOrigin: '50% 50%',
      willChange:      'transform'
    });
    l.blockEl.appendChild(l.el);
  });

  requestAnimationFrame(loop);
}

/* ─── Mouse: detect hovered word by bounding box containment ─── */
document.addEventListener('mousemove', e => {
  const sr = poster.getBoundingClientRect();
  mx = (e.clientX - sr.left) / SS;
  my = (e.clientY - sr.top)  / SS;

  let best = -1, bestD = Infinity;
  const PAD = 5;
  for (let wi = 0; wi < WORDS.length; wi++) {
    const w = WORDS[wi];
    if (Math.abs(mx - w.restSCx) <= w.restW * 0.5 + PAD &&
        Math.abs(my - w.restSCy) <= w.restH * 0.5 + PAD) {
      const d = Math.hypot(mx - w.restSCx, my - w.restSCy);
      if (d < bestD) { bestD = d; best = wi; }
    }
  }
  activeWordIdx = best;
});
document.addEventListener('mouseleave', () => { activeWordIdx = -1; });

/* ─── Physics loop ─── */
const fax = new Float32Array(Math.max(LETTERS.length, 1));
const fay = new Float32Array(Math.max(LETTERS.length, 1));

function loop() {
  requestAnimationFrame(loop);
  const aw = activeWordIdx >= 0 ? WORDS[activeWordIdx] : null;

  /* Ease active word scale upward, all others back to 1 */
  if (aw) aw.scale += (MAX_SC - aw.scale) * GROW_E;
  WORDS.forEach(w => {
    if (w !== aw) {
      w.scale = w.scale > 1.001 ? w.scale + (1 - w.scale) * SHRINK_E : 1;
    }
  });

  const awS  = aw ? aw.scale : 1;
  const awCX = aw ? aw.restSCx : -9999;
  const awCY = aw ? aw.restSCy : -9999;
  const awSF = aw ? (awS - 1) / (MAX_SC - 1) : 0;
  const awHW = aw ? aw.restW * awS * 0.5 : 0;
  const awHH = aw ? aw.restH * awS * 0.5 : 0;

  /* Active-word letters: scale analytically from word center (no physics) */
  if (aw) {
    aw.letterIdxs.forEach(li => {
      const l = LETTERS[li];
      l.dx = (l.restSCx - awCX) * (awS - 1);
      l.dy = (l.restSCy - awCY) * (awS - 1);
      l.vx = 0; l.vy = 0;
      l.scale  = awS;
      l.curSCx = l.restSCx + l.dx;
      l.curSCy = l.restSCy + l.dy;
    });
  }

  /* Inactive letters: update current stage positions */
  for (let i = 0; i < LETTERS.length; i++) {
    const l = LETTERS[i];
    if (aw && WORDS[l.wordIdx] === aw) continue;
    l.curSCx = l.restSCx + l.dx;
    l.curSCy = l.restSCy + l.dy;
  }

  /* Accumulate forces: spring to rest + active-word bbox repulsion + cursor repulsion */
  fax.fill(0); fay.fill(0);
  for (let i = 0; i < LETTERS.length; i++) {
    const l = LETTERS[i];
    if (aw && WORDS[l.wordIdx] === aw) continue;
    const cx = l.curSCx, cy = l.curSCy;

    fax[i] -= SPRING * l.dx;
    fay[i] -= SPRING * l.dy;

    if (awSF > 0) {
      const nx = Math.max(awCX - awHW, Math.min(awCX + awHW, cx));
      const ny = Math.max(awCY - awHH, Math.min(awCY + awHH, cy));
      const rdx = cx - nx, rdy = cy - ny;
      const d = Math.hypot(rdx, rdy);
      if (d > 0 && d < WORD_REP_R) {
        const t = 1 - d / WORD_REP_R;
        const f = awSF * WORD_REP_K * t * t / Math.max(20, d);
        fax[i] += rdx / d * f;
        fay[i] += rdy / d * f;
      }
    }

    const cdx = cx - mx, cdy = cy - my;
    const cd2 = cdx * cdx + cdy * cdy;
    if (cd2 < CUR_R * CUR_R && cd2 > 0.01) {
      const cd = Math.sqrt(cd2);
      const t = 1 - cd / CUR_R;
      const f = CUR_K * t * t / Math.max(16, cd);
      fax[i] += cdx / cd * f;
      fay[i] += cdy / cd * f;
    }
  }

  /* Integrate velocities, clamp, update positions, write DOM transform */
  for (let i = 0; i < LETTERS.length; i++) {
    const l = LETTERS[i];
    const isActive = aw && WORDS[l.wordIdx] === aw;
    if (!isActive) {
      l.scale = l.scale > 1.001 ? l.scale + (1 - l.scale) * SHRINK_E : 1;
      l.vx = (l.vx + fax[i]) * DAMP;
      l.vy = (l.vy + fay[i]) * DAMP;
      const spd2 = l.vx * l.vx + l.vy * l.vy;
      if (spd2 > MAX_V * MAX_V) {
        const inv = MAX_V / Math.sqrt(spd2);
        l.vx *= inv; l.vy *= inv;
      }
      l.dx += l.vx;
      l.dy += l.vy;
      const disp2 = l.dx * l.dx + l.dy * l.dy;
      if (disp2 > MAX_D * MAX_D) {
        const inv = MAX_D / Math.sqrt(disp2);
        l.dx *= inv; l.dy *= inv; l.vx *= inv; l.vy *= inv;
      }
    }
    l.el.style.transform =
      `translate(${l.dx.toFixed(2)}px,${l.dy.toFixed(2)}px) scale(${l.scale.toFixed(3)})`;
  }
}
