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

  GE.registerMode('preposition-play', {
    mount(stageEl, q, ctx) {
      runCleanup();
      let mounted = true;
      let solved = false;

      const scene = q.scene === 'table' ? 'table' : 'box';
      const targetPos = q.targetPosition; // 'in' | 'on' | 'under' | 'behind'
      const cardId = q.cardId || 'cat';
      const cardSrc = ctx.getCardImageSrc(cardId);

      // 3 distinct spatial zones per scene
      const zones = scene === 'table'
        ? [
            { id: 'on', label: 'ON', cls: 'zone-table-on' },
            { id: 'under', label: 'UNDER', cls: 'zone-table-under' },
            { id: 'behind', label: 'BEHIND', cls: 'zone-table-behind' }
          ]
        : [
            { id: 'on', label: 'ON', cls: 'zone-box-on' },
            { id: 'in', label: 'IN', cls: 'zone-box-in' },
            { id: 'behind', label: 'BEHIND', cls: 'zone-box-behind' }
          ];

      const propHtml = scene === 'table'
        ? `
          <div class="prep-prop-table" aria-hidden="true">
            <div class="table-top-surface"></div>
            <div class="table-leg leg-left"></div>
            <div class="table-leg leg-right"></div>
          </div>
        `
        : `
          <div class="prep-prop-box" aria-hidden="true">
            <div class="box-back-wall"></div>
            <div class="box-flap-left"></div>
            <div class="box-flap-right"></div>
            <div class="box-front-wall"><span>📦</span></div>
          </div>
        `;

      stageEl.className = 'cards-stage custom-mode prep-stage';
      stageEl.innerHTML = `
        <div class="prep-scene scene-${scene}" id="prep-scene">
          ${propHtml}
          <div id="prep-placed-card" class="prep-placed-card">
            <img src="${cardSrc}" alt="" draggable="false" />
          </div>
          ${zones.map((z) => `
            <div class="prep-zone ${z.cls}" data-pos="${z.id}" aria-label="${z.label}">
              <span class="prep-zone-dot"></span>
            </div>
          `).join('')}
        </div>
        <div class="prep-tray">
          <div id="prep-drag-card" class="flashcard prep-drag-card">
            <img src="${cardSrc}" alt="" draggable="false" />
          </div>
        </div>
      `;

      const sceneEl = stageEl.querySelector('#prep-scene');
      const placedEl = stageEl.querySelector('#prep-placed-card');
      const dragCard = stageEl.querySelector('#prep-drag-card');
      const zoneEls = [...stageEl.querySelectorAll('.prep-zone')];

      const completePlacement = (zoneEl) => {
        if (solved || !mounted) return;
        solved = true;
        zoneEls.forEach((z) => {
          z.dataset.disabled = '1';
          if (z !== zoneEl) z.classList.add('hidden-zone');
          else z.classList.add('matched-zone');
        });

        dragCard.style.transition = 'opacity 0.2s ease, transform 0.2s ease';
        dragCard.style.opacity = '0';
        dragCard.style.pointerEvents = 'none';

        placedEl.className = `prep-placed-card visible pos-${scene}-${targetPos}`;
        GE.spawnCelebration(zoneEl, 18);

        const praise = GE.pickRandomPraise();
        ctx.markSolved(q.recastText || praise.text, q.recastAudioKey || praise.key);
      };

      // Support direct tap on drop zones too (helpful for 3-4yo motor accessibility)
      zoneEls.forEach((zEl) => {
        const onZoneTap = (e) => {
          e.preventDefault();
          if (!mounted || solved) return;
          if (zEl.dataset.pos === targetPos) {
            completePlacement(zEl);
          }
        };
        zEl.addEventListener('pointerdown', onZoneTap);
        activeCleanups.push(() => zEl.removeEventListener('pointerdown', onZoneTap));
      });

      const detach = GE.makeDraggable(dragCard, {
        getDropZones: () => zoneEls,
        tolerance: 40,
        canDrag: () => !solved && mounted,
        onDrop: (zone) => {
          if (solved || zone.dataset.pos !== targetPos) {
            // Errorless learning: smooth spring-back!
            return false;
          }
          completePlacement(zone);
          return true;
        }
      });

      activeCleanups.push(detach);
      activeCleanups.push(() => { mounted = false; });

      ctx.playPrompt(q.prompt, q.audioKey || null);
    },

    replay(q, ctx) {
      ctx.playPrompt(q.prompt, q.audioKey || null);
    },

    cleanup() {
      runCleanup();
    }
  });
})();
