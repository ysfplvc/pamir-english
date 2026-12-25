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

  GE.registerMode('pattern-train', {
    mount(stageEl, q, ctx) {
      runCleanup();
      let mounted = true;
      let solved = false;
      let introSeq = 0;

      const cardA = q.patternA;
      const cardB = q.patternB;
      const targetId = q.answer || cardB;
      const metaA = GE.getCardMeta(cardA);
      const metaB = GE.getCardMeta(cardB);
      const options = GE.shuffleArray(q.options || [cardB, cardA]);

      stageEl.className = 'cards-stage custom-mode train-stage';
      stageEl.innerHTML = `
        <div class="train-track-wrap">
          <div id="pattern-train" class="pattern-train">
            <div class="train-wagon filled" data-w="0">
              <img src="${ctx.getCardImageSrc(cardA)}" alt="" draggable="false" />
              <div class="wagon-wheels"><span></span><span></span></div>
            </div>
            <div class="wagon-link"></div>
            <div class="train-wagon filled" data-w="1">
              <img src="${ctx.getCardImageSrc(cardB)}" alt="" draggable="false" />
              <div class="wagon-wheels"><span></span><span></span></div>
            </div>
            <div class="wagon-link"></div>
            <div class="train-wagon filled" data-w="2">
              <img src="${ctx.getCardImageSrc(cardA)}" alt="" draggable="false" />
              <div class="wagon-wheels"><span></span><span></span></div>
            </div>
            <div class="wagon-link"></div>
            <div id="wagon-target" class="train-wagon empty-slot" data-w="3">
              <span class="wagon-qmark">?</span>
              <div class="wagon-wheels"><span></span><span></span></div>
            </div>
            <div class="wagon-link"></div>
            <div class="train-engine" aria-hidden="true">
              <div class="engine-chimney"></div>
              <div class="engine-cab"></div>
              <div class="engine-body"></div>
              <div class="wagon-wheels"><span></span><span></span></div>
            </div>
          </div>
          <div class="train-rails"></div>
        </div>
        <div id="train-options" class="train-options"></div>
      `;

      const trainEl = stageEl.querySelector('#pattern-train');
      const wagons = [...stageEl.querySelectorAll('.train-wagon')];
      const targetWagon = stageEl.querySelector('#wagon-target');
      const optionsWrap = stageEl.querySelector('#train-options');

      const highlightWagon = (idx) => {
        wagons.forEach((w, i) => w.classList.toggle('speaking', i === idx));
      };

      const playIntroPattern = async () => {
        const mySeq = ++introSeq;
        const seqItems = [
          { idx: 0, text: metaA.prompt, key: metaA.audioKey },
          { idx: 1, text: metaB.prompt, key: metaB.audioKey },
          { idx: 2, text: metaA.prompt, key: metaA.audioKey }
        ];
        for (const step of seqItems) {
          if (!mounted || solved || mySeq !== introSeq) { highlightWagon(-1); return; }
          highlightWagon(step.idx);
          await ctx.speakPhrase(step.text, step.key);
        }
        highlightWagon(-1);
        if (!mounted || solved || mySeq !== introSeq) return;
        targetWagon.classList.add('speaking');
        await ctx.speakPhrase(q.prompt || 'What comes next?', q.audioKey || 'mode_pattern_next');
        if (mounted) targetWagon.classList.remove('speaking');
      };

      const handleSuccess = async (sourceEl) => {
        if (solved || !mounted) return;
        solved = true;
        introSeq++;
        highlightWagon(-1);
        targetWagon.dataset.disabled = '1';

        if (sourceEl) {
          sourceEl.style.transition = 'opacity 0.2s ease, transform 0.2s ease';
          sourceEl.style.opacity = '0';
          sourceEl.style.pointerEvents = 'none';
        }
        optionsWrap.querySelectorAll('.train-opt-card').forEach((c) => {
          if (c !== sourceEl) c.classList.add('dimmed');
        });

        targetWagon.classList.remove('empty-slot', 'drop-hover', 'speaking');
        targetWagon.classList.add('filled', 'revealed');
        targetWagon.innerHTML = `
          <img src="${ctx.getCardImageSrc(targetId)}" alt="" draggable="false" />
          <div class="wagon-wheels"><span></span><span></span></div>
        `;

        ctx.playTrink();
        GE.spawnCelebration(targetWagon, 18);

        // Rhythmic A -> B -> A -> B celebration readout!
        const fullSeq = [
          { idx: 0, text: metaA.prompt, key: metaA.audioKey },
          { idx: 1, text: metaB.prompt, key: metaB.audioKey },
          { idx: 2, text: metaA.prompt, key: metaA.audioKey },
          { idx: 3, text: metaB.prompt, key: metaB.audioKey }
        ];
        for (const step of fullSeq) {
          if (!mounted) return;
          highlightWagon(step.idx);
          await ctx.speakPhrase(step.text, step.key);
        }
        highlightWagon(-1);
        if (!mounted) return;

        trainEl.classList.add('chug');
        await ctx.playOptionalSfx('train');
        if (!mounted) return;

        const praise = GE.pickRandomPraise();
        ctx.markSolved(praise.text, praise.key);
      };

      options.forEach((cid) => {
        const optEl = document.createElement('div');
        optEl.className = 'flashcard train-opt-card';
        optEl.dataset.cardId = cid;
        optEl.innerHTML = `<img src="${ctx.getCardImageSrc(cid)}" alt="" draggable="false" />`;

        let downX = 0;
        let downY = 0;
        const onDownTrack = (e) => { downX = e.clientX; downY = e.clientY; };
        const onUpTap = (e) => {
          if (!mounted || solved) return;
          if (Math.hypot(e.clientX - downX, e.clientY - downY) > 12) return;
          if (cid === targetId) {
            handleSuccess(optEl);
          } else {
            const wrongMeta = GE.getCardMeta(cid);
            ctx.speakPhrase(wrongMeta.prompt, wrongMeta.audioKey);
          }
        };
        optEl.addEventListener('pointerdown', onDownTrack);
        optEl.addEventListener('pointerup', onUpTap);
        activeCleanups.push(() => {
          optEl.removeEventListener('pointerdown', onDownTrack);
          optEl.removeEventListener('pointerup', onUpTap);
        });

        const detach = GE.makeDraggable(optEl, {
          getDropZones: () => [targetWagon],
          tolerance: 44,
          canDrag: () => !solved && mounted,
          onDrop: (zone, draggedEl) => {
            if (solved || cid !== targetId) {
              const wrongMeta = GE.getCardMeta(cid);
              ctx.speakPhrase(wrongMeta.prompt, wrongMeta.audioKey);
              return false;
            }
            handleSuccess(draggedEl);
            return true;
          }
        });
        activeCleanups.push(detach);
        optionsWrap.appendChild(optEl);
      });

      this._replayFn = playIntroPattern;
      activeCleanups.push(() => {
        mounted = false;
        introSeq++;
      });

      playIntroPattern();
    },

    replay() {
      if (typeof this._replayFn === 'function') this._replayFn();
    },

    cleanup() {
      runCleanup();
    }
  });
})();
