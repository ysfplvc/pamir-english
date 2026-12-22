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

  GE.registerMode('shadow_match', {
    mount(stageEl, q, ctx) {
      runCleanup();
      let solved = false;
      let mounted = true;

      stageEl.className = 'cards-stage custom-mode shadow-stage';
      stageEl.innerHTML = `
        <div class="shadow-drop-wrap">
          <div id="shadow-zone" class="shadow-target" aria-label="Shadow target">
            <img id="shadow-img" class="shadow-img" alt="" />
          </div>
        </div>
        <div id="shadow-options" class="shadow-options"></div>
      `;

      const shadowZone = stageEl.querySelector('#shadow-zone');
      const shadowImg = stageEl.querySelector('#shadow-img');
      const optionsWrap = stageEl.querySelector('#shadow-options');

      const targetSrc = ctx.getCardImageSrc(q.answer);
      const targetMeta = GE.getCardMeta(q.answer);

      // Generate real silhouette from existing card image using offscreen canvas
      GE.createCardSilhouette(q.answer, targetSrc).then((res) => {
        if (!mounted || solved) return;
        shadowImg.src = res.url;
        if (res.isFallback) {
          shadowImg.classList.add('shadow-fallback-filter');
        }
      });

      // Render 3 draggable options (correct answer + 2 distractors, shuffled)
      const cards = GE.shuffleArray(q.cards || [q.answer]);
      cards.forEach((cid) => {
        const cardEl = document.createElement('div');
        cardEl.className = 'flashcard shadow-drag-card';
        cardEl.dataset.cardId = cid;
        cardEl.innerHTML = `<img src="${ctx.getCardImageSrc(cid)}" alt="" draggable="false" />`;

        const detach = GE.makeDraggable(cardEl, {
          getDropZones: () => [shadowZone],
          tolerance: 44,
          canDrag: () => !solved && mounted,
          onStart: () => {
            // Optional quick tap sound? Keep gentle so audio never fights prompt
          },
          onDrop: (zone, draggedEl) => {
            if (solved || cid !== q.answer) {
              // Errorless learning: silent smooth spring-back!
              return false;
            }
            solved = true;

            // Animate card into shadow target & reveal real colored card
            shadowZone.classList.add('revealed');
            shadowImg.classList.remove('shadow-fallback-filter');
            shadowImg.src = targetSrc;
            shadowZone.dataset.disabled = '1';

            const curT = (draggedEl.style.transform || 'translate3d(0px, 0px, 0px)').replace(/scale\([^)]*\)/g, '').trim();
            draggedEl.style.transition = 'transform 0.22s ease, opacity 0.22s ease';
            draggedEl.style.opacity = '0';
            draggedEl.style.transform = `${curT} scale(0.55)`;

            // Fade unused options gently
            optionsWrap.querySelectorAll('.shadow-drag-card').forEach((other) => {
              if (other !== draggedEl) other.classList.add('dimmed');
            });

            GE.spawnCelebration(shadowZone, 16);

            const fbText = q.recastText || targetMeta.recastText || GE.pickRandomPraise().text;
            const fbKey = q.recastAudioKey || targetMeta.recastAudioKey || GE.pickRandomPraise().key;
            ctx.markSolved(fbText, fbKey);
            return true;
          }
        });

        activeCleanups.push(detach);
        optionsWrap.appendChild(cardEl);
      });

      // Play initial audio prompt using existing *_where.mp3 (or fallback)
      const promptKey = q.audioKey || targetMeta.whereKey || targetMeta.audioKey;
      const promptText = q.prompt || `Who is hiding here?`;
      this._lastPrompt = { text: promptText, key: promptKey };
      ctx.playPrompt(promptText, promptKey);

      activeCleanups.push(() => { mounted = false; });
    },

    replay(q, ctx) {
      const targetMeta = GE.getCardMeta(q.answer);
      const promptKey = q.audioKey || targetMeta.whereKey || targetMeta.audioKey;
      const promptText = q.prompt || `Who is hiding here?`;
      ctx.playPrompt(promptText, promptKey);
    },

    cleanup() {
      runCleanup();
    }
  });
})();
