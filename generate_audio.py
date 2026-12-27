import asyncio
import json
import os
import re
import sys
import time
import edge_tts

VOICE_FEMALE_UK = "en-GB-LibbyNeural"  # Genel konuşmacı (Kadın - UK)
VOICE_MALE_UK = "en-GB-RyanNeural"     # Genel konuşmacı (Erkek - UK)
VOICE_BUDDY = "en-US-AnaNeural"        # Oyun arkadaşı (Çocuk sesi)
BUDDY_LEVELS = {"lvl_routine_1", "lvl_routine_2", "lvl_routine_3", "lvl_coplay_1", "lvl_coplay_2"}
RATE = "-10%"              # 3-4 yaş algısına uygun %10 yavaşlatılmış net okuma
AUDIO_DIR = "assets/audio"

os.makedirs(AUDIO_DIR, exist_ok=True)


def load_levels_from_js(path="levels.js"):
    with open(path, "r", encoding="utf-8") as f:
        raw = f.read().strip()
    # Strip "window.DEFAULT_LEVELS =" prefix and trailing ";"
    raw = re.sub(r"^window\.DEFAULT_LEVELS\s*=\s*", "", raw)
    raw = re.sub(r";\s*$", "", raw)
    return json.loads(raw)


def collect_clips(levels):
    clips = {
        "praise_1": ("Good job!", VOICE_BUDDY),
        "praise_2": ("Yes! You found it!", VOICE_BUDDY),
        "praise_3": ("Great! High five!", VOICE_BUDDY),
        "praise_4": ("Wonderful!", VOICE_BUDDY),
        "sleep_msg": ("Clean up time! Bye-bye Pamir! See you tomorrow!", VOICE_BUDDY),
        "mode_wipe_mud": ("Wash the mud! Who is hiding?", VOICE_FEMALE_UK),
        "mode_wipe_frost": ("Wipe the frost! Who is hiding?", VOICE_FEMALE_UK),
        "mode_odd_prompt": ("Which one is different?", VOICE_MALE_UK),
        "mode_pattern_next": ("What comes next?", VOICE_FEMALE_UK),
        "mode_echo_prompt": ("Say it with me!", VOICE_BUDDY),
        "mode_wheel_spin": ("Spin the wheel!", VOICE_BUDDY),
        "prep_play_cat_in_box": ("Put the cat in the box!", VOICE_FEMALE_UK),
        "recast_prep_play_cat_in_box": ("Yes! The cat is in the box!", VOICE_FEMALE_UK),
        "prep_play_ball_in_box": ("Put the ball in the box!", VOICE_MALE_UK),
        "recast_prep_play_ball_in_box": ("Yes! The ball is in the box!", VOICE_MALE_UK),
        "prep_play_apple_on_table": ("Put the apple on the table!", VOICE_FEMALE_UK),
        "recast_prep_play_apple_on_table": ("Yes! The apple is on the table!", VOICE_FEMALE_UK),
        "prep_play_teddy_on_box": ("Put the teddy bear on the box!", VOICE_MALE_UK),
        "recast_prep_play_teddy_on_box": ("Yes! The teddy bear is on the box!", VOICE_MALE_UK),
        "prep_play_car_under_table": ("Put the car under the table!", VOICE_FEMALE_UK),
        "recast_prep_play_car_under_table": ("Yes! The car is under the table!", VOICE_FEMALE_UK),
        "prep_play_dog_under_table": ("Put the dog under the table!", VOICE_MALE_UK),
        "recast_prep_play_dog_under_table": ("Yes! The dog is under the table!", VOICE_MALE_UK),
        "prep_play_digger_behind_box": ("Put the digger behind the box!", VOICE_FEMALE_UK),
        "recast_prep_play_digger_behind_box": ("Yes! The digger is behind the box!", VOICE_FEMALE_UK),
        "prep_play_duck_behind_table": ("Put the duck behind the table!", VOICE_MALE_UK),
        "recast_prep_play_duck_behind_table": ("Yes! The duck is behind the table!", VOICE_MALE_UK),
        "big": ("Big", VOICE_FEMALE_UK),
        "small": ("Small", VOICE_MALE_UK),
        "fast": ("Fast", VOICE_BUDDY),
        "slow": ("Slow", VOICE_FEMALE_UK),
        "dirty": ("Dirty", VOICE_MALE_UK),
        "clean": ("Clean", VOICE_BUDDY),
        "full": ("Full", VOICE_FEMALE_UK),
        "empty": ("Empty", VOICE_MALE_UK),
        "hot": ("Hot", VOICE_BUDDY),
        "cold": ("Cold", VOICE_FEMALE_UK),
        "open": ("Open", VOICE_MALE_UK),
        "close": ("Close", VOICE_BUDDY),
        "wet": ("Wet", VOICE_FEMALE_UK),
        "dry": ("Dry", VOICE_MALE_UK),
    }
    for lvl_idx, lvl in enumerate(levels):
        is_buddy = lvl.get("id") in BUDDY_LEVELS
        for q_idx, q in enumerate(lvl.get("questions", [])):
            voice = VOICE_BUDDY if is_buddy else (VOICE_FEMALE_UK if (lvl_idx + q_idx) % 2 == 0 else VOICE_MALE_UK)
            if q.get("audioKey") and q.get("prompt"):
                text = q["prompt"].strip()
                if not text.endswith(("!", "?", ".")):
                    text += "!"
                clips[q["audioKey"]] = (text, voice)
            if q.get("recastAudioKey") and q.get("recastText"):
                clips[q["recastAudioKey"]] = (q["recastText"].strip(), voice)
            for choice_data in (q.get("choiceRecasts") or {}).values():
                if choice_data.get("audioKey") and choice_data.get("text"):
                    clips[choice_data["audioKey"]] = (choice_data["text"].strip(), voice)
    return clips


def update_service_worker():
    assets = [
        "./",
        "./index.html",
        "./levels.js",
        "./core/mode-registry.js",
        "./core/settings-store.js",
        "./core/audio-queue.js",
        "./core/mic-detector.js",
        "./core/game-shell.js",
        "./game-engine.js",
        "./modes/shadow-match.js",
        "./modes/line-match.js",
        "./modes/bucket-sort.js",
        "./modes/routine-drag.js",
        "./modes/count-together.js",
        "./modes/memory-pairs.js",
        "./modes/wipe-reveal.js",
        "./modes/spotlight-search.js",
        "./modes/door-reveal.js",
        "./modes/odd-one-out.js",
        "./modes/matrix-2x2.js",
        "./modes/pattern-train.js",
        "./modes/preposition-play.js",
        "./modes/listen-sequence.js",
        "./modes/echo-mic.js",
        "./modes/action-wheel.js",
        "./ui/mode-selector.js",
        "./ui/parent-panel.js",
        "./manifest.json",
    ]
    for folder in ["assets/icons", "assets/cards", "assets/audio", "assets/sfx"]:
        if os.path.isdir(folder):
            for fn in sorted(os.listdir(folder)):
                if fn.endswith((".png", ".svg", ".jpg", ".webp", ".mp3", ".wav")):
                    assets.append(f"./{folder}/{fn}")

    cache_ver = "pamir-english-v22"
    sw_code = f"""const CACHE_NAME = '{cache_ver}';
const PRECACHE_ASSETS = {json.dumps(assets, indent=2)};

self.addEventListener('install', (event) => {{
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(PRECACHE_ASSETS))
  );
  self.skipWaiting();
}});

self.addEventListener('activate', (event) => {{
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
}});

self.addEventListener('fetch', (event) => {{
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  const isAppShell =
    event.request.mode === 'navigate' ||
    url.pathname.endsWith('/') ||
    /\\.(html|js|json)$/i.test(url.pathname);

  if (isAppShell) {{
    event.respondWith(
      fetch(event.request)
        .then((resp) => {{
          if (resp && resp.status === 200) {{
            const clone = resp.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
          }}
          return resp;
        }})
        .catch(() => caches.match(event.request))
    );
    return;
  }}

  event.respondWith(
    caches.match(event.request).then((cached) => {{
      if (cached) return cached;
      return fetch(event.request).then((resp) => {{
        if (resp && resp.status === 200) {{
          const clone = resp.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(event.request, clone));
        }}
        return resp;
      }}).catch(() => cached);
    }})
  );
}});
"""
    with open("sw.js", "w", encoding="utf-8") as f:
        f.write(sw_code)
    print(f"\nsw.js otomatik güncellendi! ({len(assets)} dosya çevrimdışı önbelleğe eklendi, sürüm: {cache_ver})")


async def main():
    force = "--force" in sys.argv
    levels = load_levels_from_js("levels.js")
    clips = collect_clips(levels)
    print(f"levels.js okundu: Toplam {len(clips)} ses klibi bulundu.")

    created = 0
    skipped = 0
    for key, (text, voice) in clips.items():
        out = os.path.join(AUDIO_DIR, f"{key}.mp3")
        if os.path.exists(out) and not force:
            skipped += 1
            continue
        tts = edge_tts.Communicate(text, voice, rate=RATE)
        await tts.save(out)
        created += 1
        print(f"Üretildi ({created}) [{voice}]: {out} -> {text}")

    print(f"\nTamamlandı! Yeni üretilen: {created} | Zaten var olan (atlanan): {skipped}")
    update_service_worker()


if __name__ == "__main__":
    asyncio.run(main())
