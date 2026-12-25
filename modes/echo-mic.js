(function () {
  'use strict';

  const GE = window.GameEngine;
  if (!GE) return;

  let activeCleanups = [];

  function runCleanup() {
    while (activeCleanups.length) {
      const fn = activeCleanups.pop();
      try { fn(); } catch (_) {}
    }
  }

  GE.registerMode('echo-mic', {
    mount(stageEl, q, ctx) {
      runCleanup();
      let mounted = true;
      let solved = false;
      let detector = null;
      let fallbackTimer = null;

      const cardId = q.answer || q.cardId;
      const meta = GE.getCardMeta(cardId);
      const settings = ctx.getSettings ? ctx.getSettings() : {};
      const micAllowed = settings.micAllowed !== false;

      stageEl.className = 'cards-stage custom-mode echo-stage';
      stageEl.innerHTML = `
        <div class="echo-card-wrap">
          <div id="echo-card" class="flashcard echo-card">
            <img src="${ctx.getCardImageSrc(cardId)}" alt="" draggable="false" />
          </div>
        </div>
        <div class="echo-controls">
          <div id="echo-bars" class="echo-bars" aria-hidden="true">
            <span></span><span></span><span></span><span></span><span></span><span></span><span></span>
          </div>
          <div id="echo-mic-pill" class="echo-mic-pill">🎙️</div>
          <button id="echo-fallback-btn" class="echo-fallback-btn" type="button">Söyledim! 🎤</button>
        </div>
      `;

      const cardEl = stageEl.querySelector('#echo-card');
      const bars = [...stageEl.querySelectorAll('#echo-bars span')];
      const micPill = stageEl.querySelector('#echo-mic-pill');
      const fallbackBtn = stageEl.querySelector('#echo-fallback-btn');

      const updateBars = (level) => {
        const weights = [0.45, 0.72, 0.92, 1.0, 0.92, 0.72, 0.45];
        bars.forEach((b, i) => {
          const jitter = 0.8 + Math.random() * 0.4;
          const h = Math.max(14, Math.min(100, Math.round(14 + level * 86 * weights[i] * jitter)));
          b.style.height = `${h}%`;
        });
      };

      const stopMic = () => {
        clearTimeout(fallbackTimer);
        fallbackTimer = null;
        if (detector) {
          detector.stop();
          detector = null;
        }
        micPill.classList.remove('listening');
      };

      const celebrateSuccess = async (echoBlob) => {
        if (solved || !mounted) return;
        solved = true;
        stopMic();
        fallbackBtn.classList.remove('visible');
        cardEl.classList.add('correct');
        updateBars(0.95);
        GE.spawnCelebration(cardEl, 18);

        if (echoBlob && window.MicDetector) {
          await window.MicDetector.playEchoBlob(echoBlob, 1.15);
          if (!mounted) return;
        }

        const praise = GE.pickRandomPraise();
        const fbText = q.recastText || meta.recastText || praise.text;
        const fbKey = q.recastAudioKey || meta.recastAudioKey || praise.key;
        ctx.markSolved(fbText, fbKey);
      };

      const showFallbackButton = () => {
        if (!mounted || solved) return;
        fallbackBtn.classList.add('visible');
      };

      const startListening = async () => {
        if (!mounted || solved) return;
        if (!micAllowed || !window.MicDetector) {
          micPill.style.display = 'none';
          showFallbackButton();
          return;
        }

        detector = window.MicDetector.createDetector({
          threshold: 0.045,
          sustainMs: 280,
          enableEcho: true,
          onLevel: (lvl) => {
            if (mounted && !solved) updateBars(lvl);
          },
          onSpeechDetected: (blob) => {
            celebrateSuccess(blob);
          },
          onUnavailable: () => {
            if (!mounted || solved) return;
            micPill.style.display = 'none';
            showFallbackButton();
          }
        });

        const started = await detector.start();
        if (!mounted || solved) {
          stopMic();
          return;
        }
        if (started) {
          micPill.classList.add('listening');
          // Always show touch fallback after 3.5s so whispering toddlers never get stuck
          fallbackTimer = setTimeout(showFallbackButton, 3500);
        } else {
          micPill.style.display = 'none';
          showFallbackButton();
        }
      };

      const onFallbackTap = (e) => {
        e.preventDefault();
        celebrateSuccess(null);
      };
      fallbackBtn.addEventListener('pointerdown', onFallbackTap);
      activeCleanups.push(() => fallbackBtn.removeEventListener('pointerdown', onFallbackTap));

      const onVis = () => {
        if (document.hidden) {
          stopMic();
          showFallbackButton();
        }
      };
      document.addEventListener('visibilitychange', onVis);
      activeCleanups.push(() => document.removeEventListener('visibilitychange', onVis));

      activeCleanups.push(() => {
        mounted = false;
        stopMic();
      });

      // Opening sequence: "Say it with me!" -> <card>.mp3 -> start mic listening
      (async () => {
        const ok = await ctx.playSequence([
          { type: 'speech', text: q.prompt || 'Say it with me!', audioKey: q.audioKey || 'mode_echo_prompt' },
          { type: 'pause', ms: 160 },
          { type: 'speech', text: meta.prompt, audioKey: meta.audioKey }
        ]);
        if (ok && mounted && !solved) {
          startListening();
        }
      })();
    },

    replay(q, ctx) {
      const cardId = q.answer || q.cardId;
      const meta = GE.getCardMeta(cardId);
      ctx.playSequence([
        { type: 'speech', text: q.prompt || 'Say it with me!', audioKey: q.audioKey || 'mode_echo_prompt' },
        { type: 'pause', ms: 140 },
        { type: 'speech', text: meta.prompt, audioKey: meta.audioKey }
      ]);
    },

    cleanup() {
      runCleanup();
    }
  });
})();
