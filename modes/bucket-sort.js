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

  GE.registerMode('bucket_sort', {
    mount(stageEl, q, ctx) {
      runCleanup();
      let mounted = true;
      let solved = false;
      const items = GE.shuffleArray(q.items || []);
      let itemIdx = 0;
      let currentDetach = null;
      let stepTimer = null;
      let flashTimer = null;
      const bucketCounts = {};
      (q.buckets || []).forEach((b) => { bucketCounts[b.id] = 0; });

      stageEl.className = 'cards-stage custom-mode sort-stage';
      stageEl.innerHTML = `
        <div id="sort-buckets" class="sort-buckets"></div>
        <div class="sort-deck-area">
          <div id="sort-card-slot" class="sort-card-slot"></div>
        </div>
      `;

      const bucketsWrap = stageEl.querySelector('#sort-buckets');
      const cardSlot = stageEl.querySelector('#sort-card-slot');

      const bucketEls = [];
      (q.buckets || []).forEach((b) => {
        const el = document.createElement('div');
        el.className = 'sort-bucket';
        el.dataset.bucketId = b.id;
        el.style.setProperty('--bucket-color', b.color || '#3B82F6');
        const iconHtml = b.swatch
          ? `<span class="sort-bucket-swatch" style="background:${b.swatch};"></span>`
          : `<img src="${ctx.getCardImageSrc(b.icon)}" alt="" draggable="false" />`;
        el.innerHTML = `
          <div class="sort-bucket-top">
            ${iconHtml}
            <div class="sort-bucket-label">${b.label}</div>
          </div>
          <div class="sort-bucket-count" id="bcount-${b.id}"></div>
        `;
        // Tapping a basket speaks its category label for learning
        const onBucketClick = () => {
          if (!mounted || solved) return;
          if (b.audioKey) ctx.speakPhrase(b.label, b.audioKey);
          else ctx.speakPhrase(b.label, null);
        };
        el.addEventListener('click', onBucketClick);
        activeCleanups.push(() => el.removeEventListener('click', onBucketClick));
        bucketsWrap.appendChild(el);
        bucketEls.push(el);
      });

      const showCurrentCard = () => {
        if (!mounted || solved) return;
        if (currentDetach) {
          currentDetach();
          currentDetach = null;
        }
        cardSlot.innerHTML = '';

        if (itemIdx >= items.length) {
          solved = true;
          const praise = GE.pickRandomPraise();
          ctx.markSolved(praise.text, praise.key);
          return;
        }

        const item = items[itemIdx];
        const meta = GE.getCardMeta(item.cardId);
        const cardEl = document.createElement('div');
        cardEl.className = 'flashcard sort-card';
        cardEl.innerHTML = `<img src="${ctx.getCardImageSrc(item.cardId)}" alt="" draggable="false" />`;

        currentDetach = GE.makeDraggable(cardEl, {
          getDropZones: () => bucketEls,
          tolerance: 42,
          canDrag: () => !solved && mounted && !cardEl.dataset.busy,
          onDrop: (zone) => {
            if (zone.dataset.bucketId !== item.bucketId) {
              // Errorless learning: smooth spring-back!
              return false;
            }
            cardEl.dataset.busy = '1';
            bucketCounts[item.bucketId] = (bucketCounts[item.bucketId] || 0) + 1;

            // Animate card shrinking smoothly into the basket from where it was dropped
            const curT = (cardEl.style.transform || 'translate3d(0px, 0px, 0px)').replace(/scale\([^)]*\)/g, '').trim();
            const zRect = zone.getBoundingClientRect();
            const cRect = cardEl.getBoundingClientRect();
            const m = curT.match(/translate3d\(\s*([-\d.]+)px,\s*([-\d.]+)px/);
            const baseX = m ? parseFloat(m[1]) : 0;
            const baseY = m ? parseFloat(m[2]) : 0;
            const dx = baseX + (zRect.left + zRect.width / 2) - (cRect.left + cRect.width / 2);
            const dy = baseY + (zRect.top + zRect.height / 2) - (cRect.top + cRect.height / 2);
            cardEl.style.transition = 'transform 0.26s ease-in, opacity 0.26s ease-in';
            cardEl.style.transform = `translate3d(${dx}px, ${dy}px, 0) scale(0.22)`;
            cardEl.style.opacity = '0';

            zone.classList.add('bucket-flash');
            clearTimeout(flashTimer);
            flashTimer = setTimeout(() => zone.classList.remove('bucket-flash'), 450);
            const countEl = zone.querySelector('.sort-bucket-count');
            if (countEl) countEl.textContent = '⭐'.repeat(bucketCounts[item.bucketId]);

            ctx.playTrink();
            GE.spawnCelebration(zone, 12);

            itemIdx++;
            const fbText = item.recastText || meta.recastText || meta.prompt;
            const fbKey = item.recastAudioKey || meta.recastAudioKey || meta.audioKey;

            if (itemIdx >= items.length) {
              solved = true;
              stepTimer = setTimeout(() => {
                if (!mounted) return;
                ctx.markSolved(fbText, fbKey);
              }, 320);
            } else {
              ctx.setFeedback(fbText, fbKey);
              stepTimer = setTimeout(async () => {
                if (!mounted) return;
                await ctx.speakPhrase(fbText, fbKey);
                if (!mounted || solved) return;
                showCurrentCard();
              }, 300);
            }
            return true;
          }
        });

        cardSlot.appendChild(cardEl);
        // Announce the card to sort using existing single-word MP3
        ctx.playPrompt(meta.prompt, meta.audioKey);
      };

      activeCleanups.push(() => {
        mounted = false;
        clearTimeout(stepTimer);
        clearTimeout(flashTimer);
        if (currentDetach) {
          currentDetach();
          currentDetach = null;
        }
      });

      showCurrentCard();
    },

    replay(q, ctx) {
      const card = document.querySelector('#sort-card-slot .sort-card img');
      if (card) {
        const match = (card.getAttribute('src') || '').match(/\/([^/]+)\.png$/);
        if (match) {
          const meta = GE.getCardMeta(match[1]);
          ctx.playPrompt(meta.prompt, meta.audioKey);
          return;
        }
      }
      if (q.prompt) ctx.playPrompt(q.prompt, q.audioKey || null);
    },

    cleanup() {
      runCleanup();
    }
  });
})();
