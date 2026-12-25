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

  GE.registerMode('matrix-2x2', {
    mount(stageEl, q, ctx) {
      runCleanup();
      let mounted = true;
      let solved = false;
      let tapLock = false;
      let hintTimer = null;

      const targetId = q.answer;
      const targetMeta = GE.getCardMeta(targetId);
      const cards = GE.shuffleArray(q.cards || [targetId]);

      stageEl.className = 'cards-stage custom-mode matrix-stage';
      stageEl.innerHTML = `<div id="matrix-grid" class="matrix-grid"></div>`;
      const grid = stageEl.querySelector('#matrix-grid');

      const cardEls = [];
      cards.forEach((cid) => {
        const el = document.createElement('div');
        el.className = 'flashcard matrix-card';
        el.dataset.cardId = cid;
        el.innerHTML = `<img src="${ctx.getCardImageSrc(cid)}" alt="" draggable="false" />`;

        const onTap = (e) => {
          e.preventDefault();
          if (!mounted || solved || tapLock) return;

          if (cid === targetId) {
            solved = true;
            el.classList.add('correct');
            cardEls.forEach((other) => {
              if (other !== el) other.classList.add('dimmed');
            });
            GE.spawnCelebration(el, 18);

            const fbText = q.recastText || targetMeta.recastText || GE.pickRandomPraise().text;
            const fbKey = q.recastAudioKey || targetMeta.recastAudioKey || GE.pickRandomPraise().key;
            ctx.markSolved(fbText, fbKey);
          } else {
            // Errorless learning: calmly speak the tapped card's color+vehicle name so child hears the difference
            tapLock = true;
            el.classList.add('tap-hint');
            const wrongMeta = GE.getCardMeta(cid);
            ctx.speakPhrase(wrongMeta.prompt, wrongMeta.audioKey);
            clearTimeout(hintTimer);
            hintTimer = setTimeout(() => {
              el.classList.remove('tap-hint');
              tapLock = false;
            }, 380);
          }
        };

        el.addEventListener('pointerdown', onTap);
        activeCleanups.push(() => el.removeEventListener('pointerdown', onTap));
        grid.appendChild(el);
        cardEls.push(el);
      });

      activeCleanups.push(() => {
        mounted = false;
        clearTimeout(hintTimer);
      });

      const promptKey = q.audioKey || targetMeta.whereKey || targetMeta.audioKey;
      const promptText = q.prompt || `Find the ${targetId.replace(/_/g, ' ')}!`;
      ctx.playPrompt(promptText, promptKey);
    },

    replay(q, ctx) {
      const targetMeta = GE.getCardMeta(q.answer);
      const promptKey = q.audioKey || targetMeta.whereKey || targetMeta.audioKey;
      const promptText = q.prompt || `Find the ${q.answer.replace(/_/g, ' ')}!`;
      ctx.playPrompt(promptText, promptKey);
    },

    cleanup() {
      runCleanup();
    }
  });
})();
