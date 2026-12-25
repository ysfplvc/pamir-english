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

  GE.registerMode('listen-sequence', {
    mount(stageEl, q, ctx) {
      runCleanup();
      let mounted = true;
      let solved = false;
      let isPlaying = true;
      let stepIdx = 0;
      let seqToken = 0;
      let hintTimer = null;

      const settings = ctx.getSettings ? ctx.getSettings() : {};
      const desiredLen = Number(settings.sequenceLength) === 3 ? 3 : 2;
      const fullSeq = q.sequence || [];
      const targetSeq = fullSeq.slice(0, Math.min(desiredLen, fullSeq.length));

      // Display 3 cards for length 2, or 4 cards for length 3
      const cardCount = desiredLen === 3 ? 4 : 3;
      const pool = [...new Set([...targetSeq, ...(q.distractors || [])])].slice(0, cardCount);
      const displayCards = GE.shuffleArray(pool);

      stageEl.className = 'cards-stage custom-mode seq-stage';
      stageEl.innerHTML = `
        <div class="seq-controls">
          <button id="seq-replay-btn" class="seq-replay-btn" type="button">Tekrar Dinle 🔊</button>
        </div>
        <div id="seq-cards" class="seq-cards count-${displayCards.length}"></div>
      `;

      const replayBtn = stageEl.querySelector('#seq-replay-btn');
      const cardsWrap = stageEl.querySelector('#seq-cards');
      const cardMap = new Map();

      const clearHighlights = () => {
        cardMap.forEach((el) => el.classList.remove('seq-playing', 'seq-hint'));
      };

      const playTargetSequence = async () => {
        if (!mounted || solved) return;
        const myToken = ++seqToken;
        isPlaying = true;
        replayBtn.disabled = true;
        clearHighlights();

        for (let i = 0; i < targetSeq.length; i++) {
          if (!mounted || solved || myToken !== seqToken) return;
          const cid = targetSeq[i];
          const cardEl = cardMap.get(cid);
          const meta = GE.getCardMeta(cid);
          const sfx = (q.sfxMap && q.sfxMap[cid]) || meta.sfxKey || null;

          if (cardEl) cardEl.classList.add('seq-playing');
          if (sfx) {
            await ctx.playOptionalSfx(sfx);
            if (!mounted || solved || myToken !== seqToken) return;
          }
          await ctx.speakPhrase(meta.prompt, meta.audioKey);
          if (cardEl) cardEl.classList.remove('seq-playing');

          if (i < targetSeq.length - 1) {
            await new Promise((r) => setTimeout(r, 350));
          }
        }

        if (!mounted || myToken !== seqToken) return;
        isPlaying = false;
        replayBtn.disabled = false;
      };

      displayCards.forEach((cid) => {
        const el = document.createElement('div');
        el.className = 'flashcard seq-card';
        el.dataset.cardId = cid;
        el.innerHTML = `
          <img src="${ctx.getCardImageSrc(cid)}" alt="" draggable="false" />
          <span class="seq-badge"></span>
        `;

        const onTap = async (e) => {
          e.preventDefault();
          if (!mounted || solved || isPlaying) return;
          if (el.classList.contains('seq-done')) return;

          const expectedId = targetSeq[stepIdx];
          if (cid === expectedId) {
            stepIdx++;
            el.classList.add('seq-done');
            el.classList.remove('seq-hint');
            const badge = el.querySelector('.seq-badge');
            if (badge) badge.textContent = String(stepIdx);

            ctx.playTick(680 + stepIdx * 110, 0.06);
            GE.spawnCelebration(el, 10);

            const meta = GE.getCardMeta(cid);
            const wordSpeech = ctx.speakPhrase(meta.prompt, meta.audioKey);

            if (stepIdx >= targetSeq.length) {
              solved = true;
              replayBtn.disabled = true;
              await wordSpeech;
              if (!mounted) return;
              const praise = GE.pickRandomPraise();
              ctx.markSolved(praise.text, praise.key);
            }
          } else {
            // Errorless learning: do NOT reset progress! Calmly speak tapped card & gently hint expected card
            const wrongMeta = GE.getCardMeta(cid);
            ctx.speakPhrase(wrongMeta.prompt, wrongMeta.audioKey);
            const expectedEl = cardMap.get(expectedId);
            if (expectedEl) {
              expectedEl.classList.remove('seq-hint');
              void expectedEl.offsetWidth;
              expectedEl.classList.add('seq-hint');
              clearTimeout(hintTimer);
              hintTimer = setTimeout(() => expectedEl.classList.remove('seq-hint'), 900);
            }
          }
        };

        el.addEventListener('pointerdown', onTap);
        activeCleanups.push(() => el.removeEventListener('pointerdown', onTap));
        cardsWrap.appendChild(el);
        cardMap.set(cid, el);
      });

      const onReplayClick = () => {
        if (!mounted || solved || isPlaying) return;
        playTargetSequence();
      };
      replayBtn.addEventListener('click', onReplayClick);
      activeCleanups.push(() => replayBtn.removeEventListener('click', onReplayClick));

      const onVis = () => {
        if (document.hidden) {
          seqToken++;
          ctx.cancelAudio();
          clearHighlights();
          isPlaying = false;
          if (!solved) replayBtn.disabled = false;
        }
      };
      document.addEventListener('visibilitychange', onVis);
      activeCleanups.push(() => document.removeEventListener('visibilitychange', onVis));

      this._replayFn = playTargetSequence;
      activeCleanups.push(() => {
        mounted = false;
        seqToken++;
        clearTimeout(hintTimer);
      });

      playTargetSequence();
    },

    replay() {
      if (typeof this._replayFn === 'function') this._replayFn();
    },

    cleanup() {
      runCleanup();
    }
  });
})();
