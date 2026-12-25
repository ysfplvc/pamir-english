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

  const SLICE_COLORS = ['#FEE2E2', '#FEF3C7', '#DCFCE7', '#DBEAFE', '#EDE9FE', '#FCE7F3'];
  const SLICE_STROKES = ['#F87171', '#FBBF24', '#4ADE80', '#60A5FA', '#A78BFA', '#F472B6'];

  function polarToCartesian(cx, cy, r, angleDeg) {
    const rad = ((angleDeg - 90) * Math.PI) / 180;
    return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
  }

  function buildSlicePath(cx, cy, r, startDeg, endDeg) {
    const start = polarToCartesian(cx, cy, r, endDeg);
    const end = polarToCartesian(cx, cy, r, startDeg);
    return `M ${cx} ${cy} L ${start.x} ${start.y} A ${r} ${r} 0 0 0 ${end.x} ${end.y} Z`;
  }

  GE.registerMode('action-wheel', {
    mount(stageEl, q, ctx) {
      runCleanup();
      let mounted = true;
      let solved = false;
      let spinning = false;
      let landedItem = null;
      let rafId = null;
      let currentAngle = 0;

      const slices = GE.shuffleArray(q.wheelItems || []).slice(0, 6);
      const sliceAngle = 360 / slices.length;

      // Build 6-slice SVG wheel with embedded card thumbnails
      const svgSlices = slices.map((item, idx) => {
        const startDeg = idx * sliceAngle;
        const endDeg = startDeg + sliceAngle;
        const midDeg = startDeg + sliceAngle / 2;
        const imgPt = polarToCartesian(160, 160, 102, midDeg);
        const src = ctx.getCardImageSrc(item.cardId);
        return `
          <g>
            <path d="${buildSlicePath(160, 160, 152, startDeg, endDeg)}"
                  fill="${SLICE_COLORS[idx % SLICE_COLORS.length]}"
                  stroke="${SLICE_STROKES[idx % SLICE_STROKES.length]}"
                  stroke-width="3" />
            <image href="${src}" x="${imgPt.x - 28}" y="${imgPt.y - 28}" width="56" height="56"
                   transform="rotate(${midDeg}, ${imgPt.x}, ${imgPt.y})" />
          </g>
        `;
      }).join('');

      stageEl.className = 'cards-stage custom-mode wheel-stage';
      stageEl.innerHTML = `
        <div class="wheel-area" id="wheel-area">
          <div class="wheel-pointer" aria-hidden="true">▼</div>
          <div class="wheel-rotor" id="wheel-rotor">
            <svg viewBox="0 0 320 320" class="wheel-svg">${svgSlices}</svg>
          </div>
          <button id="wheel-spin-btn" class="wheel-spin-btn" type="button">Çevir!<br/>🎡</button>
        </div>
        <div id="wheel-result" class="wheel-result">
          <div class="flashcard wheel-result-card">
            <img id="wheel-result-img" src="" alt="" draggable="false" />
          </div>
          <button id="wheel-done-btn" class="wheel-done-btn" type="button">Yaptım! ⭐</button>
        </div>
      `;

      const wheelArea = stageEl.querySelector('#wheel-area');
      const rotor = stageEl.querySelector('#wheel-rotor');
      const spinBtn = stageEl.querySelector('#wheel-spin-btn');
      const resultWrap = stageEl.querySelector('#wheel-result');
      const resultImg = stageEl.querySelector('#wheel-result-img');
      const doneBtn = stageEl.querySelector('#wheel-done-btn');

      const speakLandedItem = (item) => {
        if (!item) return;
        const meta = GE.getCardMeta(item.cardId);
        const key = item.audioKey || meta.audioKey || item.cardId;
        const text = item.prompt || meta.prompt || item.cardId.replace(/_/g, ' ');
        ctx.playPrompt(text, key);
      };

      const startSpin = (e) => {
        if (e) e.preventDefault();
        if (!mounted || solved || spinning || landedItem) return;
        spinning = true;
        spinBtn.disabled = true;

        const targetIdx = Math.floor(Math.random() * slices.length);
        const targetMid = targetIdx * sliceAngle + sliceAngle / 2;
        // Pointer is at top (0 deg), so rotating clockwise by (360 - targetMid) brings targetMid to 0 deg
        const extraSpins = 360 * (4 + Math.floor(Math.random() * 2));
        const jitter = (Math.random() - 0.5) * (sliceAngle * 0.45);
        const startAngle = currentAngle;
        const finalAngle = extraSpins + (360 - targetMid) + jitter;
        const duration = 2500;
        const startTs = performance.now();
        let lastSliceBucket = Math.floor(startAngle / sliceAngle);

        const step = (now) => {
          if (!mounted) return;
          const t = Math.min(1, (now - startTs) / duration);
          // Smooth cubic ease-out
          const eased = 1 - Math.pow(1 - t, 3);
          currentAngle = startAngle + (finalAngle - startAngle) * eased;
          rotor.style.transform = `rotate(${currentAngle}deg)`;

          const bucket = Math.floor(currentAngle / sliceAngle);
          if (bucket !== lastSliceBucket) {
            lastSliceBucket = bucket;
            ctx.playTick(560 + (bucket % 3) * 70, 0.035);
          }

          if (t < 1) {
            rafId = requestAnimationFrame(step);
          } else {
            spinning = false;
            rafId = null;
            // Compute actual top slice under pointer
            const norm = ((360 - (currentAngle % 360)) + 360) % 360;
            const pickedIdx = Math.floor(norm / sliceAngle) % slices.length;
            landedItem = slices[pickedIdx];

            wheelArea.classList.add('minimized');
            resultImg.src = ctx.getCardImageSrc(landedItem.cardId);
            resultWrap.classList.add('visible');
            ctx.playTrink();
            speakLandedItem(landedItem);
          }
        };

        rafId = requestAnimationFrame(step);
      };

      const onDoneTap = (e) => {
        e.preventDefault();
        if (!mounted || solved || !landedItem) return;
        solved = true;
        doneBtn.disabled = true;
        GE.spawnCelebration(resultWrap, 18);
        const praise = GE.pickRandomPraise();
        ctx.markSolved(praise.text, praise.key);
      };

      spinBtn.addEventListener('pointerdown', startSpin);
      rotor.addEventListener('pointerdown', startSpin);
      doneBtn.addEventListener('pointerdown', onDoneTap);

      const onVis = () => {
        if (document.hidden && spinning) {
          if (rafId) {
            cancelAnimationFrame(rafId);
            rafId = null;
          }
          spinning = false;
          spinBtn.disabled = false;
        }
      };
      document.addEventListener('visibilitychange', onVis);

      activeCleanups.push(() => {
        mounted = false;
        if (rafId) cancelAnimationFrame(rafId);
        document.removeEventListener('visibilitychange', onVis);
        spinBtn.removeEventListener('pointerdown', startSpin);
        rotor.removeEventListener('pointerdown', startSpin);
        doneBtn.removeEventListener('pointerdown', onDoneTap);
      });

      this._getLanded = () => landedItem;
      this._speakLanded = speakLandedItem;

      ctx.playPrompt(q.prompt || 'Spin the wheel!', q.audioKey || 'mode_wheel_spin');
    },

    replay(q, ctx) {
      const landed = this._getLanded ? this._getLanded() : null;
      if (landed && this._speakLanded) {
        this._speakLanded(landed);
      } else {
        ctx.playPrompt(q.prompt || 'Spin the wheel!', q.audioKey || 'mode_wheel_spin');
      }
    },

    cleanup() {
      runCleanup();
    }
  });
})();
