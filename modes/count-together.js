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

  const NUMBER_WORDS = ['', 'one', 'two', 'three', 'four', 'five'];
  const NUMBER_TITLES = ['', 'One', 'Two', 'Three', 'Four', 'Five'];

  // Organic non-overlapping percentage positions for 1..5 items (safe padding from edges)
  const LAYOUTS = {
    1: [{ x: 50, y: 50 }],
    2: [{ x: 32, y: 50 }, { x: 68, y: 50 }],
    3: [{ x: 24, y: 54 }, { x: 50, y: 38 }, { x: 76, y: 56 }],
    4: [{ x: 27, y: 32 }, { x: 73, y: 32 }, { x: 27, y: 68 }, { x: 73, y: 68 }],
    5: [{ x: 20, y: 32 }, { x: 50, y: 28 }, { x: 80, y: 32 }, { x: 34, y: 70 }, { x: 66, y: 70 }]
  };

  GE.registerMode('count_together', {
    mount(stageEl, q, ctx) {
      runCleanup();
      let mounted = true;
      let solved = false;
      let countedSoFar = 0;

      const count = Math.min(5, Math.max(1, q.count || 3));
      const cardId = q.cardId || 'apple';
      const singular = q.singular || cardId.replace(/_/g, ' ');
      const plural = q.plural || (singular + 's');
      const totalPhrase = count === 1
        ? `One ${singular}!`
        : `${NUMBER_TITLES[count]} ${plural}!`;

      stageEl.className = 'cards-stage custom-mode count-stage';
      stageEl.innerHTML = `<div id="count-field" class="count-field"></div>`;
      const field = stageEl.querySelector('#count-field');

      // Slight organic jitter while keeping guaranteed separation
      const basePts = LAYOUTS[count] || LAYOUTS[3];
      const src = ctx.getCardImageSrc(cardId);

      basePts.forEach((pt, idx) => {
        const el = document.createElement('div');
        el.className = 'count-item';
        el.dataset.counted = '0';
        const rot = ((idx % 2 === 0 ? -1 : 1) * (3 + (idx * 2) % 5));
        el.style.left = `${pt.x}%`;
        el.style.top = `${pt.y}%`;
        el.style.setProperty('--base-rot', `${rot}deg`);
        el.innerHTML = `
          <img src="${src}" alt="" draggable="false" />
          <span class="count-badge"></span>
        `;

        const onTap = async (e) => {
          e.preventDefault();
          if (!mounted || solved || el.dataset.counted === '1') return;

          el.dataset.counted = '1';
          countedSoFar++;
          const myNum = countedSoFar;
          const numWord = NUMBER_WORDS[myNum];
          const numTitle = NUMBER_TITLES[myNum];

          el.classList.add('counted');
          const badge = el.querySelector('.count-badge');
          if (badge) badge.textContent = String(myNum);
          GE.spawnCelebration(el, 8);

          // Play studio MP3 number ("one.mp3" .. "five.mp3")
          const numSpeech = ctx.speakPhrase(numTitle, numWord);

          if (myNum === count) {
            solved = true;
            // Wait for the final number audio to finish cleanly
            await numSpeech;
            if (!mounted) return;

            ctx.playTrink();
            GE.spawnCelebration(field, 18);

            // User decision: BOTH! First plural sentence via Web Speech API, THEN studio praise MP3!
            const praise = GE.pickRandomPraise();
            ctx.setFeedback(totalPhrase, null);
            await ctx.speakPhrase(totalPhrase, null);
            if (!mounted) return;

            ctx.markSolved(praise.text, praise.key);
          } else {
            ctx.playTrink();
          }
        };

        el.addEventListener('pointerdown', onTap);
        activeCleanups.push(() => el.removeEventListener('pointerdown', onTap));
        field.appendChild(el);
      });

      activeCleanups.push(() => { mounted = false; });

      // Initial gentle prompt via Web Speech API (zero new assets)
      const introText = q.prompt || `Let's count the ${plural}!`;
      ctx.playPrompt(introText, q.audioKey || null);
    },

    replay(q, ctx) {
      const count = Math.min(5, Math.max(1, q.count || 3));
      const singular = q.singular || (q.cardId || 'apple').replace(/_/g, ' ');
      const plural = q.plural || (singular + 's');
      const introText = q.prompt || `Let's count the ${plural}!`;
      ctx.playPrompt(introText, q.audioKey || null);
    },

    cleanup() {
      runCleanup();
    }
  });
})();
