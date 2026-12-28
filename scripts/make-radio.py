"""
Speaks the radio calls and packs them in one file: public/audio/radio.mp3, with src/audio/radio-lines.ts
saying where each call is in it. Only needed when a call is added or changed in LINES below.

The voices are made by Kokoro-82M (Apache 2.0, https://huggingface.co/hexgrad/Kokoro-82M), an open speech
model, so nobody's recording is used. Everything after that (the narrow sound of a radio, the static and the
click at the end) is worked out here.

Run: pip install sherpa-onnx==1.12.26 numpy; download and unpack kokoro-en-v0_19.tar.bz2 from
https://github.com/k2-fsa/sherpa-onnx/releases/tag/tts-models; needs ffmpeg.
     python3 scripts/make-radio.py <folder of the unpacked model>
"""
import json, subprocess, sys
import numpy as np
import sherpa_onnx

# Voice numbers of the model: 0 af, 1 bella, 2 nicole, 3 sarah, 4 sky, 5 adam, 6 michael, 7 emma, 8 isabella, 9 george, 10 lewis.
COMMAND, TOWER, BATTERY, PILOT, SHIP, CREW = 9, 3, 6, 5, 10, 7
LINES = {
    "start": [(COMMAND, "All stations, this is command. The operation is go."), (COMMAND, "All stations, command. We are at war. Stand by for orders.")],
    "ballistic": [(CREW, "Ballistic missiles inbound! Take cover, take cover!"), (COMMAND, "All stations, ballistic missiles inbound. Take shelter.")],
    "cruise": [(CREW, "Cruise missiles inbound, low. All batteries, engage."), (COMMAND, "Cruise missiles inbound. Air defence, weapons free.")],
    "drone": [(CREW, "Attack drones inbound. Air defence, engage."), (COMMAND, "Drones on the way, low and slow. Stand by, all batteries.")],
    "aircraft": [(CREW, "Enemy aircraft inbound. All batteries, engage."), (COMMAND, "Hostile aircraft closing. Scramble, scramble.")],
    "engage": [(BATTERY, "Tracking. Birds away."), (BATTERY, "Battery firing. Missiles away."), (BATTERY, "Locked on. Engaging now.")],
    "splash": [(BATTERY, "Splash one."), (BATTERY, "Good kill. Good kill."), (BATTERY, "Target destroyed.")],
    "allstopped": [(BATTERY, "All targets down. Nothing got through."), (CREW, "Clean sweep. No impacts on base.")],
    "leaker": [(CREW, "Leaker! Leaker! Brace for impact!"), (CREW, "One is getting through! Get down!")],
    "impact": [(CREW, "We are hit. Fire crews, go, go."), (TOWER, "Impact on the base. Damage teams, respond.")],
    "clear": [(TOWER, "All clear. All clear."), (CREW, "Raid is over. Report damage.")],
    "takeoff": [(TOWER, "Cleared for take off. Good hunting."), (PILOT, "Flight is airborne, on the way.")],
    "ordered": [(COMMAND, "Copy. The strike is tasked."), (COMMAND, "Orders received. Crews are getting ready.")],
    "launch": [(BATTERY, "Launchers firing. Missiles away."), (BATTERY, "Missile away.")],
    "release": [(PILOT, "Weapons away."), (PILOT, "Rifle. Weapons away.")],
    "hit": [(PILOT, "Good hits. The target is burning."), (PILOT, "Direct hit. Coming home.")],
    "miss": [(PILOT, "No effect. We missed the target."), (COMMAND, "Negative. The target is still standing.")],
    "stopped": [(COMMAND, "They were shot down. Nothing reached the target.")],
    "lost": [(PILOT, "Mayday, mayday! We are going down!"), (COMMAND, "We have lost an aircraft. Rescue is on the way.")],
    "found": [(TOWER, "New target found. Passing its position."), (CREW, "We have eyes on a new target.")],
    "closed": [(TOWER, "The runway is closed. Repair crews are moving."), (CREW, "Base is out of action. Repairs under way.")],
    "torpedo": [(SHIP, "Torpedo in the water! Hard to port!"), (SHIP, "Torpedoes! All ahead flank!")],
    "submarine": [(SHIP, "Sonar contact. Possible submarine.")],
    "shiphit": [(SHIP, "We are hit! All hands, damage control!")],
    "boats": [(SHIP, "Fast boats closing on us. Guns free.")],
    "left": [(COMMAND, "All stations, be advised. One of our partners has left the war.")],
    "gain": [(COMMAND, "The front is moving. We are gaining ground.")],
    "yield": [(COMMAND, "The enemy is pushing us back. Hold the line.")],
    "won": [(COMMAND, "All units, cease fire. We did it. Well done, everyone.")],
    "over": [(COMMAND, "All units, cease fire. It is over.")],
}
RATE, GAP = 24000, 0.3
rng = np.random.default_rng(7)


def band(x: np.ndarray, lo: float, hi: float) -> np.ndarray:
    """Only the sounds a radio lets through."""
    f = np.fft.rfftfreq(len(x), 1 / RATE)
    gain = 1 / (1 + (lo / np.maximum(f, 1)) ** 6) * 1 / (1 + (f / hi) ** 8)
    return np.fft.irfft(np.fft.rfft(x) * gain, len(x))


def radio(x: np.ndarray, rough: float) -> np.ndarray:
    x = np.trim_zeros(np.where(np.abs(x) < 0.004, 0, x))
    x = band(x, 380, 2900)
    x = x / (np.sqrt(np.mean(x**2)) + 1e-9) * 0.2
    x = np.tanh(x * 2.6 * rough) / 1.6
    before, after = int(0.09 * RATE), int(0.2 * RATE)
    x = np.concatenate([np.zeros(before), x, np.zeros(after)])
    hiss = band(rng.standard_normal(len(x)), 500, 3200)
    level = np.full(len(x), 0.035 * rough)
    level[-int(0.13 * RATE):] = 0.22  # the burst of noise when the speaker lets go of the button
    x = x + hiss / hiss.std() * level * (1 + 0.5 * band(rng.standard_normal(len(x)), 0.1, 9) * 3)
    click = np.exp(-np.arange(int(0.012 * RATE)) / 40) * np.sin(np.arange(int(0.012 * RATE)) * 0.7) * 0.35
    x[: len(click)] += click
    x[-int(0.13 * RATE): -int(0.13 * RATE) + len(click)] += click
    edge = int(0.006 * RATE)
    x[:edge] *= np.linspace(0, 1, edge)
    x[-edge:] *= np.linspace(1, 0, edge)
    return np.clip(x, -0.97, 0.97)


m = sys.argv[1]
tts = sherpa_onnx.OfflineTts(sherpa_onnx.OfflineTtsConfig(model=sherpa_onnx.OfflineTtsModelConfig(
    kokoro=sherpa_onnx.OfflineTtsKokoroModelConfig(model=f"{m}/model.onnx", voices=f"{m}/voices.bin", tokens=f"{m}/tokens.txt", data_dir=f"{m}/espeak-ng-data"), num_threads=4)))
out, index, at = [], {}, 0.0
for name, takes in LINES.items():
    for voice, text in takes:
        a = tts.generate(text, sid=voice, speed=1.12)
        x = radio(np.array(a.samples, dtype=np.float64), 0.9 + 0.35 * rng.random())
        index.setdefault(name, []).append([round(at, 3), round(len(x) / RATE, 3), text])
        out += [x, np.zeros(int(GAP * RATE))]
        at += (len(x) + int(GAP * RATE)) / RATE
pcm = (np.concatenate(out) * 32767).astype("<i2").tobytes()
subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-f", "s16le", "-ar", str(RATE), "-ac", "1", "-i", "-", "-b:a", "40k", "public/audio/radio.mp3"], input=pcm, check=True)
with open("src/audio/radio-lines.ts", "w") as f:
    f.write("/** Written by scripts/make-radio.py: each radio call as [start, length, words], in seconds of public/audio/radio.mp3. Do not edit by hand. */\n")
    f.write("export const RADIO_LINES = {\n")
    for k, v in index.items():
        f.write(f"  {k}: [{', '.join(json.dumps(x) for x in v)}],\n")
    f.write("} as const satisfies Readonly<Record<string, readonly (readonly [number, number, string])[]>>;\nexport type RadioCall = keyof typeof RADIO_LINES;\n")
print(f"{sum(map(len, LINES.values()))} calls, {at:.0f} s")
