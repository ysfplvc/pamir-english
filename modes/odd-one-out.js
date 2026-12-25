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

  GE.registerMode('odd-one-out', {
    mount(stageEl, q, ctx) {
      runCleanup();
      let mounted = true;
      let solved = false;
      let tapLock = false;
      let wiggleTimer = null;

      const targetId = q.answer;
      const targetMeta = GE.getCardMeta(targetId);
      const cards = GE.shuffleArray(q.cards || [targetId]);

      stageEl.className = 'cards-stage custom-mode odd-stage';
      stageEl.innerHTML = '';

      const cardEls = [];
      cards.forEach((cid) => {
        const el = document.createElement('div');
        el.className = 'flashcard odd-card';
        el.dataset.cardId = cid;
        el.innerHTML = `<img src="${ctx.getCardImageSrc(cid)}" alt="" draggable="false" />`;

        const onTap = async (e) => {
          e.preventDefault();
          if (!mounted || solved || tapLock) return;

          if (cid === targetId) {
            solved = true;
            el.classList.add('correct');
            cardEls.forEach((other) => {
              if (other !== el) other.classList.add('dimmed');
            });
            ctx.playTrink();
            GE.spawnCelebration(el, 18);

            const wordText = targetMeta.prompt || targetId.replace(/_/g, ' ');
            const wordKey = targetMeta.audioKey || targetId;
            const fbText = q.recastText || targetMeta.recastText || GE.pickRandomPraise().text;
            const fbKey = q.recastAudioKey || targetMeta.recastAudioKey || GE.pickRandomPraise().key;

            await ctx.speakPhrase(wordText, wordKey);
            if (!mounted) return;
            ctx.markSolved(fbText, fbKey);
          } else {
            // Errorless learning: gentle wiggle + calmly speak card name
            tapLock = true;
            el.classList.remove('wiggle');
            void el.offsetWidth;
            el.classList.add('wiggle');
            const wrongMeta = GE.getCardMeta(cid);
            ctx.speakPhrase(wrongMeta.prompt, wrongMeta.audioKey);
            clearTimeout(wiggleTimer);
            wiggleTimer = setTimeout(() => {
              el.classList.remove('wiggle');
              tapLock = false;
            }, 420);
          }
        };

        el.addEventListener('pointerdown', onTap);
        activeCleanups.push(() => el.removeEventListener('pointerdown', onTap));
        stageEl.appendChild(el);
        cardEls.push(el);
      });

      activeCleanups.push(() => {
        mounted = false;
        clearTimeout(wiggleTimer);
      });

      const promptText = q.prompt || 'Which one is different?';
      ctx.playPrompt(promptText, q.audioKey || 'mode_odd_prompt');
    },

    replay(q, ctx) {
      ctx.playPrompt(q.prompt || 'Which one is different?', q.audioKey || 'mode_odd_prompt');
    },

    cleanup() {
      runCleanup();
    }
  });
})();
