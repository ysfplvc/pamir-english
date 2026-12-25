(function () {
  'use strict';

  function hashString(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function seededShuffle(arr, seed) {
    const copy = [...arr];
    let s = seed || 1;
    const nextRand = () => {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      return s / 4294967296;
    };
    for (let i = copy.length - 1; i > 0; i--) {
      const j = Math.floor(nextRand() * (i + 1));
      [copy[i], copy[j]] = [copy[j], copy[i]];
    }
    return copy;
  }

  function getTodayKey() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function renderDailyPicks(allowedLevels, onStartLevel) {
    const bar = document.getElementById('daily-picks-bar');
    const MR = window.ModeRegistry;
    const store = window.SettingsStore;
    if (!bar || !MR || !store) return;

    const st = store.getState();
    if (st.settings && st.settings.showDailyPicks === false) {
      bar.classList.remove('visible');
      bar.innerHTML = '';
      return;
    }

    // Collect active implemented modes that have at least one playable level
    const playableModes = MR.MODES.filter((m) => m.implemented && store.isModeEnabled(m.id)).map((m) => {
      const lvls = allowedLevels.filter((l) => {
        const meta = MR.getLevelModeMeta(l);
        return meta && meta.id === m.id;
      });
      return lvls.length ? { mode: m, levels: lvls } : null;
    }).filter(Boolean);

    if (!playableModes.length) {
      bar.classList.remove('visible');
      bar.innerHTML = '';
      return;
    }

    const seed = hashString(getTodayKey());
    const shuffled = seededShuffle(playableModes, seed);

    // Prefer distinct groups first, then fill up to 3
    const picked = [];
    const usedGroups = new Set();
    for (const entry of shuffled) {
      if (picked.length >= 3) break;
      if (!usedGroups.has(entry.mode.group)) {
        usedGroups.add(entry.mode.group);
        picked.push(entry);
      }
    }
    for (const entry of shuffled) {
      if (picked.length >= 3) break;
      if (!picked.includes(entry)) picked.push(entry);
    }

    bar.innerHTML = `
      <div class="daily-picks-label">Bugün Ne Oynayalım? ⭐</div>
      <div class="daily-picks-chips"></div>
    `;
    const chipsWrap = bar.querySelector('.daily-picks-chips');
    picked.forEach((entry, idx) => {
      const targetLvl = entry.levels[(seed + idx) % entry.levels.length];
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'daily-chip';
      chip.innerHTML = `<span class="daily-chip-icon">${entry.mode.icon}</span><span class="daily-chip-text">${entry.mode.tr}</span>`;
      chip.onclick = () => onStartLevel(targetLvl);
      chipsWrap.appendChild(chip);
    });
    bar.classList.add('visible');
  }

  function renderHomeView(opts) {
    const {
      allLevels,
      hiddenLevels,
      stars,
      onStartLevel
    } = opts;

    const MR = window.ModeRegistry;
    const store = window.SettingsStore;
    const tabsWrap = document.getElementById('mode-group-tabs');
    const grid = document.getElementById('level-grid');
    if (!grid) return;

    const state = store ? store.getState() : { activeGroup: 'all' };

    // Filter out individually hidden levels AND disabled/unimplemented mode levels
    const allowedLevels = allLevels.filter((lvl) => {
      if (hiddenLevels.includes(lvl.id)) return false;
      if (MR && !MR.isLevelAllowedByMode(lvl)) return false;
      return true;
    });

    renderDailyPicks(allowedLevels, onStartLevel);

    // Preserve exact original order: classic levels stay first, new interactive modes follow
    const groupCounts = { all: allowedLevels.length };
    allowedLevels.forEach((lvl) => {
      const g = MR ? MR.getLevelGroup(lvl) : 'classic';
      groupCounts[g] = (groupCounts[g] || 0) + 1;
    });

    // Ensure activeGroup still has visible items; otherwise fall back to 'all'
    let activeGroup = state.activeGroup || 'all';
    if (activeGroup !== 'all' && !groupCounts[activeGroup]) {
      activeGroup = 'all';
      if (store) store.setActiveGroup('all');
    }

    // Render group tabs (only show groups that currently have >=1 playable level for the child)
    if (tabsWrap && MR) {
      tabsWrap.innerHTML = '';
      MR.GROUPS.forEach((grp) => {
        const count = groupCounts[grp.id] || 0;
        if (grp.id !== 'all' && count === 0) return;

        const btn = document.createElement('button');
        btn.className = `group-pill${activeGroup === grp.id ? ' active' : ''}`;
        btn.style.setProperty('--pill-color', grp.color);
        btn.innerHTML = `<span class="group-pill-icon">${grp.icon}</span><span>${grp.tr}</span><span class="group-pill-count">${count}</span>`;
        btn.onclick = () => {
          if (store) store.setActiveGroup(grp.id);
          renderHomeView(opts);
        };
        tabsWrap.appendChild(btn);
      });
    }

    const filtered = activeGroup === 'all'
      ? allowedLevels
      : allowedLevels.filter((lvl) => (MR ? MR.getLevelGroup(lvl) : 'classic') === activeGroup);

    grid.innerHTML = '';
    if (!filtered.length) {
      grid.innerHTML = '<p style="color:var(--muted);padding:20px;">Bu grupta aktif bölüm yok. Ebeveyn Panelinden (🔒) modları veya bölümleri açabilirsiniz.</p>';
      return;
    }

    filtered.forEach((lvl, idx) => {
      const card = document.createElement('div');
      card.className = 'level-card';
      const starCount = stars[lvl.id] || 0;
      const modeMeta = MR ? MR.getLevelModeMeta(lvl) : null;
      const badgeText = lvl.badge || (modeMeta ? `${modeMeta.icon} ${modeMeta.title}` : '');
      card.innerHTML = `
        ${badgeText ? `<span class="level-badge">${badgeText}</span>` : ''}
        <div class="level-icon-box" style="background:${lvl.color || '#E0F2FE'}">
          <img src="${lvl.icon}" alt="${lvl.title}" />
        </div>
        <div class="level-num">Bölüm ${idx + 1}</div>
        <div class="level-title">${lvl.title}</div>
        <div class="level-stars">${starCount > 0 ? '⭐'.repeat(Math.min(starCount, 3)) : ''}</div>
      `;
      card.onclick = () => onStartLevel(lvl);
      grid.appendChild(card);
    });
  }

  window.ModeSelectorUI = {
    renderHomeView
  };
})();
