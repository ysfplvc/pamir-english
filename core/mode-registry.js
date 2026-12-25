(function () {
  'use strict';

  const GROUPS = [
    { id: 'all', title: 'All', tr: 'Tümü', icon: '✨', color: '#1E293B' },
    { id: 'classic', title: 'Word Cards', tr: 'Kelime Kartları', icon: '📚', color: '#0EA5E9' },
    { id: 'discover', title: 'Discover', tr: 'Keşfet ve Aç', icon: '🔍', color: '#8B5CF6' },
    { id: 'match', title: 'Match & Sort', tr: 'Eşleştir ve Sırala', icon: '🧩', color: '#22C55E' },
    { id: 'logic', title: 'Think & Count', tr: 'Düşün ve Say', icon: '🔢', color: '#F59E0B' },
    { id: 'active', title: 'Listen & Move', tr: 'Dinle, Konuş, Hareket', icon: '🎤', color: '#EC4899' }
  ];

  // Single source of truth for all 16 interactive modes (4 groups x 4/5/3)
  const MODES = [
    // Group 1: Discover (Keşfet ve Aç)
    { id: 'shadow-match', legacyMode: 'shadow_match', group: 'discover', title: 'Shadow Match', tr: 'Gölge Eşleştirme', icon: '👤', implemented: true, defaultEnabled: true, levelIds: ['lvl_shadow_1', 'lvl_shadow_2'] },
    { id: 'wipe-reveal', legacyMode: 'wipe_reveal', group: 'discover', title: 'Wipe & Reveal', tr: 'Sil ve Keşfet', icon: '🧽', implemented: true, defaultEnabled: true, levelIds: ['lvl_wipe_1'] },
    { id: 'spotlight-search', legacyMode: 'spotlight_search', group: 'discover', title: 'Spotlight Search', tr: 'Fenerle Bul', icon: '🔦', implemented: true, defaultEnabled: true, levelIds: ['lvl_spotlight_1'] },
    { id: 'door-reveal', legacyMode: 'door_reveal', group: 'discover', title: 'Knock & Open', tr: 'Kapıyı Çal & Aç', icon: '🚪', implemented: true, defaultEnabled: true, levelIds: ['lvl_door_1'] },

    // Group 2: Match & Sort (Eşleştir ve Sırala)
    { id: 'drag-sort', legacyMode: 'bucket_sort', group: 'match', title: 'Drag & Sort', tr: 'Sepete At', icon: '🧺', implemented: true, defaultEnabled: true },
    { id: 'line-match', legacyMode: 'line_match', group: 'match', title: 'Line Match', tr: 'Çizerek Eşleştir', icon: '〰️', implemented: true, defaultEnabled: true },
    { id: 'task-drag', legacyMode: 'routine_task', group: 'match', title: 'Task Helper', tr: 'Görevde Sürükle-Bırak', icon: '🧸', implemented: true, defaultEnabled: true },
    { id: 'mini-memory', legacyMode: 'memory_pairs', group: 'match', title: 'Mini Memory', tr: 'Mini Hafıza Kartları', icon: '🃏', implemented: true, defaultEnabled: true },

    // Group 3: Think & Count (Düşün ve Say)
    { id: 'count-together', legacyMode: 'count_together', group: 'logic', title: 'Count Together', tr: 'Birlikte Say (1-5)', icon: '🔢', implemented: true, defaultEnabled: true, levelIds: ['lvl_count_1'] },
    { id: 'odd-one-out', legacyMode: 'odd_one_out', group: 'logic', title: 'Odd One Out', tr: 'Farklı Olanı Bul', icon: '🔎', implemented: true, defaultEnabled: true, levelIds: ['lvl_odd_1'] },
    { id: 'matrix-2x2', legacyMode: 'matrix_2x2', group: 'logic', title: 'Color + Object 2x2', tr: '2x2 Matris', icon: '🟦', implemented: true, defaultEnabled: true, levelIds: ['lvl_matrix_1'] },
    { id: 'pattern-train', legacyMode: 'pattern_train', group: 'logic', title: 'Pattern Train', tr: 'Örüntü Treni (ABAB)', icon: '🚂', implemented: true, defaultEnabled: true, levelIds: ['lvl_pattern_1'] },
    { id: 'preposition-play', legacyMode: 'preposition_play', group: 'logic', title: 'Preposition Play', tr: 'Yer & Yön Oyunu', icon: '📦', implemented: true, defaultEnabled: true, levelIds: ['lvl_prep_play_1'] },

    // Group 4: Listen, Speak & Move (Dinle, Konuş ve Hareket)
    { id: 'listen-sequence', legacyMode: 'listen_sequence', group: 'active', title: 'Listen Sequence', tr: 'Sırayla Dokun', icon: '🎧', implemented: true, defaultEnabled: true, levelIds: ['lvl_sequence_1'] },
    { id: 'echo-mic', legacyMode: 'echo_mic', group: 'active', title: 'Echo Mic', tr: 'Mikrofonla Tekrar Et', icon: '🎤', implemented: true, defaultEnabled: true, levelIds: ['lvl_echo_1'] },
    { id: 'action-wheel', legacyMode: 'action_wheel', group: 'active', title: 'Action Wheel', tr: 'Hareket Çarkı', icon: '🎡', implemented: true, defaultEnabled: true, levelIds: ['lvl_wheel_1'] }
  ];

  const byId = new Map();
  const byLegacy = new Map();
  const handlers = new Map();

  MODES.forEach((m) => {
    byId.set(m.id, m);
    if (m.legacyMode) byLegacy.set(m.legacyMode, m);
  });

  function resolveModeMeta(modeName) {
    if (!modeName) return null;
    return byId.get(modeName) || byLegacy.get(modeName) || null;
  }

  function registerHandler(name, handler) {
    if (!name || !handler) return;
    handlers.set(name, handler);
    const meta = resolveModeMeta(name);
    if (meta) {
      meta.implemented = true;
      handlers.set(meta.id, handler);
      if (meta.legacyMode) handlers.set(meta.legacyMode, handler);
    }
  }

  function getHandler(name) {
    if (!name) return null;
    if (handlers.has(name)) return handlers.get(name);
    const meta = resolveModeMeta(name);
    if (meta) return handlers.get(meta.id) || handlers.get(meta.legacyMode) || null;
    return null;
  }

  function getLevelModeMeta(lvl) {
    if (!lvl) return null;
    if (lvl.modeId) return resolveModeMeta(lvl.modeId);
    const firstMode = lvl.questions && lvl.questions[0] && lvl.questions[0].mode;
    return resolveModeMeta(firstMode);
  }

  function getLevelGroup(lvl) {
    const meta = getLevelModeMeta(lvl);
    return meta ? meta.group : 'classic';
  }

  function isLevelAllowedByMode(lvl) {
    const meta = getLevelModeMeta(lvl);
    if (!meta) return true; // Classic / custom levels always allowed unless individually hidden
    if (!meta.implemented) return false; // Unimplemented modes stay hidden on child home screen
    if (window.SettingsStore) {
      return window.SettingsStore.isModeEnabled(meta.id);
    }
    return true;
  }

  // Canonical category map for logic modes (excludes ambiguous items like tomato)
  const CARD_CATEGORIES = {
    animals: ['cat', 'dog', 'cow', 'sheep', 'horse', 'rabbit', 'lion', 'elephant', 'monkey', 'bear', 'frog', 'duck', 'owl', 'dinosaur', 'turtle', 'whale', 'giraffe', 'zebra', 'tiger', 'butterfly', 'bee'],
    vehicles: ['car', 'bus', 'digger', 'truck', 'train', 'plane', 'fire_truck', 'boat', 'helicopter', 'tractor', 'police_car', 'ambulance', 'rocket', 'submarine', 'bicycle', 'dump_truck', 'bulldozer'],
    fruits: ['apple', 'banana', 'strawberry', 'orange', 'watermelon', 'grapes', 'pear', 'cherry', 'pineapple', 'blueberry', 'lemon', 'peach', 'avocado'],
    clothes: ['t_shirt', 'shoes', 'hat', 'jacket', 'pants', 'socks', 'pajamas'],
    body: ['head', 'eyes', 'nose', 'mouth', 'ears', 'hair', 'teeth', 'hands', 'feet', 'knees', 'tummy'],
    shapes: ['circle', 'square', 'triangle', 'heart']
  };

  window.ModeRegistry = {
    GROUPS,
    MODES,
    CARD_CATEGORIES,
    resolveModeMeta,
    registerHandler,
    getHandler,
    getLevelModeMeta,
    getLevelGroup,
    isLevelAllowedByMode
  };
})();
