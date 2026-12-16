"""Озвучивает tools/audio-list.json голосом ja-JP-NanamiNeural в app/audio/<hash>.mp3 (пропускает готовые)."""
import asyncio, json, os, sys
import edge_tts
ROOT = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(ROOT, "..", "app", "audio")
VOICE, RATE = "ja-JP-NanamiNeural", "-10%"
items = json.load(open(os.path.join(ROOT, "audio-list.json"), encoding="utf-8"))
todo = [x for x in items if not os.path.exists(os.path.join(OUT, x["f"] + ".mp3"))]
print(f"всего {len(items)}, осталось {len(todo)}", flush=True)
sem = asyncio.Semaphore(8); done = 0; failed = []
async def one(x):
    global done
    async with sem:
        dst = os.path.join(OUT, x["f"] + ".mp3")
        for attempt in range(4):
            try:
                await edge_tts.Communicate(x["t"], VOICE, rate=RATE).save(dst + ".part")
                os.replace(dst + ".part", dst); break
            except Exception as e:
                if attempt == 3: failed.append((x["t"], str(e)))
                await asyncio.sleep(2 * (attempt + 1))
        done += 1
        if done % 200 == 0: print(done, flush=True)
async def main(): await asyncio.gather(*(one(x) for x in todo))
asyncio.run(main())
print("готово, ошибок:", len(failed)); [print(" ", t, e) for t, e in failed[:20]]
