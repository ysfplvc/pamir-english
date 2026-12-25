(function () {
  'use strict';

  function createDetector(opts = {}) {
    const {
      threshold = 0.045,
      sustainMs = 280,
      maxRecordMs = 2400,
      enableEcho = true,
      onLevel = null,
      onSpeechDetected = null,
      onUnavailable = null
    } = opts;

    let stream = null;
    let audioCtx = null;
    let analyser = null;
    let source = null;
    let rafId = null;
    let recorder = null;
    let recChunks = [];
    let active = false;
    let triggered = false;
    let aboveStartTs = 0;
    let speechEndTimer = null;

    const cleanupHardware = () => {
      active = false;
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      clearTimeout(speechEndTimer);
      speechEndTimer = null;

      if (recorder) {
        try {
          if (recorder.state !== 'inactive') recorder.stop();
        } catch (_) {}
        recorder = null;
      }
      if (source) {
        try { source.disconnect(); } catch (_) {}
        source = null;
      }
      if (audioCtx) {
        try { audioCtx.close(); } catch (_) {}
        audioCtx = null;
      }
      if (stream) {
        try {
          stream.getTracks().forEach((t) => t.stop());
        } catch (_) {}
        stream = null;
      }
      analyser = null;
    };

    const onVisChange = () => {
      if (document.hidden) {
        cleanupHardware();
      }
    };

    const stop = () => {
      document.removeEventListener('visibilitychange', onVisChange);
      cleanupHardware();
    };

    const finishWithOptionalEcho = () => {
      if (!recorder || recorder.state === 'inactive') {
        stop();
        if (onSpeechDetected) onSpeechDetected(null);
        return;
      }
      try {
        recorder.onstop = () => {
          const blob = recChunks.length ? new Blob(recChunks, { type: recorder?.mimeType || 'audio/webm' }) : null;
          stop();
          if (onSpeechDetected) onSpeechDetected(blob);
        };
        recorder.stop();
      } catch (_) {
        stop();
        if (onSpeechDetected) onSpeechDetected(null);
      }
    };

    async function start() {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        if (onUnavailable) onUnavailable('unsupported');
        return false;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      } catch (_) {
        cleanupHardware();
        if (onUnavailable) onUnavailable('denied');
        return false;
      }

      document.addEventListener('visibilitychange', onVisChange);
      active = true;
      triggered = false;
      aboveStartTs = 0;

      try {
        const AudioContextCls = window.AudioContext || window.webkitAudioContext;
        audioCtx = new AudioContextCls();
        if (audioCtx.state === 'suspended') {
          await audioCtx.resume().catch(() => {});
        }
        analyser = audioCtx.createAnalyser();
        analyser.fftSize = 512;
        source = audioCtx.createMediaStreamSource(stream);
        source.connect(analyser);
      } catch (_) {
        stop();
        if (onUnavailable) onUnavailable('audioctx_error');
        return false;
      }

      // Optional short MediaRecorder echo (strictly try/catch guarded)
      if (enableEcho && typeof MediaRecorder !== 'undefined') {
        try {
          recChunks = [];
          recorder = new MediaRecorder(stream);
          recorder.ondataavailable = (ev) => {
            if (ev.data && ev.data.size > 0) recChunks.push(ev.data);
          };
          recorder.start();
        } catch (_) {
          recorder = null;
        }
      }

      const dataArr = new Uint8Array(analyser.fftSize);
      const tick = () => {
        if (!active || !analyser) return;
        analyser.getByteTimeDomainData(dataArr);
        let sumSq = 0;
        for (let i = 0; i < dataArr.length; i++) {
          const norm = (dataArr[i] - 128) / 128;
          sumSq += norm * norm;
        }
        const rms = Math.sqrt(sumSq / dataArr.length);
        if (onLevel) onLevel(Math.min(1, rms * 5.2));

        const now = performance.now();
        if (!triggered) {
          if (rms >= threshold) {
            if (!aboveStartTs) aboveStartTs = now;
            if (now - aboveStartTs >= sustainMs) {
              triggered = true;
              // Record briefly to capture end of child's word, then trigger
              speechEndTimer = setTimeout(() => {
                if (active) finishWithOptionalEcho();
              }, Math.min(750, maxRecordMs));
            }
          } else {
            aboveStartTs = 0;
          }
        }

        rafId = requestAnimationFrame(tick);
      };
      rafId = requestAnimationFrame(tick);
      return true;
    }

    return { start, stop };
  }

  // Play recorded echo blob with cheerful pitch/speed, safely swallowing any error
  function playEchoBlob(blob, playbackRate = 1.15) {
    if (!blob) return Promise.resolve();
    return new Promise((resolve) => {
      let url = null;
      try {
        url = URL.createObjectURL(blob);
        const audio = new Audio(url);
        audio.playbackRate = playbackRate;
        const done = () => {
          clearTimeout(guard);
          if (url) { try { URL.revokeObjectURL(url); } catch (_) {} }
          resolve();
        };
        const guard = setTimeout(done, 3000);
        audio.onended = done;
        audio.onerror = done;
        audio.play().catch(done);
      } catch (_) {
        if (url) { try { URL.revokeObjectURL(url); } catch (_) {} }
        resolve();
      }
    });
  }

  window.MicDetector = {
    createDetector,
    playEchoBlob
  };
})();
