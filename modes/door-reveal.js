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

  const DOOR_THEMES = [
    { bg: '#F87171', panel: '#EF4444', border: '#DC2626' },
    { bg: '#60A5FA', panel: '#3B82F6', border: '#2563EB' },
    { bg: '#FBBF24', panel: '#F59E0B', border: '#D97706' }
  ];

  GE.registerMode('door-reveal', {
    mount(stageEl, q, ctx) {
      runCleanup();
      let mounted = true;
      let solved = false;
      let busy = false;
      let pulseTimer = null;
      let busyTimer = null;

      const targetId = q.answer;
      const targetMeta = GE.getCardMeta(targetId);
      const cards = GE.shuffleArray(q.cards || [targetId]);
      const doorThemes = GE.shuffleArray(DOOR_THEMES);

      stageEl.className = 'cards-stage custom-mode door-stage';
      stageEl.innerHTML = `<div id="door-row" class="door-row"></div>`;
      const row = stageEl.querySelector('#door-row');

      const playOpeningCue = () => {
        const seq = [
          { type: 'sfx', sfxKey: 'door_knock' },
          { type: 'pause', ms: 180 }
        ];
        if (q.sfxKey) {
          seq.push({ type: 'sfx', sfxKey: q.sfxKey });
          seq.push({ type: 'pause', ms: 160 });
        }
        const promptKey = q.audioKey || targetMeta.whereKey || targetMeta.audioKey;
        const promptText = q.prompt || `Who is behind the door?`;
        seq.push({ type: 'speech', text: promptText, audioKey: promptKey });

        const playBtn = document.getElementById('play-btn');
        if (playBtn) {
          playBtn.classList.add('pulse');
          clearTimeout(pulseTimer);
          pulseTimer = setTimeout(() => playBtn.classList.remove('pulse'), 1400);
        }
        ctx.playSequence(seq);
      };

      cards.forEach((cid, idx) => {
        const theme = doorThemes[idx % doorThemes.length];
        const slot = document.createElement('div');
        slot.className = 'door-slot';
        slot.dataset.cardId = cid;
        slot.innerHTML = `
          <div class="door-behind">
            <img src="${ctx.getCardImageSrc(cid)}" alt="" draggable="false" />
          </div>
          <div class="door-leaf" style="--door-bg:${theme.bg};--door-panel:${theme.panel};--door-border:${theme.border};">
            <div class="door-panel-top"></div>
            <div class="door-knob"></div>
            <div class="door-panel-bot"></div>
          </div>
        `;

        const onTap = async (e) => {
          e.preventDefault();
          if (!mounted || solved || busy || slot.classList.contains('open')) return;

          busy = true;
          ctx.playTick(540, 0.055);
          slot.classList.add('open');

          if (cid === targetId) {
            solved = true;
            slot.classList.add('matched');
            GE.spawnCelebration(slot, 18);

            const fbText = q.recastText || targetMeta.recastText || GE.pickRandomPraise().text;
            const fbKey = q.recastAudioKey || targetMeta.recastAudioKey || GE.pickRandomPraise().key;

            if (q.sfxKey) {
              ctx.playTrink();
              await ctx.playOptionalSfx(q.sfxKey);
              if (!mounted) return;
            }
            ctx.markSolved(fbText, fbKey);
            busy = false;
          } else {
            // Errorless learning: friendly reveal of card name, door stays open so child doesn't repeat
            const otherMeta = GE.getCardMeta(cid);
            ctx.speakPhrase(otherMeta.prompt, otherMeta.audioKey);
            clearTimeout(busyTimer);
            busyTimer = setTimeout(() => { busy = false; }, 260);
          }
        };

        slot.addEventListener('pointerdown', onTap);
        activeCleanups.push(() => slot.removeEventListener('pointerdown', onTap));
        row.appendChild(slot);
      });

      activeCleanups.push(() => {
        mounted = false;
        clearTimeout(pulseTimer);
        clearTimeout(busyTimer);
      });
      playOpeningCue();
    },

    replay(q, ctx) {
      const targetMeta = GE.getCardMeta(q.answer);
      const seq = [
        { type: 'sfx', sfxKey: 'door_knock' },
        { type: 'pause', ms: 160 }
      ];
      if (q.sfxKey) {
        seq.push({ type: 'sfx', sfxKey: q.sfxKey });
        seq.push({ type: 'pause', ms: 150 });
      }
      const promptKey = q.audioKey || targetMeta.whereKey || targetMeta.audioKey;
      const promptText = q.prompt || `Who is behind the door?`;
      seq.push({ type: 'speech', text: promptText, audioKey: promptKey });
      ctx.playSequence(seq);
    },

    cleanup() {
      runCleanup();
    }
  });
})();
