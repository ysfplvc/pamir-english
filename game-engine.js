(function () {
  'use strict';

  const modeRegistry = new Map();
  const silhouetteCache = new Map();
  let cardMetaCache = null;

  function shuffleArray(arr) {
    const copy = [...arr];
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function registerMode(name, definition) {
    if (!name || !definition) return;
    modeRegistry.set(name, definition);
    if (window.ModeRegistry && typeof window.ModeRegistry.registerHandler === 'function') {
      window.ModeRegistry.registerHandler(name, definition);
    }
  }

  function getMode(name) {
    if (!name) return null;
    if (modeRegistry.has(name)) return modeRegistry.get(name);
    if (window.ModeRegistry && typeof window.ModeRegistry.getHandler === 'function') {
      return window.ModeRegistry.getHandler(name);
    }
    return null;
  }

  function getCardMeta(cardId) {
    if (!cardMetaCache) {
      cardMetaCache = new Map();
      const levels = window.DEFAULT_LEVELS || [];
      for (const lvl of levels) {
        for (const q of lvl.questions || []) {
          const ans = q.answer;
          if (!ans || ans === 'ANY' || cardMetaCache.has(ans)) continue;
          const whereKey = Array.isArray(q.audioKeys)
            ? q.audioKeys.find((k) => k.endsWith('_where'))
            : null;
          cardMetaCache.set(ans, {
            id: ans,
            prompt: q.prompt || ans.replace(/_/g, ' '),
            audioKey: Array.isArray(q.audioKeys) ? q.audioKeys[0] : (q.audioKey || ans),
            whereKey: whereKey || (q.audioKey ? q.audioKey : null),
            recastText: q.recastText || null,
            recastAudioKey: q.recastAudioKey || null,
            sfxKey: q.sfxKey || null
          });
        }
      }
    }
    const found = cardMetaCache.get(cardId);
    if (found) return found;
    return {
      id: cardId,
      prompt: cardId.replace(/_\d+$/, '').replace(/_/g, ' '),
      audioKey: cardId.replace(/_\d+$/, ''),
      whereKey: null,
      recastText: null,
      recastAudioKey: null,
      sfxKey: null
    };
  }

  // --- OFF-SCREEN CANVAS SILHOUETTE EXTRACTOR (ZERO NEW ASSETS) ---
  // Card PNGs are opaque rounded flashcards with a pastel interior and English label at top (~0..25%).
  // Crop to illustration area, flood-fill background color from edges, render foreground in dark slate.
  function createCardSilhouette(cardId, src) {
    const cacheKey = `${cardId}|${src}`;
    if (silhouetteCache.has(cacheKey)) {
      return Promise.resolve(silhouetteCache.get(cacheKey));
    }
    return new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        try {
          const sw = img.naturalWidth || img.width;
          const sh = img.naturalHeight || img.height;
          // Crop inside card border & below label text
          const cx = Math.floor(sw * 0.085);
          const cy = Math.floor(sh * 0.255);
          const cw = Math.max(10, Math.floor(sw * 0.83));
          const ch = Math.max(10, Math.floor(sh * 0.665));

          // Work at a fast, crisp resolution
          const maxDim = 260;
          const scale = Math.min(1, maxDim / Math.max(cw, ch));
          const w = Math.max(10, Math.round(cw * scale));
          const h = Math.max(10, Math.round(ch * scale));

          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          const ctx = canvas.getContext('2d', { willReadFrequently: true });
          ctx.drawImage(img, cx, cy, cw, ch, 0, 0, w, h);

          const imgData = ctx.getImageData(0, 0, w, h);
          const d = imgData.data;

          // Sample corner pixels to estimate pastel background color
          const sampleCoords = [
            [2, 2], [w - 3, 2], [2, h - 3], [w - 3, h - 3],
            [Math.floor(w / 2), 2], [2, Math.floor(h / 2)], [w - 3, Math.floor(h / 2)]
          ];
          const bgSamples = sampleCoords.map(([x, y]) => {
            const i = (y * w + x) * 4;
            return [d[i], d[i + 1], d[i + 2], d[i + 3]];
          });

          const isNearBg = (idx) => {
            const a = d[idx + 3];
            if (a < 32) return true;
            const r = d[idx];
            const g = d[idx + 1];
            const b = d[idx + 2];
            // Very near pure white frame edge
            if (r > 246 && g > 246 && b > 246) return true;
            for (let s = 0; s < bgSamples.length; s++) {
              const br = bgSamples[s][0];
              const bg = bgSamples[s][1];
              const bb = bgSamples[s][2];
              const dist = Math.hypot(r - br, g - bg, b - bb);
              if (dist < 28) return true;
            }
            return false;
          };

          // Flood-fill from all 4 border edges
          const visited = new Uint8Array(w * h);
          const queue = new Int32Array(w * h);
          let head = 0;
          let tail = 0;

          const enqueue = (x, y) => {
            const p = y * w + x;
            if (visited[p]) return;
            visited[p] = 1;
            if (isNearBg(p * 4)) {
              queue[tail++] = p;
            }
          };

          for (let x = 0; x < w; x++) {
            enqueue(x, 0);
            enqueue(x, h - 1);
          }
          for (let y = 1; y < h - 1; y++) {
            enqueue(0, y);
            enqueue(w - 1, y);
          }

          while (head < tail) {
            const p = queue[head++];
            const x = p % w;
            const y = (p - x) / w;
            d[p * 4 + 3] = 0; // transparent background

            if (x > 0) enqueue(x - 1, y);
            if (x < w - 1) enqueue(x + 1, y);
            if (y > 0) enqueue(x, y - 1);
            if (y < h - 1) enqueue(x, y + 1);
          }

          // Count foreground ratio; fallback smoothly if image is too busy/empty
          let fgCount = 0;
          for (let p = 0; p < w * h; p++) {
            const i = p * 4;
            if (d[i + 3] > 20) {
              // Convert foreground pixel to crisp dark slate (#1E293B)
              d[i] = 30;
              d[i + 1] = 41;
              d[i + 2] = 59;
              d[i + 3] = Math.min(255, Math.round(d[i + 3] * 1.05));
              fgCount++;
            }
          }

          const ratio = fgCount / (w * h);
          if (ratio < 0.04 || ratio > 0.94) {
            // Fallback: cropped greyscale darkened version
            ctx.drawImage(img, cx, cy, cw, ch, 0, 0, w, h);
            const fallbackUrl = canvas.toDataURL('image/png');
            const out = { url: fallbackUrl, isFallback: true };
            silhouetteCache.set(cacheKey, out);
            resolve(out);
            return;
          }

          // Trim tight bounding box around silhouette so it centers nicely
          let minX = w, minY = h, maxX = 0, maxY = 0;
          for (let y = 0; y < h; y++) {
            for (let x = 0; x < w; x++) {
              if (d[(y * w + x) * 4 + 3] > 40) {
                if (x < minX) minX = x;
                if (x > maxX) maxX = x;
                if (y < minY) minY = y;
                if (y > maxY) maxY = y;
              }
            }
          }
          ctx.putImageData(imgData, 0, 0);

          const pad = 6;
          const tx = Math.max(0, minX - pad);
          const ty = Math.max(0, minY - pad);
          const tw = Math.min(w - tx, maxX - minX + 1 + pad * 2);
          const th = Math.min(h - ty, maxY - minY + 1 + pad * 2);

          const trimmed = document.createElement('canvas');
          trimmed.width = tw;
          trimmed.height = th;
          trimmed.getContext('2d').drawImage(canvas, tx, ty, tw, th, 0, 0, tw, th);

          const out = { url: trimmed.toDataURL('image/png'), isFallback: false };
          silhouetteCache.set(cacheKey, out);
          resolve(out);
        } catch (e) {
          resolve({ url: src, isFallback: true });
        }
      };
      img.onerror = () => resolve({ url: src, isFallback: true });
      img.src = src;
    });
  }

  // --- TOUCH-FIRST POINTER DRAG & DROP CONTROLLER ---
  // Uses PointerEvents + setPointerCapture + expanded drop hit-test tolerance + errorless spring-back.
  function makeDraggable(el, opts) {
    const {
      getDropZones,        // () => Element[]
      tolerance = 38,      // generous toddler hit-test padding in px
      canDrag = () => true,
      onStart = null,
      onHover = null,      // (zoneEl | null) => void
      onDrop = null        // (zoneEl, el) => boolean | Promise<boolean> (true = accepted, false = spring-back)
    } = opts;

    let activePointerId = null;
    let startX = 0;
    let startY = 0;
    let currentHovered = null;
    let dragging = false;

    el.style.touchAction = 'none';

    const findTargetZone = (clientX, clientY) => {
      const zones = getDropZones ? getDropZones() : [];
      const cardRect = el.getBoundingClientRect();
      const cardCx = cardRect.left + cardRect.width / 2;
      const cardCy = cardRect.top + cardRect.height / 2;

      let bestZone = null;
      let bestScore = -1;

      for (const z of zones) {
        if (!z || z.dataset.disabled === '1') continue;
        const r = z.getBoundingClientRect();
        const expanded = {
          left: r.left - tolerance,
          right: r.right + tolerance,
          top: r.top - tolerance,
          bottom: r.bottom + tolerance
        };

        const ptrInside =
          clientX >= expanded.left && clientX <= expanded.right &&
          clientY >= expanded.top && clientY <= expanded.bottom;
        const centerInside =
          cardCx >= expanded.left && cardCx <= expanded.right &&
          cardCy >= expanded.top && cardCy <= expanded.bottom;

        // Overlap area fallback for larger dragged cards
        const ovW = Math.max(0, Math.min(cardRect.right, r.right) - Math.max(cardRect.left, r.left));
        const ovH = Math.max(0, Math.min(cardRect.bottom, r.bottom) - Math.max(cardRect.top, r.top));
        const overlapArea = ovW * ovH;

        if (ptrInside || centerInside || overlapArea > 900) {
          const zcx = r.left + r.width / 2;
          const zcy = r.top + r.height / 2;
          const dist = Math.hypot(cardCx - zcx, cardCy - zcy);
          const score = (ptrInside ? 1000 : 0) + (centerInside ? 500 : 0) + overlapArea * 0.05 - dist * 0.5;
          if (score > bestScore) {
            bestScore = score;
            bestZone = z;
          }
        }
      }
      return bestZone;
    };

    const springBack = () => {
      el.classList.remove('is-dragging');
      el.style.transition = 'transform 0.34s cubic-bezier(0.34, 1.56, 0.64, 1)';
      el.style.transform = 'translate3d(0px, 0px, 0px) scale(1)';
      setTimeout(() => {
        if (!dragging) {
          el.style.transition = '';
          el.style.zIndex = '';
        }
      }, 360);
    };

    const handleDown = (e) => {
      if (activePointerId !== null || !canDrag()) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      activePointerId = e.pointerId;
      dragging = true;
      startX = e.clientX;
      startY = e.clientY;
      el.style.transition = 'none';
      el.style.zIndex = '50';
      el.classList.add('is-dragging');
      try { el.setPointerCapture(e.pointerId); } catch (_) {}
      if (onStart) onStart(el);
    };

    const handleMove = (e) => {
      if (!dragging || e.pointerId !== activePointerId) return;
      e.preventDefault();
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      el.style.transform = `translate3d(${dx}px, ${dy}px, 0) scale(1.06)`;
      const z = findTargetZone(e.clientX, e.clientY);
      if (z !== currentHovered) {
        if (currentHovered) currentHovered.classList.remove('drop-hover');
        currentHovered = z;
        if (currentHovered) currentHovered.classList.add('drop-hover');
        if (onHover) onHover(currentHovered);
      }
    };

    const handleUp = async (e) => {
      if (!dragging || e.pointerId !== activePointerId) return;
      e.preventDefault();
      dragging = false;
      activePointerId = null;
      try { el.releasePointerCapture(e.pointerId); } catch (_) {}

      const zone = findTargetZone(e.clientX, e.clientY);
      if (currentHovered) {
        currentHovered.classList.remove('drop-hover');
        currentHovered = null;
        if (onHover) onHover(null);
      }

      if (zone && onDrop) {
        const accepted = await onDrop(zone, el);
        if (!accepted) {
          springBack();
        } else {
          el.classList.remove('is-dragging');
        }
      } else {
        springBack();
      }
    };

    const handleCancel = (e) => {
      if (!dragging || e.pointerId !== activePointerId) return;
      dragging = false;
      activePointerId = null;
      if (currentHovered) {
        currentHovered.classList.remove('drop-hover');
        currentHovered = null;
        if (onHover) onHover(null);
      }
      springBack();
    };

    el.addEventListener('pointerdown', handleDown);
    el.addEventListener('pointermove', handleMove);
    el.addEventListener('pointerup', handleUp);
    el.addEventListener('pointercancel', handleCancel);

    return () => {
      el.removeEventListener('pointerdown', handleDown);
      el.removeEventListener('pointermove', handleMove);
      el.removeEventListener('pointerup', handleUp);
      el.removeEventListener('pointercancel', handleCancel);
    };
  }

  // --- CELEBRATION CONFETTI BURST ---
  function spawnCelebration(anchorEl, count = 14) {
    if (!anchorEl) return;
    const rect = anchorEl.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const colors = ['#22C55E', '#F59E0B', '#3B82F6', '#EC4899', '#8B5CF6', '#FACC15'];

    const layer = document.createElement('div');
    layer.className = 'celebrate-layer';
    document.body.appendChild(layer);

    for (let i = 0; i < count; i++) {
      const dot = document.createElement('span');
      dot.className = 'celebrate-dot';
      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.4;
      const dist = 58 + Math.random() * 68;
      const tx = Math.cos(angle) * dist;
      const ty = Math.sin(angle) * dist - 14;
      dot.style.left = `${cx}px`;
      dot.style.top = `${cy}px`;
      dot.style.background = colors[i % colors.length];
      dot.style.setProperty('--tx', `${tx}px`);
      dot.style.setProperty('--ty', `${ty}px`);
      dot.style.width = `${10 + Math.random() * 6}px`;
      dot.style.height = dot.style.width;
      layer.appendChild(dot);
    }

    setTimeout(() => layer.remove(), 900);
  }

  function pickRandomPraise() {
    const praises = [
      { text: 'Good job!', key: 'praise_1' },
      { text: 'Yes! You found it!', key: 'praise_2' },
      { text: 'Great! High five!', key: 'praise_3' },
      { text: 'Wonderful!', key: 'praise_4' }
    ];
    return praises[Math.floor(Math.random() * praises.length)];
  }

  window.GameEngine = {
    registerMode,
    getMode,
    getCardMeta,
    shuffleArray,
    createCardSilhouette,
    makeDraggable,
    spawnCelebration,
    pickRandomPraise
  };
})();
