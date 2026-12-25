(function () {
  'use strict';

  const STORAGE_KEY = 'pamir_app_state_v1';
  const SCHEMA_VERSION = 1;

  const DEFAULT_SETTINGS = {
    recast: true,
    praise: true,
    autoRepeat: true,
    rate: 0.85,
    timeLimitMin: 15,
    micAllowed: true,
    sequenceLength: 2,
    showDailyPicks: true
  };

  const MODE_PROFILES = {
    starter: ['shadow-match', 'wipe-reveal', 'drag-sort', 'count-together'],
    active: ['shadow-match', 'wipe-reveal', 'drag-sort', 'line-match', 'count-together', 'odd-one-out', 'listen-sequence', 'action-wheel'],
    all: null
  };

  function safeParse(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (_) {
      return fallback;
    }
  }

  function buildDefaultEnabledModes() {
    const map = {};
    const catalog = (window.ModeRegistry && window.ModeRegistry.MODES) || [];
    catalog.forEach((m) => {
      map[m.id] = m.defaultEnabled !== false;
    });
    return map;
  }

  function loadState() {
    const existing = safeParse(STORAGE_KEY, null);
    if (existing && existing.schemaVersion === SCHEMA_VERSION) {
      return {
        schemaVersion: SCHEMA_VERSION,
        settings: Object.assign({}, DEFAULT_SETTINGS, existing.settings || {}),
        enabledModes: Object.assign({}, buildDefaultEnabledModes(), existing.enabledModes || {}),
        hiddenLevels: Array.isArray(existing.hiddenLevels) ? existing.hiddenLevels : safeParse('pamir_hidden_levels', []),
        stars: existing.stars || safeParse('pamir_stars', {}),
        progressLog: existing.progressLog || safeParse('pamir_progress', {}),
        recentQuestions: existing.recentQuestions || safeParse('pamir_recent_q', {}),
        customLevels: Array.isArray(existing.customLevels) ? existing.customLevels : safeParse('pamir_custom_levels', []),
        activeGroup: existing.activeGroup || 'all'
      };
    }

    // Lossless migration from legacy individual localStorage keys
    const migrated = {
      schemaVersion: SCHEMA_VERSION,
      settings: Object.assign({}, DEFAULT_SETTINGS, safeParse('pamir_settings', {})),
      enabledModes: buildDefaultEnabledModes(),
      hiddenLevels: safeParse('pamir_hidden_levels', []),
      stars: safeParse('pamir_stars', {}),
      progressLog: safeParse('pamir_progress', {}),
      recentQuestions: safeParse('pamir_recent_q', {}),
      customLevels: safeParse('pamir_custom_levels', []),
      activeGroup: 'all'
    };
    saveState(migrated);
    return migrated;
  }

  function saveState(state) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      // Mirror legacy keys for backwards compatibility
      localStorage.setItem('pamir_settings', JSON.stringify(state.settings));
      localStorage.setItem('pamir_hidden_levels', JSON.stringify(state.hiddenLevels));
      localStorage.setItem('pamir_stars', JSON.stringify(state.stars));
      localStorage.setItem('pamir_progress', JSON.stringify(state.progressLog));
      localStorage.setItem('pamir_recent_q', JSON.stringify(state.recentQuestions));
      localStorage.setItem('pamir_custom_levels', JSON.stringify(state.customLevels));
    } catch (_) {}
  }

  let state = loadState();
  const listeners = new Set();

  function notify() {
    listeners.forEach((fn) => {
      try { fn(state); } catch (_) {}
    });
  }

  const store = {
    SCHEMA_VERSION,
    getState: () => state,
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    persist() {
      saveState(state);
      notify();
    },
    isModeEnabled(modeId) {
      if (!modeId) return true;
      if (state.enabledModes[modeId] === undefined) return true;
      return !!state.enabledModes[modeId];
    },
    setModeEnabled(modeId, enabled) {
      state.enabledModes[modeId] = !!enabled;
      saveState(state);
      notify();
    },
    setGroupModesEnabled(groupId, enabled) {
      const catalog = (window.ModeRegistry && window.ModeRegistry.MODES) || [];
      catalog.forEach((m) => {
        if (m.group === groupId) {
          state.enabledModes[m.id] = !!enabled;
        }
      });
      saveState(state);
      notify();
    },
    applyModeProfile(profileId) {
      const catalog = (window.ModeRegistry && window.ModeRegistry.MODES) || [];
      const allowList = MODE_PROFILES[profileId];
      if (allowList === undefined) return;
      const allowSet = allowList ? new Set(allowList) : null;
      catalog.forEach((m) => {
        state.enabledModes[m.id] = allowSet ? allowSet.has(m.id) : true;
      });
      saveState(state);
      notify();
    },
    setActiveGroup(groupId) {
      state.activeGroup = groupId || 'all';
      saveState(state);
      notify();
    },
    resetProgress() {
      state.stars = {};
      state.progressLog = {};
      state.recentQuestions = {};
      saveState(state);
      notify();
    }
  };

  window.SettingsStore = store;
})();
