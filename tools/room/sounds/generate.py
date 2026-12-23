"""Makes the office's sound recordings with Higgsfield Seed Audio 1.5, stopping at a credit cap.

    python3 generate.py [name ...]     makes the named clips, or every clip that is missing

Raw takes land in ../build/sounds. cut.py trims and levels them into public/room/audio.
"""
import json, os, re, subprocess, sys, urllib.request
from concurrent.futures import ThreadPoolExecutor
from threading import Lock

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "../build/sounds")
LEDGER = os.path.join(OUT, "ledger.jsonl")
CAP = float(os.environ.get("CAP", "12"))
# The model charges by the length of the prompt, so these are kept short.
CLIPS = {
    "rain": "Steady night rain on a window heard from inside a quiet room, 20 seconds, no music",
    "lights": "Old fluorescent tube, low 100 Hz mains hum with a rough buzz, 12 seconds",
    "vent": "Low steady office air vent rumble, 15 seconds, no music",
    "typekeys": "Manual typewriter, ten single key strikes, one second apart, close",
    "typereturn": "Manual typewriter bell dings, then the carriage return ratchets and clunks",
    "drawer": "Steel filing cabinet drawer rolls open, pause, then slams shut",
    "paper": "Handling sheets of paper, five short rustles with pauses, close",
    "phone": "Old desk phone handset lifted, long pause, then put down with a clunk",
    "phonekeys": "Eight single presses of stiff old phone buttons, clicks only, pauses between",
    "pckeys": "Clicky 1980s computer keyboard, twelve single key presses with pauses",
    "pcstart": "1980s computer switched on, fan spins up, hard disk chatters",
    "tvdial": "Old TV channel knob, six heavy clunks, one second apart",
    "tvon": "Old TV switched on with a click and thump, then static hiss",
    "projfan": "Slide projector cooling fan running steadily, 12 seconds",
    "slide": "Carousel slide projector, four slide changes, ker-chunk, two seconds apart",
    "switch": "Old light switch, six single clicks, one second apart, close",
    "steps": "Leather shoes walking on wet pavement, ten steps, light rain, no voices",
    "car": "Car passes slowly on a wet street at night, heard from indoors, muffled",
    "chair": "Old office chair, three creaks and casters rolling, with pauses",
    "knock": "Three slow knocks on an office door, pause, door handle rattles",
    "building": "Quiet old building at night, far door closes, pipes tick, phone rings far away",
    "thunder": "One long low roll of distant thunder heard from indoors",
    "pencils": "Wooden pencil dropped on a hard floor, four separate drops, close",
    "seeds": "Cracking sunflower seeds, six small dry crunches, pauses between",
    "padlock": "Combination padlock, six dial clicks, a rattle, then it snaps open",
    "breaker": "Heavy electrical breaker thrown, one loud clunk, room hum dies",
    "clock": "Office wall clock ticking once a second, dry, quiet room",
}
lock, spent = Lock(), 0.0


def hf(*a):
    r = subprocess.run(["higgsfield", "generate", *a], capture_output=True, text=True, timeout=600)
    return (r.stdout + r.stderr).strip()


def make(name):
    global spent
    args = ["seed_audio_1_5", "--format", "wav", "--sample_rate", "48000", "--prompt", CLIPS[name]]
    m = re.search(r"([\d.]+) credits", hf("cost", *args))
    if not m:
        return name, "no price, skipped"
    cost = float(m[1])
    with lock:
        if spent + cost > CAP:
            return name, f"skipped, {cost} would pass the cap"
        spent += cost
    raw = hf("create", *args, "--wait", "--wait-timeout", "8m", "--json")
    url = re.search(r'https://[^"\s]+\.wav[^"\s]*', raw)
    with lock, open(LEDGER, "a") as f:
        f.write(json.dumps(dict(name=name, model="seed_audio_1_5", credits=cost, ok=bool(url), prompt=CLIPS[name])) + "\n")
    if not url:
        return name, "failed: " + raw[-300:]
    k = 1
    while os.path.exists(f"{OUT}/{name}_{k}.wav"):
        k += 1
    urllib.request.urlretrieve(url[0], f"{OUT}/{name}_{k}.wav")
    return name, f"ok, {cost} credits"


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    if os.path.exists(LEDGER):
        spent = sum(json.loads(l)["credits"] for l in open(LEDGER))
    names = sys.argv[1:] or [n for n in CLIPS if not os.path.exists(f"{OUT}/{n}_1.wav")]
    with ThreadPoolExecutor(5) as pool:
        for n, r in pool.map(make, names):
            print(n, r, flush=True)
    print("credits used so far:", round(spent, 2))
