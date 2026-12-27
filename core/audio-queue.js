(function () {
  'use strict';

  let audioCtx = null;
  let currentAudioObj = null;
  let queueSeqId = 0;
  let getRecordingFn = null;
  let getRateFn = () => 0.85;

  function ensureAudioCtx() {
    if (!audioCtx) {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function configure(opts = {}) {
    if (typeof opts.getRecording === 'function') getRecordingFn = opts.getRecording;
    if (typeof opts.getRate === 'function') getRateFn = opts.getRate;
  }

  function cancelAll() {
    queueSeqId++;
    if (currentAudioObj) {
      try { currentAudioObj.pause(); } catch (_) {}
      currentAudioObj = null;
    }
    if ('speechSynthesis' in window) {
      try { window.speechSynthesis.cancel(); } catch (_) {}
    }
    return queueSeqId;
  }

  function playTrink() {
    try {
      const ctx = ensureAudioCtx();
      const now = ctx.currentTime;
      [1046.5, 1318.5, 1568.0].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.07);
        gain.gain.setValueAtTime(0.001, now + idx * 0.07);
        gain.gain.exponentialRampToValueAtTime(0.22, now + idx * 0.07 + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.07 + 0.55);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.07);
        osc.stop(now + idx * 0.07 + 0.6);
      });
    } catch (_) {}
  }

  function playTick(freq = 640, dur = 0.045) {
    try {
      const ctx = ensureAudioCtx();
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + dur + 0.01);
    } catch (_) {}
  }

  function playSfxInternal(sfxKey, seq) {
    if (!sfxKey) return Promise.resolve(false);
    return new Promise((resolve) => {
      const audio = new Audio(`./assets/sfx/${sfxKey}.mp3`);
      currentAudioObj = audio;
      let settled = false;
      const done = (ok) => {
        if (settled) return;
        settled = true;
        clearTimeout(guard);
        resolve(ok);
      };
      const guard = setTimeout(() => {
        try { audio.pause(); } catch (_) {}
        done(true);
      }, 4200);
      audio.onended = () => done(true);
      audio.onerror = () => done(false);
      audio.oncanplaythrough = () => {
        if (seq !== queueSeqId) { done(false); return; }
        audio.play().catch(() => done(false));
      };
    });
  }

  function playMp3Internal(key, seq) {
    return new Promise((resolve) => {
      const audio = new Audio(`./assets/audio/${key}.mp3`);
      currentAudioObj = audio;
      let settled = false;
      const done = (ok) => {
        if (settled) return;
        settled = true;
        clearTimeout(guard);
        resolve(ok);
      };
      const guard = setTimeout(() => done(true), 8000);
      audio.onended = () => done(true);
      audio.onerror = () => done(false);
      audio.oncanplaythrough = () => {
        if (seq !== queueSeqId) { done(false); return; }
        audio.play().catch(() => done(false));
      };
    });
  }

  async function speakInternal(text, audioKey, seq) {
    if (seq !== queueSeqId) return;

    // 1. Parent recording in IndexedDB
    if (audioKey && getRecordingFn) {
      const blob = await getRecordingFn(audioKey);
      if (seq !== queueSeqId) return;
      if (blob) {
        await new Promise((resolve) => {
          const url = URL.createObjectURL(blob);
          const audio = new Audio(url);
          currentAudioObj = audio;
          const guard = setTimeout(resolve, 8000);
          audio.onended = () => { clearTimeout(guard); resolve(); };
          audio.onerror = () => { clearTimeout(guard); resolve(); };
          audio.play().catch(() => { clearTimeout(guard); resolve(); });
        });
        return;
      }
    }

    // 2. Local studio MP3
    if (audioKey && !audioKey.startsWith('cq_')) {
      const ok = await playMp3Internal(audioKey, seq);
      if (seq !== queueSeqId || ok) return;
    }

    // 3. Fallback to Web Speech API
    if ('speechSynthesis' in window && text && seq === queueSeqId) {
      await new Promise((resolve) => {
        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = 'en-US';
        utter.rate = parseFloat(getRateFn()) || 0.85;
        utter.pitch = 1.08;
        const voices = window.speechSynthesis.getVoices();
        const preferred = voices.find((v) =>
          v.lang.startsWith('en') &&
          (v.name.includes('Jenny') || v.name.includes('Aria') || v.name.includes('Samantha') || v.name.includes('Google US English'))
        );
        if (preferred) utter.voice = preferred;
        const guard = setTimeout(resolve, 6000);
        utter.onend = () => { clearTimeout(guard); resolve(); };
        utter.onerror = () => { clearTimeout(guard); resolve(); };
        window.speechSynthesis.speak(utter);
      });
    }
  }

  function playOptionalSfx(sfxKey) {
    if (!sfxKey) return Promise.resolve();
    const seq = cancelAll();
    return playSfxInternal(sfxKey, seq);
  }

  function speakPhrase(text, audioKey) {
    const seq = cancelAll();
    return speakInternal(text, audioKey, seq);
  }

  // Sequential queue for multi-step audio (Pattern Train, Listen Sequence, Count Together, etc.)
  // Items: { type: 'speech'|'sfx'|'pause'|'trink', text, audioKey, sfxKey, ms }
  async function playSequence(items) {
    const seq = cancelAll();
    for (const item of items || []) {
      if (seq !== queueSeqId) return false;
      if (!item) continue;
      if (item.type === 'pause') {
        await new Promise((r) => setTimeout(r, item.ms || 250));
      } else if (item.type === 'trink') {
        playTrink();
      } else if (item.type === 'sfx') {
        await playSfxInternal(item.sfxKey, seq);
      } else {
        await speakInternal(item.text || '', item.audioKey || null, seq);
      }
    }
    return seq === queueSeqId;
  }

  window.AudioQueueManager = {
    configure,
    cancelAll,
    playTrink,
    playTick,
    playOptionalSfx,
    speakPhrase,
    playSequence
  };
})();
