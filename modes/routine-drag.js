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

  GE.registerMode('routine_task', {
    mount(stageEl, q, ctx) {
      runCleanup();
      let mounted = true;
      let solved = false;
      let revealTimer = null;

      stageEl.className = 'cards-stage custom-mode routine-stage';
      stageEl.innerHTML = `
        <div class="routine-drop-wrap">
          <div id="routine-zone" class="routine-target" aria-label="Task target">
            <img id="routine-img" class="routine-img" src="${ctx.getCardImageSrc(q.taskImage)}" alt="" draggable="false" />
          </div>
        </div>
        <div id="routine-options" class="routine-options"></div>
      `;

      const dropZone = stageEl.querySelector('#routine-zone');
      const targetImg = stageEl.querySelector('#routine-img');
      const optionsWrap = stageEl.querySelector('#routine-options');

      // Tap target gently to replay prompt
      const onZoneTap = () => {
        if (!mounted || solved) return;
        ctx.playPrompt(q.prompt, q.audioKey);
      };
      dropZone.addEventListener('click', onZoneTap);
      activeCleanups.push(() => dropZone.removeEventListener('click', onZoneTap));

      const cards = GE.shuffleArray(q.cards || []);
      cards.forEach((cid) => {
        const cardEl = document.createElement('div');
        cardEl.className = 'flashcard routine-drag-card';
        cardEl.dataset.cardId = cid;
        cardEl.innerHTML = `<img src="${ctx.getCardImageSrc(cid)}" alt="" draggable="false" />`;

        const detach = GE.makeDraggable(cardEl, {
          getDropZones: () => [dropZone],
          tolerance: 46,
          canDrag: () => !solved && mounted,
          onDrop: (zone, draggedEl) => {
            if (solved || cid !== q.answer) {
              // Errorless learning: smooth spring-back
              return false;
            }
            solved = true;
            zone.dataset.disabled = '1';

            // Absorb dragged card into task target from its dropped position
            const curT = (draggedEl.style.transform || 'translate3d(0px, 0px, 0px)').replace(/scale\([^)]*\)/g, '').trim();
            const zRect = zone.getBoundingClientRect();
            const cRect = draggedEl.getBoundingClientRect();
            const m = curT.match(/translate3d\(\s*([-\d.]+)px,\s*([-\d.]+)px/);
            const baseX = m ? parseFloat(m[1]) : 0;
            const baseY = m ? parseFloat(m[2]) : 0;
            const dx = baseX + (zRect.left + zRect.width / 2) - (cRect.left + cRect.width / 2);
            const dy = baseY + (zRect.top + zRect.height / 2) - (cRect.top + cRect.height / 2);

            draggedEl.style.transition = 'transform 0.24s ease-in, opacity 0.24s ease-in';
            draggedEl.style.transform = `translate3d(${dx}px, ${dy}px, 0) scale(0.28)`;
            draggedEl.style.opacity = '0';

            // Swap target image to success state & celebrate
            revealTimer = setTimeout(() => {
              if (!mounted) return;
              if (q.taskSuccessImage) {
                targetImg.src = ctx.getCardImageSrc(q.taskSuccessImage);
              }
              zone.classList.add('revealed');
              GE.spawnCelebration(zone, 18);
            }, 140);

            optionsWrap.querySelectorAll('.routine-drag-card').forEach((other) => {
              if (other !== draggedEl) other.classList.add('dimmed');
            });

            const praise = GE.pickRandomPraise();
            ctx.markSolved(q.recastText || praise.text, q.recastAudioKey || praise.key);
            return true;
          }
        });

        activeCleanups.push(detach);
        optionsWrap.appendChild(cardEl);
      });

      activeCleanups.push(() => {
        mounted = false;
        clearTimeout(revealTimer);
      });
      ctx.playPrompt(q.prompt, q.audioKey);
    },

    replay(q, ctx) {
      ctx.playPrompt(q.prompt, q.audioKey);
    },

    cleanup() {
      runCleanup();
    }
  });
})();
