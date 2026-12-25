(function () {
  'use strict';

  function renderParentModesTab(onChanged) {
    const container = document.getElementById('modes-toggle-container');
    const MR = window.ModeRegistry;
    const store = window.SettingsStore;
    if (!container || !MR || !store) return;

    container.innerHTML = '';

    // 3 one-tap preset profiles at top of Modes tab
    const presetBar = document.createElement('div');
    presetBar.className = 'parent-preset-bar';
    presetBar.innerHTML = `
      <span class="parent-preset-title">Hazır Profiller:</span>
      <button type="button" class="btn btn-sm preset-btn" data-profile="starter">🌱 Başlangıç (4 Mod)</button>
      <button type="button" class="btn btn-sm preset-btn" data-profile="active">🚀 Aktif Keşif (8 Mod)</button>
      <button type="button" class="btn btn-sm btn-primary preset-btn" data-profile="all">✨ Tüm Modlar (16 Mod)</button>
    `;
    presetBar.querySelectorAll('.preset-btn').forEach((btn) => {
      btn.onclick = () => {
        store.applyModeProfile(btn.dataset.profile);
        renderParentModesTab(onChanged);
        if (onChanged) onChanged();
      };
    });
    container.appendChild(presetBar);

    const modeGroups = MR.GROUPS.filter((g) => g.id !== 'all' && g.id !== 'classic');

    modeGroups.forEach((grp) => {
      const modesInGroup = MR.MODES.filter((m) => m.group === grp.id);
      const section = document.createElement('div');
      section.className = 'parent-mode-group';

      const header = document.createElement('div');
      header.className = 'parent-mode-group-header';
      header.innerHTML = `
        <div style="display:flex;align-items:center;gap:8px;">
          <span style="font-size:1.2rem;">${grp.icon}</span>
          <strong>${grp.tr}</strong>
          <small style="color:var(--muted);">(${grp.title})</small>
        </div>
        <div style="display:flex;gap:6px;">
          <button class="btn btn-sm grp-on">Aç</button>
          <button class="btn btn-sm grp-off">Kapat</button>
        </div>
      `;
      header.querySelector('.grp-on').onclick = () => {
        store.setGroupModesEnabled(grp.id, true);
        renderParentModesTab(onChanged);
        if (onChanged) onChanged();
      };
      header.querySelector('.grp-off').onclick = () => {
        store.setGroupModesEnabled(grp.id, false);
        renderParentModesTab(onChanged);
        if (onChanged) onChanged();
      };
      section.appendChild(header);

      const grid = document.createElement('div');
      grid.className = 'filter-grid';

      modesInGroup.forEach((m) => {
        const enabled = store.isModeEnabled(m.id);
        const item = document.createElement('label');
        item.className = `filter-item${m.implemented ? '' : ' mode-soon'}`;
        item.innerHTML = `
          <span>
            <strong>${m.icon} ${m.title}</strong>
            ${m.implemented ? '' : '<span class="soon-tag">Yakında</span>'}<br/>
            <small style="color:var(--muted);">${m.tr}</small>
          </span>
          <input type="checkbox" ${enabled ? 'checked' : ''} style="width:20px;height:20px;" />
        `;
        item.querySelector('input').onchange = (e) => {
          store.setModeEnabled(m.id, e.target.checked);
          if (onChanged) onChanged();
        };
        grid.appendChild(item);
      });

      section.appendChild(grid);
      container.appendChild(section);
    });
  }

  window.ParentPanelUI = {
    renderParentModesTab
  };
})();
