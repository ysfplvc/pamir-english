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

  GE.registerMode('memory_pairs', {
    mount(stageEl, q, ctx) {
      runCleanup();
      let mounted = true;
      let solved = false;
      let isLocked = false;
      let firstCard = null;
      let matchedPairs = 0;
      let flipBackTimer = null;
      let unlockTimer = null;
      let solvedTimer = null;

      const pairIds = q.pairCards || [];
      const totalPairs = pairIds.length;
      const cols = totalPairs <= 2 ? 2 : 3;

      const deck = GE.shuffleArray(
        pairIds.flatMap((cid, idx) => [
          { uid: `${idx}_a`, cardId: cid },
          { uid: `${idx}_b`, cardId: cid }
        ])
      );

      stageEl.className = 'cards-stage custom-mode memory-stage';
      stageEl.innerHTML = `<div id="memory-grid" class="memory-grid cols-${cols}"></div>`;
      const grid = stageEl.querySelector('#memory-grid');

      const resetPair = (elA, elB) => {
        flipBackTimer = setTimeout(() => {
          if (!mounted) return;
          elA.classList.remove('flipped');
          elB.classList.remove('flipped');
          firstCard = null;
          isLocked = false;
        }, 1250);
      };

      deck.forEach((entry) => {
        const cardEl = document.createElement('div');
        cardEl.className = 'memory-card';
        cardEl.dataset.cardId = entry.cardId;
        cardEl.dataset.uid = entry.uid;
        cardEl.innerHTML = `
          <div class="memory-card-inner">
            <div class="memory-face memory-back">
              <span class="memory-star">⭐</span>
            </div>
            <div class="memory-face memory-front">
              <img src="${ctx.getCardImageSrc(entry.cardId)}" alt="" draggable="false" />
            </div>
          </div>
        `;

        const onTap = async (e) => {
          e.preventDefault();
          if (!mounted || solved || isLocked) return;
          if (cardEl.classList.contains('flipped') || cardEl.classList.contains('matched')) return;

          cardEl.classList.add('flipped');
          const meta = GE.getCardMeta(entry.cardId);
          ctx.speakPhrase(meta.prompt, meta.audioKey);

          if (!firstCard) {
            firstCard = cardEl;
            return;
          }

          // Second card opened — lock input immediately to prevent race conditions!
          isLocked = true;
          const prevEl = firstCard;

          if (prevEl.dataset.cardId === cardEl.dataset.cardId) {
            // MATCH!
            prevEl.classList.add('matched');
            cardEl.classList.add('matched');
            matchedPairs++;
            firstCard = null;
            ctx.playTrink();
            GE.spawnCelebration(prevEl, 10);
            GE.spawnCelebration(cardEl, 10);

            if (matchedPairs >= totalPairs) {
              solved = true;
              const praise = GE.pickRandomPraise();
              const fbText = meta.recastText || praise.text;
              const fbKey = meta.recastAudioKey || praise.key;
              solvedTimer = setTimeout(() => {
                if (!mounted) return;
                ctx.markSolved(fbText, fbKey);
              }, 550);
            } else {
              // Brief pause before unlocking next pair
              unlockTimer = setTimeout(() => {
                if (!mounted) return;
                isLocked = false;
              }, 480);
            }
          } else {
            // Mismatch — errorless learning: gentle silent flip back after 1.25s
            resetPair(prevEl, cardEl);
          }
        };

        cardEl.addEventListener('pointerdown', onTap);
        activeCleanups.push(() => cardEl.removeEventListener('pointerdown', onTap));
        grid.appendChild(cardEl);
      });

      activeCleanups.push(() => {
        mounted = false;
        clearTimeout(flipBackTimer);
        clearTimeout(unlockTimer);
        clearTimeout(solvedTimer);
      });

      if (q.prompt) {
        ctx.playPrompt(q.prompt, q.audioKey || null);
      }
    },

    replay(q, ctx) {
      if (q.prompt) {
        ctx.playPrompt(q.prompt, q.audioKey || null);
      }
    },

    cleanup() {
      runCleanup();
    }
  });
})();
