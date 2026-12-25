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

  function drawMudCoating(ctx2d, w, h) {
    // Rich earthy mud gradient base
    const grad = ctx2d.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#8B5A3C');
    grad.addColorStop(0.5, '#73482D');
    grad.addColorStop(1, '#5D3822');
    ctx2d.fillStyle = grad;
    ctx2d.fillRect(0, 0, w, h);

    // Organic mud blotches and splatters
    const tones = ['#6B4128', '#9A6949', '#52301B', '#A67554'];
    for (let i = 0; i < 42; i++) {
      ctx2d.fillStyle = tones[i % tones.length];
      ctx2d.globalAlpha = 0.35 + (i % 4) * 0.12;
      const x = ((i * 73) % 97) / 97 * w;
      const y = ((i * 41) % 89) / 89 * h;
      const rx = (w * 0.05) + ((i * 19) % 24);
      const ry = rx * (0.65 + ((i * 7) % 5) * 0.12);
      ctx2d.beginPath();
      ctx2d.ellipse(x, y, rx, ry, (i * 0.7) % Math.PI, 0, Math.PI * 2);
      ctx2d.fill();
    }
    ctx2d.globalAlpha = 1;
  }

  function drawFrostCoating(ctx2d, w, h) {
    // Icy blue/white translucent frost base
    const grad = ctx2d.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, 'rgba(219, 234, 254, 0.96)');
    grad.addColorStop(0.5, 'rgba(191, 219, 254, 0.95)');
    grad.addColorStop(1, 'rgba(186, 230, 253, 0.96)');
    ctx2d.fillStyle = grad;
    ctx2d.fillRect(0, 0, w, h);

    // Soft frost clouds
    for (let i = 0; i < 28; i++) {
      ctx2d.fillStyle = i % 2 === 0 ? 'rgba(255, 255, 255, 0.55)' : 'rgba(147, 197, 253, 0.35)';
      const x = ((i * 67) % 95) / 95 * w;
      const y = ((i * 53) % 91) / 91 * h;
      const r = (w * 0.06) + ((i * 17) % 26);
      ctx2d.beginPath();
      ctx2d.arc(x, y, r, 0, Math.PI * 2);
      ctx2d.fill();
    }

    // Simple procedural crystal / snowflake strokes
    ctx2d.strokeStyle = 'rgba(255, 255, 255, 0.78)';
    ctx2d.lineWidth = 2;
    for (let i = 0; i < 9; i++) {
      const cx = (0.14 + ((i * 29) % 72) / 100) * w;
      const cy = (0.16 + ((i * 37) % 68) / 100) * h;
      const arm = Math.max(10, Math.min(w, h) * 0.055);
      for (let a = 0; a < 3; a++) {
        const ang = (a * Math.PI) / 3;
        ctx2d.beginPath();
        ctx2d.moveTo(cx - Math.cos(ang) * arm, cy - Math.sin(ang) * arm);
        ctx2d.lineTo(cx + Math.cos(ang) * arm, cy + Math.sin(ang) * arm);
        ctx2d.stroke();
      }
    }
  }

  GE.registerMode('wipe-reveal', {
    mount(stageEl, q, ctx) {
      runCleanup();
      let mounted = true;
      let solved = false;
      let activePointerId = null;
      let lastPt = null;
      let lastCheckTs = 0;

      const cardId = q.answer || q.cardId;
      const theme = q.coating === 'mud' ? 'mud' : 'frost';
      const meta = GE.getCardMeta(cardId);

      stageEl.className = 'cards-stage custom-mode wipe-stage';
      stageEl.innerHTML = `
        <div class="wipe-card-wrap" id="wipe-wrap">
          <div class="flashcard wipe-card">
            <img src="${ctx.getCardImageSrc(cardId)}" alt="" draggable="false" />
            <canvas id="wipe-canvas" class="wipe-canvas"></canvas>
            <div id="wipe-hint" class="wipe-hint">${theme === 'mud' ? '🧽' : '❄️'}</div>
          </div>
        </div>
      `;

      const cardEl = stageEl.querySelector('.wipe-card');
      const canvas = stageEl.querySelector('#wipe-canvas');
      const hintEl = stageEl.querySelector('#wipe-hint');
      const c2d = canvas.getContext('2d', { willReadFrequently: true });

      const initCanvas = () => {
        if (!mounted || solved) return;
        const rect = cardEl.getBoundingClientRect();
        const w = Math.max(120, Math.round(rect.width));
        const h = Math.max(120, Math.round(rect.height));
        if (canvas.width === w && canvas.height === h) return;
        canvas.width = w;
        canvas.height = h;
        c2d.globalCompositeOperation = 'source-over';
        if (theme === 'mud') drawMudCoating(c2d, w, h);
        else drawFrostCoating(c2d, w, h);
      };

      initCanvas();

      let ro = null;
      if (typeof ResizeObserver !== 'undefined') {
        ro = new ResizeObserver(() => {
          if (!solved && !lastPt) initCanvas();
        });
        ro.observe(cardEl);
        activeCleanups.push(() => ro.disconnect());
      }

      const getLocalPoint = (e) => {
        const rect = canvas.getBoundingClientRect();
        return {
          x: ((e.clientX - rect.left) / rect.width) * canvas.width,
          y: ((e.clientY - rect.top) / rect.height) * canvas.height
        };
      };

      const eraseAt = (x, y) => {
        const radius = Math.max(26, Math.min(canvas.width, canvas.height) * 0.145);
        c2d.save();
        c2d.globalCompositeOperation = 'destination-out';
        const g = c2d.createRadialGradient(x, y, radius * 0.45, x, y, radius);
        g.addColorStop(0, 'rgba(0,0,0,1)');
        g.addColorStop(1, 'rgba(0,0,0,0)');
        c2d.fillStyle = g;
        c2d.beginPath();
        c2d.arc(x, y, radius, 0, Math.PI * 2);
        c2d.fill();
        c2d.restore();
      };

      const eraseLine = (from, to) => {
        const dist = Math.hypot(to.x - from.x, to.y - from.y);
        const step = Math.max(8, Math.min(canvas.width, canvas.height) * 0.04);
        const steps = Math.max(1, Math.ceil(dist / step));
        for (let i = 0; i <= steps; i++) {
          const t = i / steps;
          eraseAt(from.x + (to.x - from.x) * t, from.y + (to.y - from.y) * t);
        }
      };

      const computeClearedRatio = () => {
        const w = canvas.width;
        const h = canvas.height;
        const data = c2d.getImageData(0, 0, w, h).data;
        const step = 8;
        let total = 0;
        let cleared = 0;
        for (let y = 0; y < h; y += step) {
          for (let x = 0; x < w; x += step) {
            total++;
            if (data[(y * w + x) * 4 + 3] < 48) cleared++;
          }
        }
        return total > 0 ? cleared / total : 0;
      };

      const completeReveal = async () => {
        if (solved || !mounted) return;
        solved = true;
        activePointerId = null;
        canvas.classList.add('cleared');
        cardEl.classList.add('correct');
        if (hintEl) hintEl.style.opacity = '0';

        ctx.playTrink();
        GE.spawnCelebration(cardEl, 18);

        const wordText = meta.prompt || cardId.replace(/_/g, ' ');
        const wordKey = meta.audioKey || cardId;
        const fbText = q.recastText || meta.recastText || GE.pickRandomPraise().text;
        const fbKey = q.recastAudioKey || meta.recastAudioKey || GE.pickRandomPraise().key;

        await ctx.speakPhrase(wordText, wordKey);
        if (!mounted) return;
        ctx.markSolved(fbText, fbKey);
      };

      const maybeCheckProgress = () => {
        const now = performance.now();
        if (now - lastCheckTs < 135) return;
        lastCheckTs = now;
        if (computeClearedRatio() >= 0.65) {
          completeReveal();
        }
      };

      const onDown = (e) => {
        if (!mounted || solved || activePointerId !== null) return;
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        e.preventDefault();
        activePointerId = e.pointerId;
        try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
        if (hintEl) hintEl.style.opacity = '0';
        const pt = getLocalPoint(e);
        lastPt = pt;
        eraseAt(pt.x, pt.y);
        maybeCheckProgress();
      };

      const onMove = (e) => {
        if (!mounted || solved || e.pointerId !== activePointerId) return;
        e.preventDefault();
        const pt = getLocalPoint(e);
        if (lastPt) eraseLine(lastPt, pt);
        else eraseAt(pt.x, pt.y);
        lastPt = pt;
        maybeCheckProgress();
      };

      const onUp = (e) => {
        if (e.pointerId !== activePointerId) return;
        activePointerId = null;
        lastPt = null;
        try { canvas.releasePointerCapture(e.pointerId); } catch (_) {}
        if (!solved && mounted && computeClearedRatio() >= 0.65) {
          completeReveal();
        }
      };

      canvas.addEventListener('pointerdown', onDown);
      canvas.addEventListener('pointermove', onMove);
      canvas.addEventListener('pointerup', onUp);
      canvas.addEventListener('pointercancel', onUp);

      activeCleanups.push(() => {
        mounted = false;
        canvas.removeEventListener('pointerdown', onDown);
        canvas.removeEventListener('pointermove', onMove);
        canvas.removeEventListener('pointerup', onUp);
        canvas.removeEventListener('pointercancel', onUp);
      });

      const introText = q.prompt || (theme === 'mud' ? 'Wash the mud! Who is hiding?' : 'Wipe the frost! Who is hiding?');
      const defaultKey = theme === 'mud' ? 'mode_wipe_mud' : 'mode_wipe_frost';
      ctx.playPrompt(introText, q.audioKey || defaultKey);
    },

    replay(q, ctx) {
      const theme = q.coating === 'mud' ? 'mud' : 'frost';
      const introText = q.prompt || (theme === 'mud' ? 'Wash the mud! Who is hiding?' : 'Wipe the frost! Who is hiding?');
      const defaultKey = theme === 'mud' ? 'mode_wipe_mud' : 'mode_wipe_frost';
      ctx.playPrompt(introText, q.audioKey || defaultKey);
    },

    cleanup() {
      runCleanup();
    }
  });
})();
