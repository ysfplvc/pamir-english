#!/usr/bin/env node
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = __dirname;
let errors = 0;
let warnings = 0;

function ok(msg) { console.log(`  [OK] ${msg}`); }
function warn(msg) { warnings++; console.warn(`  [WARN] ${msg}`); }
function fail(msg) { errors++; console.error(`  [FAIL] ${msg}`); }

function listJs(dir) {
  const full = path.join(ROOT, dir);
  if (!fs.existsSync(full)) return [];
  return fs.readdirSync(full)
    .filter((f) => f.endsWith('.js'))
    .sort()
    .map((f) => path.join(dir, f));
}

console.log('=== Pamir English PWA Integrity Verification ===\n');

// 1. JS Syntax Check
console.log('1. Checking JS & HTML inline script syntax...');
const jsFiles = [
  'levels.js',
  'game-engine.js',
  'sw.js',
  ...listJs('core'),
  ...listJs('modes'),
  ...listJs('ui')
];

for (const rel of jsFiles) {
  const full = path.join(ROOT, rel);
  if (!fs.existsSync(full)) {
    fail(`Missing JS file: ${rel}`);
    continue;
  }
  try {
    const code = fs.readFileSync(full, 'utf8');
    new vm.Script(code, { filename: rel });
  } catch (err) {
    fail(`Syntax error in ${rel}: ${err.message}`);
  }
}
ok(`Parsed ${jsFiles.length} JS files cleanly.`);

const htmlPath = path.join(ROOT, 'index.html');
const html = fs.readFileSync(htmlPath, 'utf8');
const scriptMatches = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)];
let inlineCount = 0;
scriptMatches.forEach((m, idx) => {
  const body = (m[1] || '').trim();
  if (!body) return;
  inlineCount++;
  try {
    new vm.Script(body, { filename: `index.html#script-${idx}` });
  } catch (err) {
    fail(`Syntax error in index.html inline script #${idx}: ${err.message}`);
  }
});
ok(`Parsed ${inlineCount} inline <script> block(s) in index.html.`);

// 2. Load levels.js, mode-registry.js, game-engine.js, and modes/*.js in sandbox
console.log('\n2. Checking 16-mode registry, levels.js & GameEngine registration...');
const registeredModes = new Set();
const sandbox = {
  window: {},
  document: {
    getElementById: () => null,
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener: () => {}
  },
  localStorage: {
    getItem: () => null,
    setItem: () => {},
    removeItem: () => {}
  },
  console
};
sandbox.window = sandbox;
const ctx = vm.createContext(sandbox);

function runInSandbox(rel) {
  const code = fs.readFileSync(path.join(ROOT, rel), 'utf8');
  vm.runInContext(code, ctx, { filename: rel });
}

runInSandbox('levels.js');
runInSandbox('core/mode-registry.js');
runInSandbox('game-engine.js');

const origRegister = sandbox.window.GameEngine.registerMode.bind(sandbox.window.GameEngine);
sandbox.window.GameEngine.registerMode = (name, def) => {
  registeredModes.add(name);
  return origRegister(name, def);
};

for (const modeFile of listJs('modes')) {
  runInSandbox(modeFile);
}

const levels = sandbox.window.DEFAULT_LEVELS || [];
const levelById = new Map(levels.map((l) => [l.id, l]));
const modes = sandbox.window.ModeRegistry ? sandbox.window.ModeRegistry.MODES : [];

if (modes.length !== 16) {
  fail(`Expected 16 modes in ModeRegistry, found ${modes.length}`);
} else {
  ok(`ModeRegistry defines ${modes.length} modes across ${sandbox.window.ModeRegistry.GROUPS.length} groups.`);
}

let implementedCount = 0;
const levelsByModeId = new Map();
for (const lvl of levels) {
  const meta = sandbox.window.ModeRegistry.getLevelModeMeta(lvl);
  if (meta) {
    if (!levelsByModeId.has(meta.id)) levelsByModeId.set(meta.id, []);
    levelsByModeId.get(meta.id).push(lvl.id);
  }
}

for (const m of modes) {
  if (!m.implemented) {
    fail(`Mode '${m.id}' is not marked implemented: true`);
  } else {
    implementedCount++;
  }
  const hasHandler = !!(
    sandbox.window.ModeRegistry.getHandler(m.id) ||
    registeredModes.has(m.id) ||
    (m.legacyMode && registeredModes.has(m.legacyMode))
  );
  if (!hasHandler) {
    fail(`Mode '${m.id}' (legacy: '${m.legacyMode}') has no registered handler in GameEngine/ModeRegistry.`);
  }
  const matchedLevels = levelsByModeId.get(m.id) || [];
  if (matchedLevels.length === 0) {
    fail(`Mode '${m.id}' has no matching levels in levels.js.`);
  }
  if (Array.isArray(m.levelIds)) {
    for (const lid of m.levelIds) {
      if (!levelById.has(lid)) {
        fail(`Mode '${m.id}' references missing levelId '${lid}' in levels.js.`);
      }
    }
  }
}
ok(`${implementedCount}/16 modes implemented, registered in GameEngine, and mapped 1:1 to levels.js (${levels.length} total levels).`);

// 3. Asset Audit (Card PNGs, SFX MP3s, Audio MP3s)
console.log('\n3. Auditing levels.js card PNGs, SFX, and Audio assets...');
const cardIds = new Set();
const sfxKeys = new Set();
const audioKeys = new Set();

function addCardId(cid) {
  if (typeof cid === 'string' && cid && cid !== 'ANY' && !cid.startsWith('data:') && !cid.startsWith('http')) {
    cardIds.add(cid);
  }
}

let totalQuestions = 0;
for (const lvl of levels) {
  if (lvl.icon && lvl.icon.startsWith('./assets/')) {
    const iconAbs = path.join(ROOT, lvl.icon.replace(/^\.\//, ''));
    if (!fs.existsSync(iconAbs)) fail(`Missing level icon for ${lvl.id}: ${lvl.icon}`);
  }
  for (const q of (lvl.questions || [])) {
    totalQuestions++;
    addCardId(q.cardId);
    addCardId(q.answer);
    addCardId(q.taskImage);
    addCardId(q.taskSuccessImage);
    addCardId(q.patternA);
    addCardId(q.patternB);
    (q.cards || []).forEach(addCardId);
    (q.pairCards || []).forEach(addCardId);
    (q.options || []).forEach(addCardId);
    (q.sequence || []).forEach(addCardId);
    (q.distractors || []).forEach(addCardId);
    (q.items || []).forEach((it) => addCardId(it.cardId));
    (q.buckets || []).forEach((b) => addCardId(b.icon));
    (q.pairs || []).forEach((p) => {
      if (p.left) {
        addCardId(p.left.cardId);
        if (p.left.sfxKey) sfxKeys.add(p.left.sfxKey);
        if (p.left.audioKey) audioKeys.add(p.left.audioKey);
      }
      if (p.right) {
        addCardId(p.right.cardId);
        if (p.right.sfxKey) sfxKeys.add(p.right.sfxKey);
        if (p.right.audioKey) audioKeys.add(p.right.audioKey);
      }
      if (p.recastAudioKey) audioKeys.add(p.recastAudioKey);
    });
    (q.wheelItems || []).forEach((w) => {
      addCardId(w.cardId);
      if (w.audioKey) audioKeys.add(w.audioKey);
    });
    if (q.sfxKey) sfxKeys.add(q.sfxKey);
    if (q.sfxMap) Object.values(q.sfxMap).forEach((k) => sfxKeys.add(k));
    if (q.audioKey) audioKeys.add(q.audioKey);
    if (Array.isArray(q.audioKeys)) q.audioKeys.forEach((k) => audioKeys.add(k));
    if (q.recastAudioKey) audioKeys.add(q.recastAudioKey);
    if (q.choiceRecasts) {
      Object.values(q.choiceRecasts).forEach((cr) => {
        if (cr && cr.audioKey) audioKeys.add(cr.audioKey);
      });
    }
  }
}

let missingCards = 0;
for (const cid of cardIds) {
  const p = path.join(ROOT, 'assets', 'cards', `${cid}.png`);
  if (!fs.existsSync(p)) {
    fail(`Missing card PNG: assets/cards/${cid}.png`);
    missingCards++;
  }
}
if (missingCards === 0) ok(`All ${cardIds.size} referenced card PNGs exist on disk (${totalQuestions} questions).`);

function isValidMp3File(filePath) {
  const buf = fs.readFileSync(filePath);
  if (buf.length < 512) return false;
  const isId3 = buf[0] === 0x49 && buf[1] === 0x44 && buf[2] === 0x33;
  const isFrame = buf[0] === 0xFF && (buf[1] & 0xE0) === 0xE0;
  return isId3 || isFrame;
}

let missingSfx = 0;
let corruptSfx = 0;
for (const sk of sfxKeys) {
  const p = path.join(ROOT, 'assets', 'sfx', `${sk}.mp3`);
  if (!fs.existsSync(p)) {
    fail(`Missing SFX MP3: assets/sfx/${sk}.mp3`);
    missingSfx++;
  } else if (!isValidMp3File(p)) {
    fail(`Corrupt/zero SFX MP3: assets/sfx/${sk}.mp3`);
    corruptSfx++;
  }
}
if (missingSfx === 0 && corruptSfx === 0) ok(`All ${sfxKeys.size} referenced SFX MP3s exist and have valid headers.`);

let missingAudio = 0;
let corruptAudio = 0;
for (const ak of audioKeys) {
  const p = path.join(ROOT, 'assets', 'audio', `${ak}.mp3`);
  if (!fs.existsSync(p)) {
    fail(`Missing Audio MP3: assets/audio/${ak}.mp3`);
    missingAudio++;
  } else if (!isValidMp3File(p)) {
    fail(`Corrupt/zero Audio MP3: assets/audio/${ak}.mp3`);
    corruptAudio++;
  }
}
if (missingAudio === 0 && corruptAudio === 0) ok(`All ${audioKeys.size} referenced Audio MP3s exist and have valid headers.`);

// 4. Service Worker & Version Sync Check
console.log('\n4. Auditing sw.js precache and version sync...');
const swCode = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
const cacheMatch = swCode.match(/CACHE_NAME\s*=\s*'([^']+)'/);
const verMatch = html.match(/<span class="version-tag">([^<]+)<\/span>/);
if (!cacheMatch || !verMatch) {
  fail('Could not read CACHE_NAME from sw.js or .version-tag from index.html');
} else {
  const expectedCache = `pamir-english-${verMatch[1]}`;
  if (cacheMatch[1] !== expectedCache) {
    fail(`Version mismatch: index.html=${verMatch[1]}, sw.js=${cacheMatch[1]} (expected ${expectedCache})`);
  } else {
    ok(`Version synced: ${verMatch[1]} <-> ${cacheMatch[1]}`);
  }
}

const arrMatch = swCode.match(/PRECACHE_ASSETS\s*=\s*(\[[\s\S]*?\]);/);
if (!arrMatch) {
  fail('Could not parse PRECACHE_ASSETS in sw.js');
} else {
  const assets = JSON.parse(arrMatch[1]);
  let missingSw = 0;
  let hasVerifyScript = false;
  for (const a of assets) {
    if (a === './') continue;
    if (a.includes('verify_app.js')) hasVerifyScript = true;
    const rel = a.replace(/^\.\//, '');
    if (!fs.existsSync(path.join(ROOT, rel))) {
      fail(`Missing sw.js precache asset: ${a}`);
      missingSw++;
    }
  }
  if (hasVerifyScript) {
    fail('verify_app.js must NOT be included in sw.js PRECACHE_ASSETS!');
  }
  if (missingSw === 0 && !hasVerifyScript) {
    ok(`sw.js PRECACHE_ASSETS verified: ${assets.length} entries, 0 missing, verify_app.js excluded.`);
  }
}

console.log(`\n=== Summary: ${errors} error(s), ${warnings} warning(s) ===`);
process.exit(errors > 0 ? 1 : 0);
