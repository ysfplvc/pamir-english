(function () {
  'use strict';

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
