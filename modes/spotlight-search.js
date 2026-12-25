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

  GE.registerMode('spotlight-search', {
    mount(stageEl, q, ctx) {
      runCleanup();
      let mounted = true;
      let solved = false;
      let activePointerId = null;
      let dwellTimer = null;
      let dwellCardEl = null;
      let movedSinceDown = false;
      let downX = 0;
      let downY = 0;

      const targetId = q.answer;
      const targetMeta = GE.getCardMeta(targetId);
      const cards = GE.shuffleArray(q.cards || [targetId]);

      stageEl.className = 'cards-stage custom-mode spotlight-stage';
      stageEl.innerHTML = `
        <div id="spot-cards" class="spot-cards"></div>
        <div id="spot-mask" class="spot-mask spot-idle" aria-hidden="true"></div>
      `;

      const cardsWrap = stageEl.querySelector('#spot-cards');
      const maskEl = stageEl.querySelector('#spot-mask');

      const cardEls = cards.map((cid) => {
        const el = document.createElement('div');
        el.className = 'flashcard spot-card';
        el.dataset.cardId = cid;
        el.innerHTML = `
          <img src="${ctx.getCardImageSrc(cid)}" alt="" draggable="false" />
          <div class="spot-dwell-ring"></div>
        `;
        cardsWrap.appendChild(el);
        return el;
      });

      const clearDwell = () => {
        clearTimeout(dwellTimer);
        dwellTimer = null;
        if (dwellCardEl) {
          dwellCardEl.classList.remove('dwelling');
          dwellCardEl = null;
        }
      };

      const setSpotlightPos = (clientX, clientY) => {
        const rect = stageEl.getBoundingClientRect();
        const x = clientX - rect.left;
        const y = clientY - rect.top;
        maskEl.classList.remove('spot-idle');
        maskEl.style.setProperty('--sx', `${x}px`);
        maskEl.style.setProperty('--sy', `${y}px`);
      };

      const findCardUnderPoint = (clientX, clientY) => {
        const pad = 18;
        for (const el of cardEls) {
          const r = el.getBoundingClientRect();
          if (
            clientX >= r.left - pad && clientX <= r.right + pad &&
            clientY >= r.top - pad && clientY <= r.bottom + pad
          ) {
            return el;
          }
        }
        return null;
      };

      const revealSuccess = (el) => {
        if (solved || !mounted) return;
        solved = true;
        clearDwell();
        activePointerId = null;

        maskEl.classList.add('revealed');
        el.classList.add('correct');
        GE.spawnCelebration(el, 18);

        const fbText = q.recastText || targetMeta.recastText || GE.pickRandomPraise().text;
        const fbKey = q.recastAudioKey || targetMeta.recastAudioKey || GE.pickRandomPraise().key;
        ctx.markSolved(fbText, fbKey);
      };

      const updateDwell = (clientX, clientY) => {
        if (solved || !mounted) return;
        const hit = findCardUnderPoint(clientX, clientY);
        if (hit && hit.dataset.cardId === targetId) {
          if (dwellCardEl !== hit) {
            clearDwell();
            dwellCardEl = hit;
            hit.classList.add('dwelling');
            dwellTimer = setTimeout(() => {
              if (mounted && !solved && dwellCardEl === hit) {
                revealSuccess(hit);
              }
            }, 600);
          }
        } else {
          clearDwell();
        }
      };

      const onDown = (e) => {
        if (!mounted || solved || activePointerId !== null) return;
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        e.preventDefault();
        activePointerId = e.pointerId;
        movedSinceDown = false;
        downX = e.clientX;
        downY = e.clientY;
        try { stageEl.setPointerCapture(e.pointerId); } catch (_) {}
        setSpotlightPos(e.clientX, e.clientY);
        updateDwell(e.clientX, e.clientY);
      };

      const onMove = (e) => {
        if (!mounted || solved) return;
        if (e.pointerType === 'mouse' && activePointerId === null) {
          setSpotlightPos(e.clientX, e.clientY);
          return;
        }
        if (e.pointerId !== activePointerId) return;
        e.preventDefault();
        if (Math.hypot(e.clientX - downX, e.clientY - downY) > 14) {
          movedSinceDown = true;
        }
        setSpotlightPos(e.clientX, e.clientY);
        updateDwell(e.clientX, e.clientY);
      };

      const onUp = (e) => {
        if (e.pointerId !== activePointerId) return;
        activePointerId = null;
        try { stageEl.releasePointerCapture(e.pointerId); } catch (_) {}

        if (!mounted || solved) return;
        const hit = findCardUnderPoint(e.clientX, e.clientY);
        if (hit) {
          const cid = hit.dataset.cardId;
          if (cid === targetId) {
            revealSuccess(hit);
            return;
          }
          // Errorless learning: on wrong card tap, gently speak its name and keep searching
          if (!movedSinceDown) {
            const wrongMeta = GE.getCardMeta(cid);
            ctx.speakPhrase(wrongMeta.prompt, wrongMeta.audioKey);
          }
        }
        clearDwell();
      };

      const onCancel = (e) => {
        if (e.pointerId !== activePointerId) return;
        activePointerId = null;
        clearDwell();
      };

      stageEl.addEventListener('pointerdown', onDown);
      stageEl.addEventListener('pointermove', onMove);
      stageEl.addEventListener('pointerup', onUp);
      stageEl.addEventListener('pointercancel', onCancel);

      activeCleanups.push(() => {
        mounted = false;
        clearDwell();
        stageEl.removeEventListener('pointerdown', onDown);
        stageEl.removeEventListener('pointermove', onMove);
        stageEl.removeEventListener('pointerup', onUp);
        stageEl.removeEventListener('pointercancel', onCancel);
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
