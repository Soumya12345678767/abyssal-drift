/* =====================================================================
   Abyssal Drift — audio.js
   ---------------------------------------------------------------------
   A self-contained WebAudio soundtrack + SFX layer for the game.

   It is deliberately non-invasive: instead of editing game.js, it watches
   the HUD text nodes the engine already updates (air, hull, pearls, toast)
   and the overlay panel, and triggers sounds from those. Drop it in with a
   single <script> tag after game.js.

   Everything is synthesised at runtime — no audio files, no build step.
   Press M (or the little button, bottom-right) to mute.
   ===================================================================== */

(() => {
  'use strict';

  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;

  /* ------------------------------ state ------------------------------ */

  let ctx = null;
  let master = null;
  let musicBus = null;
  let sfxBus = null;
  let noiseBuf = null;

  let muted = false;
  let alive = false;        // ambience graph is running
  let melodyTimer = null;
  let alarmTimer = null;
  let bubbleTimer = null;
  let pearlCombo = 0;
  let lastPearlAt = 0;
  let lastBurstAt = 0;

  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
  const rand = (a, b) => a + Math.random() * (b - a);
  const pick = (arr) => arr[(Math.random() * arr.length) | 0];
  const $ = (id) => document.getElementById(id);

  // A-minor pentatonic across a couple of octaves — calm, never sour.
  const SCALE = [110, 130.81, 146.83, 164.81, 196, 220, 261.63, 293.66, 329.63, 392, 440];

  /* --------------------------- tiny helpers -------------------------- */

  function makeNoiseBuffer() {
    const len = Math.floor(ctx.sampleRate * 2);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }

  function ensure() {
    if (ctx) return true;
    try {
      ctx = new AC();
    } catch (err) {
      return false;
    }
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.9;
    master.connect(ctx.destination);

    musicBus = ctx.createGain();
    musicBus.gain.value = 0.55;
    musicBus.connect(master);

    sfxBus = ctx.createGain();
    sfxBus.gain.value = 0.85;
    sfxBus.connect(master);

    noiseBuf = makeNoiseBuffer();
    return true;
  }

  /* ----------------------------- voices ------------------------------ */

  // Simple pitched blip with an exponential envelope.
  function tone(opts) {
    if (!ctx) return;
    const { freq, end, type = 'sine', dur = 0.2, vol = 0.2, at = 0 } = opts;
    const t = ctx.currentTime + at;

    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, end == null ? freq : end), t + dur);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.025, dur * 0.25));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    osc.connect(g).connect(sfxBus);
    osc.start(t);
    osc.stop(t + dur + 0.06);
  }

  // Filtered noise sweep — whooshes, thuds, splashes.
  function noise(opts) {
    if (!ctx) return;
    const { dur = 0.3, f0 = 900, f1 = 250, q = 1.2, vol = 0.16, type = 'bandpass', at = 0 } = opts;
    const t = ctx.currentTime + at;

    const src = ctx.createBufferSource();
    src.buffer = noiseBuf;
    src.loop = true;

    const filt = ctx.createBiquadFilter();
    filt.type = type;
    filt.Q.value = q;
    filt.frequency.setValueAtTime(f0, t);
    filt.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t + dur);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.025);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    src.connect(filt).connect(g).connect(sfxBus);
    src.start(t);
    src.stop(t + dur + 0.06);
  }

  // One soft pad note for the generative bed.
  function padNote(freq, when, dur, vol) {
    if (!ctx) return;
    const o1 = ctx.createOscillator();
    o1.type = 'sine';
    o1.frequency.value = freq;

    const o2 = ctx.createOscillator();
    o2.type = 'triangle';
    o2.frequency.value = freq * 2.004;

    const mix = ctx.createGain();
    mix.gain.value = 0.28;
    o2.connect(mix);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, when);
    g.gain.exponentialRampToValueAtTime(vol, when + dur * 0.35);
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1100;
    lp.Q.value = 0.4;

    o1.connect(g);
    mix.connect(g);
    g.connect(lp).connect(musicBus);

    o1.start(when);
    o2.start(when);
    o1.stop(when + dur + 0.1);
    o2.stop(when + dur + 0.1);
  }

  /* ---------------------------- ambience ----------------------------- */

  function startAmbience() {
    if (alive || !ctx) return;
    alive = true;
    const t = ctx.currentTime;

    // 1 · Water bed — looping filtered noise that slowly breathes.
    const bed = ctx.createBufferSource();
    bed.buffer = noiseBuf;
    bed.loop = true;

    const bedFilter = ctx.createBiquadFilter();
    bedFilter.type = 'lowpass';
    bedFilter.frequency.value = 420;
    bedFilter.Q.value = 0.6;

    const bedGain = ctx.createGain();
    bedGain.gain.setValueAtTime(0, t);
    bedGain.gain.linearRampToValueAtTime(0.10, t + 3);

    bed.connect(bedFilter).connect(bedGain).connect(musicBus);
    bed.start(t);

    const bedLfo = ctx.createOscillator();
    bedLfo.frequency.value = 0.07;
    const bedLfoGain = ctx.createGain();
    bedLfoGain.gain.value = 0.035;
    bedLfo.connect(bedLfoGain).connect(bedGain.gain);
    bedLfo.start(t);

    // 2 · Deep drone — two detuned sines plus a faint fifth.
    const droneGain = ctx.createGain();
    droneGain.gain.setValueAtTime(0, t);
    droneGain.gain.linearRampToValueAtTime(0.075, t + 4);

    const droneFilter = ctx.createBiquadFilter();
    droneFilter.type = 'lowpass';
    droneFilter.frequency.value = 170;

    droneGain.connect(droneFilter).connect(musicBus);

    [
      [55, 'sine', 0.55],
      [55.4, 'sine', 0.55],
      [82.5, 'triangle', 0.2],
    ].forEach(([f, type, v]) => {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = f;
      const g = ctx.createGain();
      g.gain.value = v;
      o.connect(g).connect(droneGain);
      o.start(t);
    });

    // 3 · Slow, sparse melodic shimmer.
    scheduleNotes();

    // 4 · Occasional stray bubbles while you're actually diving.
    if (!bubbleTimer) {
      bubbleTimer = setInterval(() => {
        if (isPlaying() && !muted && ctx && ctx.state === 'running') sfxBubble(0.035);
      }, 4200);
    }
  }

  function scheduleNotes() {
    if (!alive || !ctx) return;
    const t = ctx.currentTime + 0.05;
    const f = pick(SCALE) * (Math.random() < 0.35 ? 2 : 1);
    padNote(f, t, rand(2.6, 4.4), rand(0.05, 0.11));
    if (Math.random() < 0.45) padNote(f * 1.5, t + rand(0.3, 0.9), rand(1.6, 3), 0.06);
    melodyTimer = setTimeout(scheduleNotes, rand(2600, 5200));
  }

  function duck(on) {
    if (!ctx || !musicBus) return;
    musicBus.gain.setTargetAtTime(on ? 0.2 : 0.55, ctx.currentTime, 0.35);
  }

  /* ------------------------------ SFX -------------------------------- */

  function sfxPearl() {
    const now = performance.now();
    pearlCombo = now - lastPearlAt < 2500 ? Math.min(pearlCombo + 1, 11) : 0;
    lastPearlAt = now;

    const semis = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21][pearlCombo % 10];
    const base = 880 * Math.pow(2, semis / 12);

    tone({ freq: base, dur: 0.4, vol: 0.16 });
    tone({ freq: base * 1.5, dur: 0.55, vol: 0.08 });
    tone({ freq: base * 2, dur: 0.22, vol: 0.05, type: 'triangle' });
    noise({ dur: 0.25, f0: 2600, f1: 1200, q: 2, vol: 0.05 });
  }

  function sfxHurt() {
    tone({ freq: 210, end: 68, dur: 0.42, vol: 0.28, type: 'sawtooth' });
    noise({ dur: 0.38, f0: 620, f1: 110, q: 0.8, vol: 0.22, type: 'lowpass' });
  }

  function sfxBurst() {
    const now = performance.now();
    if (now - lastBurstAt < 450) return;
    lastBurstAt = now;
    noise({ dur: 0.42, f0: 260, f1: 1800, q: 1.4, vol: 0.11 });
    tone({ freq: 170, end: 430, dur: 0.4, vol: 0.07 });
  }

  function sfxBubble(vol) {
    const v = vol == null ? 0.06 : vol;
    tone({ freq: rand(320, 520), end: rand(700, 980), dur: 0.13, vol: v });
  }

  function sfxToast() {
    tone({ freq: 620, end: 540, dur: 0.16, vol: 0.055, type: 'triangle' });
  }

  function sfxWin() {
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) =>
      tone({ freq: f, dur: 1.5, vol: 0.14, at: i * 0.16 })
    );
  }

  function sfxLose() {
    [392, 311.13, 246.94, 196].forEach((f, i) =>
      tone({ freq: f, dur: 1.7, vol: 0.13, type: 'triangle', at: i * 0.22 })
    );
    noise({ dur: 1.6, f0: 400, f1: 60, q: 0.7, vol: 0.1, type: 'lowpass' });
  }

  /* --------------------------- low-air alarm -------------------------- */

  function startAlarm() {
    if (alarmTimer || !ctx) return;
    const beat = () => {
      if (muted) return;
      tone({ freq: 740, dur: 0.12, vol: 0.075, type: 'square' });
      tone({ freq: 560, dur: 0.12, vol: 0.055, type: 'square', at: 0.13 });
    };
    beat();
    alarmTimer = setInterval(beat, 1200);
  }

  function stopAlarm() {
    if (alarmTimer) {
      clearInterval(alarmTimer);
      alarmTimer = null;
    }
  }

  /* --------------------------- DOM plumbing -------------------------- */

  function isPlaying() {
    const hudEl = $('hud');
    const ov = $('overlay');
    return !!(hudEl && ov && !hudEl.classList.contains('hidden') && ov.classList.contains('hidden'));
  }

  // Watch a text node the engine writes to; fire fn(newText, oldText).
  function watch(el, fn) {
    if (!el) return;
    let last = el.textContent || '';
    const mo = new MutationObserver(() => {
      const now = el.textContent || '';
      if (now === last) return;
      const prev = last;
      last = now;
      fn(now, prev);
    });
    mo.observe(el, { childList: true, characterData: true, subtree: true });
  }

  function wireHud() {
    // Pearls collected.
    watch($('pearl-text'), (now, prev) => {
      const m = /(\d+)/.exec(now || '');
      if (!m) return;
      const n = +m[1];
      if (n === 0) {
        pearlCombo = 0;
        return;
      }
      const pm = /(\d+)/.exec(prev || '');
      if (!pm || n > +pm[1]) sfxPearl();
    });

    // Hull damage.
    watch($('health-text'), (now, prev) => {
      const n = parseInt(now, 10);
      const p = parseInt(prev, 10);
      if (!isNaN(n) && !isNaN(p) && n < p) sfxHurt();
    });

    // Air: start the alarm under 25%.
    watch($('oxygen-text'), (now) => {
      const n = parseInt(now, 10);
      if (isNaN(n)) return;
      if (n <= 25 && n > 0 && alive) startAlarm();
      else stopAlarm();
    });

    // Narrator lines.
    watch($('toast'), (now, prev) => {
      if (now && now !== prev && alive) sfxToast();
    });

    // Panel appearing = paused / won / lost.
    const ov = $('overlay');
    if (ov) {
      new MutationObserver(() => {
        if (ov.classList.contains('hidden')) return;
        stopAlarm();
        const title = ((ov.querySelector('h1') || {}).textContent || '').toLowerCase();
        duck(true);
        if (title.indexOf('surfaced') !== -1) sfxWin();
        else if (title.indexOf('out of air') !== -1) sfxLose();
      }).observe(ov, { attributes: true, attributeFilter: ['class'] });
    }
  }

  /* ------------------------------ boot ------------------------------- */

  function setMute(v) {
    muted = !!v;
    if (ctx && master) master.gain.setTargetAtTime(muted ? 0 : 0.9, ctx.currentTime, 0.05);
    const b = $('mute-btn');
    if (b) b.textContent = muted ? 'Sound: off' : 'Sound: on';
  }

  function addMuteButton() {
    if ($('mute-btn')) return;
    const b = document.createElement('button');
    b.id = 'mute-btn';
    b.type = 'button';
    b.textContent = muted ? 'Sound: off' : 'Sound: on';
    b.title = 'Mute / unmute audio (M)';
    b.setAttribute('aria-label', 'Mute or unmute audio');
    Object.assign(b.style, {
      position: 'fixed',
      right: '12px',
      bottom: '12px',
      zIndex: '40',
      padding: '6px 10px',
      font: '600 11px/1.2 system-ui, -apple-system, Segoe UI, sans-serif',
      letterSpacing: '0.04em',
      color: '#cfeaf7',
      background: 'rgba(6, 24, 38, 0.55)',
      border: '1px solid rgba(120, 200, 232, 0.35)',
      borderRadius: '8px',
      cursor: 'pointer',
      backdropFilter: 'blur(4px)',
      WebkitBackdropFilter: 'blur(4px)',
    });
    b.addEventListener('click', (e) => {
      e.stopPropagation();
      setMute(!muted);
    });
    document.body.appendChild(b);
  }

  function wake() {
    if (!ensure()) return;
    if (ctx.state === 'suspended') ctx.resume();
  }

  function boot() {
    addMuteButton();
    wireHud();

    // First gesture unlocks the audio context (browser autoplay rules).
    window.addEventListener('pointerdown', wake, { passive: true });
    window.addEventListener('keydown', wake);

    // Start / restart the dive.
    document.addEventListener('click', (e) => {
      const t = e.target;
      if (t && t.closest && t.closest('#start-btn')) {
        wake();
        if (!alive) startAmbience();
        stopAlarm();
        pearlCombo = 0;
        duck(false);
      }
    });

    window.addEventListener('keydown', (e) => {
      if (e.key === 'Shift') {
        if (isPlaying()) sfxBurst();
      } else if (e.key === 'm' || e.key === 'M') {
        if (!e.metaKey && !e.ctrlKey) setMute(!muted);
      }
    });

    // Clicking the water nudges a bubble.
    const canvas = $('game');
    if (canvas) {
      canvas.addEventListener('pointerdown', () => {
        if (alive && isPlaying()) sfxBubble(0.05);
      });
    }
  }

  // Expose a tiny handle for debugging / future hooks.
  window.__abyssalAudio = {
    mute: setMute,
    isMuted: () => muted,
    play: (name) => {
      if (!ctx) return;
      if (name === 'pearl') sfxPearl();
      else if (name === 'hurt') sfxHurt();
      else if (name === 'burst') sfxBurst();
      else if (name === 'win') sfxWin();
      else if (name === 'lose') sfxLose();
    },
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
