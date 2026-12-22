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

  const COLOR_HEX = {
    red: '#EF4444',
    blue: '#3B82F6',
    yellow: '#FACC15',
    green: '#22C55E',
    orange: '#F97316',
    purple: '#A855F7',
    pink: '#EC4899',
    brown: '#92400E'
  };

  function renderNodeContent(nodeEl, item, ctx) {
    if (item.type === 'sfx') {
      nodeEl.classList.add('line-sfx-node');
      nodeEl.innerHTML = `<span class="line-sfx-icon">🔊</span>`;
    } else if (item.type === 'color') {
      const hex = COLOR_HEX[item.color] || item.color || '#3B82F6';
      nodeEl.classList.add('line-color-node');
      nodeEl.innerHTML = `
        <span class="line-color-blob" style="background:${hex};"></span>
        <span class="line-color-label">${(item.label || item.color || '').toUpperCase()}</span>
      `;
    } else {
      nodeEl.innerHTML = `<img src="${ctx.getCardImageSrc(item.cardId)}" alt="" draggable="false" />`;
    }
  }

  function playItemAudio(item, ctx) {
    if (item.type === 'sfx' && item.sfxKey) {
      ctx.playOptionalSfx(item.sfxKey);
      return;
    }
    if (item.audioKey) {
      ctx.speakPhrase(item.label || item.cardId || '', item.audioKey);
      return;
    }
    if (item.cardId) {
      const meta = GE.getCardMeta(item.cardId);
      ctx.speakPhrase(meta.prompt, meta.audioKey);
    }
  }

  GE.registerMode('line_match', {
    mount(stageEl, q, ctx) {
      runCleanup();
      let mounted = true;
      let solved = false;
      const pairs = q.pairs || [];
      const matchedIds = new Set();
      let activeLine = null;
      let startSide = null;
      let startPairId = null;
      let startNode = null;
      let activePointerId = null;
      let pointerMoved = false;
      let downX = 0;
      let downY = 0;
      const fixedLines = []; // { leftEl, rightEl, lineEl, color }

      stageEl.className = 'cards-stage custom-mode line-stage';
      stageEl.innerHTML = `
        <svg id="line-svg" class="line-svg" aria-hidden="true"></svg>
        <div id="line-col-left" class="line-col"></div>
        <div id="line-col-right" class="line-col"></div>
      `;

      const svgEl = stageEl.querySelector('#line-svg');
      const leftCol = stageEl.querySelector('#line-col-left');
      const rightCol = stageEl.querySelector('#line-col-right');

      const leftItems = GE.shuffleArray(pairs.map((p) => ({ pairId: p.id, ...p.left, recastText: p.recastText, recastAudioKey: p.recastAudioKey })));
      const rightItems = GE.shuffleArray(pairs.map((p) => ({ pairId: p.id, ...p.right, recastText: p.recastText, recastAudioKey: p.recastAudioKey })));

      const linePalette = ['#22C55E', '#3B82F6', '#F59E0B', '#EC4899'];

      const getAnchorPoint = (el, side) => {
        const stageRect = stageEl.getBoundingClientRect();
        const r = el.getBoundingClientRect();
        return {
          x: (side === 'left' ? r.right - 2 : r.left + 2) - stageRect.left,
          y: r.top + r.height / 2 - stageRect.top
        };
      };

      const updateLinePath = (lineEl, x1, y1, x2, y2) => {
        const dx = Math.abs(x2 - x1) * 0.45;
        const c1x = x1 + (x2 >= x1 ? dx : -dx);
        const c2x = x2 - (x2 >= x1 ? dx : -dx);
        lineEl.setAttribute('d', `M ${x1} ${y1} C ${c1x} ${y1}, ${c2x} ${y2}, ${x2} ${y2}`);
      };

      const redrawFixedLines = () => {
        fixedLines.forEach((f) => {
          const a = getAnchorPoint(f.leftEl, 'left');
          const b = getAnchorPoint(f.rightEl, 'right');
          updateLinePath(f.lineEl, a.x, a.y, b.x, b.y);
        });
      };

      const createSvgPath = (strokeColor, extraClass = '') => {
        const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        path.setAttribute('fill', 'none');
        path.setAttribute('stroke', strokeColor);
        path.setAttribute('stroke-width', '10');
        path.setAttribute('stroke-linecap', 'round');
        if (extraClass) path.setAttribute('class', extraClass);
        svgEl.appendChild(path);
        return path;
      };

      const findOppositeNode = (clientX, clientY, targetSide) => {
        const col = targetSide === 'left' ? leftCol : rightCol;
        const nodes = col.querySelectorAll('.line-item');
        const tol = 38;
        let best = null;
        let bestDist = Infinity;
        nodes.forEach((n) => {
          if (matchedIds.has(n.dataset.pairId)) return;
          const r = n.getBoundingClientRect();
          if (
            clientX >= r.left - tol && clientX <= r.right + tol &&
            clientY >= r.top - tol && clientY <= r.bottom + tol
          ) {
            const cx = r.left + r.width / 2;
            const cy = r.top + r.height / 2;
            const d = Math.hypot(clientX - cx, clientY - cy);
            if (d < bestDist) {
              bestDist = d;
              best = n;
            }
          }
        });
        return best;
      };

      const buildNode = (item, side) => {
        const node = document.createElement('div');
        node.className = `line-item side-${side}`;
        node.dataset.pairId = item.pairId;
        node.dataset.side = side;
        renderNodeContent(node, item, ctx);

        const dot = document.createElement('span');
        dot.className = `line-anchor anchor-${side}`;
        node.appendChild(dot);

        const onDown = (e) => {
          if (solved || matchedIds.has(item.pairId) || activePointerId !== null) return;
          if (e.pointerType === 'mouse' && e.button !== 0) return;
          e.preventDefault();
          activePointerId = e.pointerId;
          startSide = side;
          startPairId = item.pairId;
          startNode = node;
          pointerMoved = false;
          downX = e.clientX;
          downY = e.clientY;
          node.classList.add('active-draw');
          try { node.setPointerCapture(e.pointerId); } catch (_) {}

          // Always play audio hint when touching SFX/color/card node
          playItemAudio(item, ctx);

          const p = getAnchorPoint(node, side);
          activeLine = createSvgPath('#F59E0B', 'line-drawing');
          updateLinePath(activeLine, p.x, p.y, p.x, p.y);
        };

        const onMove = (e) => {
          if (e.pointerId !== activePointerId || !activeLine) return;
          e.preventDefault();
          if (Math.hypot(e.clientX - downX, e.clientY - downY) > 10) pointerMoved = true;
          const stageRect = stageEl.getBoundingClientRect();
          const a = getAnchorPoint(startNode, startSide);
          updateLinePath(activeLine, a.x, a.y, e.clientX - stageRect.left, e.clientY - stageRect.top);

          const targetSide = startSide === 'left' ? 'right' : 'left';
          const col = targetSide === 'left' ? leftCol : rightCol;
          col.querySelectorAll('.line-item').forEach((n) => n.classList.remove('drop-hover'));
          const hovered = findOppositeNode(e.clientX, e.clientY, targetSide);
          if (hovered) hovered.classList.add('drop-hover');
        };

        const fadeRemoveLine = (lineEl) => {
          if (!lineEl) return;
          lineEl.style.transition = 'opacity 0.28s ease';
          lineEl.style.opacity = '0';
          setTimeout(() => lineEl.remove(), 300);
        };

        const onUp = (e) => {
          if (e.pointerId !== activePointerId) return;
          e.preventDefault();
          try { node.releasePointerCapture(e.pointerId); } catch (_) {}

          const targetSide = startSide === 'left' ? 'right' : 'left';
          const targetNode = pointerMoved ? findOppositeNode(e.clientX, e.clientY, targetSide) : null;

          leftCol.querySelectorAll('.line-item').forEach((n) => n.classList.remove('drop-hover', 'active-draw'));
          rightCol.querySelectorAll('.line-item').forEach((n) => n.classList.remove('drop-hover', 'active-draw'));

          const lineToResolve = activeLine;
          const sSide = startSide;
          const sNode = startNode;
          const sPairId = startPairId;
          activeLine = null;
          activePointerId = null;
          startNode = null;

          if (targetNode && targetNode.dataset.pairId === sPairId) {
            // Correct match!
            matchedIds.add(sPairId);
            const leftEl = sSide === 'left' ? sNode : targetNode;
            const rightEl = sSide === 'right' ? sNode : targetNode;
            leftEl.classList.add('matched');
            rightEl.classList.add('matched');

            const strokeColor = linePalette[(matchedIds.size - 1) % linePalette.length];
            lineToResolve.setAttribute('stroke', strokeColor);
            lineToResolve.classList.remove('line-drawing');
            lineToResolve.classList.add('line-locked');
            const a = getAnchorPoint(leftEl, 'left');
            const b = getAnchorPoint(rightEl, 'right');
            updateLinePath(lineToResolve, a.x, a.y, b.x, b.y);
            fixedLines.push({ leftEl, rightEl, lineEl: lineToResolve });

            ctx.playTrink();
            GE.spawnCelebration(targetNode, 12);

            const pairObj = pairs.find((p) => p.id === sPairId) || {};
            const targetCardId = pairObj.right && pairObj.right.cardId ? pairObj.right.cardId : null;
            const targetMeta = targetCardId ? GE.getCardMeta(targetCardId) : {};
            const fbText = pairObj.recastText || targetMeta.recastText || null;
            const fbKey = pairObj.recastAudioKey || targetMeta.recastAudioKey || null;

            if (matchedIds.size === pairs.length) {
              solved = true;
              const praise = GE.pickRandomPraise();
              ctx.markSolved(fbText || praise.text, fbKey || praise.key);
            } else if (fbText && ctx.getSettings().recast) {
              ctx.setFeedback(fbText, fbKey);
              ctx.speakPhrase(fbText, fbKey);
            }
          } else {
            // Errorless learning: fade away silently!
            fadeRemoveLine(lineToResolve);
          }
        };

        const onCancel = (e) => {
          if (e.pointerId !== activePointerId) return;
          if (activeLine) fadeRemoveLine(activeLine);
          activeLine = null;
          activePointerId = null;
          leftCol.querySelectorAll('.line-item').forEach((n) => n.classList.remove('drop-hover', 'active-draw'));
          rightCol.querySelectorAll('.line-item').forEach((n) => n.classList.remove('drop-hover', 'active-draw'));
        };

        node.addEventListener('pointerdown', onDown);
        node.addEventListener('pointermove', onMove);
        node.addEventListener('pointerup', onUp);
        node.addEventListener('pointercancel', onCancel);

        activeCleanups.push(() => {
          node.removeEventListener('pointerdown', onDown);
          node.removeEventListener('pointermove', onMove);
          node.removeEventListener('pointerup', onUp);
          node.removeEventListener('pointercancel', onCancel);
        });

        return node;
      };

      leftItems.forEach((item) => leftCol.appendChild(buildNode(item, 'left')));
      rightItems.forEach((item) => rightCol.appendChild(buildNode(item, 'right')));

      const onResize = () => {
        if (!mounted) return;
        redrawFixedLines();
      };
      window.addEventListener('resize', onResize);
      activeCleanups.push(() => window.removeEventListener('resize', onResize));
      activeCleanups.push(() => { mounted = false; });

      // Gentle start audio cue (for sound line match, play first sfx or prompt)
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
