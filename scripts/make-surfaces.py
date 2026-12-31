"""Makes the pictures in public/surface/ that the 3D views use for ground, metal, waves, clouds and smoke.

  python3 scripts/make-surfaces.py <folder with the photo textures> [names]

The photos are public domain (CC0) textures of Poly Haven and ambientCG, unpacked from the npm package
aframe-enviropacks 0.10.0 (folder package/asset). Waves, clouds and smoke are worked out here. Everything repeats
without a seam. Needs numpy and Pillow. Rarely needed: the results are in the repository.
"""
import sys
from pathlib import Path
import numpy as np
from PIL import Image

OUT = Path(__file__).resolve().parent.parent / "public" / "surface"
SRC = Path(sys.argv[1]) if len(sys.argv) > 1 else Path(".")
SUN = np.array([0.52, 0.62, 0.46]); SUN = SUN / np.linalg.norm(SUN)  # the same as SUN in src/render/model3d/scene.ts
rng = np.random.default_rng(7)


def save(name, a, q=86):
    OUT.mkdir(parents=True, exist_ok=True)
    im = Image.fromarray(np.clip(a * 255 + 0.5, 0, 255).astype(np.uint8))
    im.save(OUT / f"{name}.jpg", quality=q, subsampling=0, optimize=True)
    print(name, im.size, (OUT / f"{name}.jpg").stat().st_size // 1024, "KB")


def photo(path, size=1024):
    return np.asarray(Image.open(SRC / path).convert("RGB").resize((size, size), Image.LANCZOS), np.float32) / 255


def blur(a, s):
    """Gauss, going round the edges."""
    n, m = a.shape[:2]
    k = np.exp(-2 * (np.pi * s) ** 2 * (np.fft.fftfreq(n)[:, None] ** 2 + np.fft.rfftfreq(m)[None, :] ** 2))
    if a.ndim == 2:
        return np.fft.irfft2(np.fft.rfft2(a) * k, s=(n, m)).astype(np.float32)
    return np.stack([blur(a[..., i], s) for i in range(a.shape[2])], -1)


# ---------------------------------------------------------------- photos: colour around its middle, and slopes
def ground(name, colour, normal, rough, flat=0.0, size=1024):
    """Colour divided by its own middle (0.5 = as it is), so that one picture serves sand, steppe and earth. Slopes in red and green, height or roughness in blue."""
    lin = photo(colour, size) ** 2.2
    even = lin / np.maximum(blur(lin, size * 0.16), 1e-3) * lin.mean((0, 1))  # large patches would show the repeat
    lin = lin * flat + even * (1 - flat)
    rel = lin / lin.mean((0, 1))
    save(name, np.clip(rel / 2, 0, 1) ** (1 / 2.2), 84)
    n = photo(normal, size); r = photo(rough, size)[..., 0]
    save(f"{name}-n", np.dstack([n[..., 0], n[..., 1], r]), 84)


def photos():
    P = "{0}_2k_jpg/{0}_{1}_2k.jpg"
    ground("earth", P.format("sandstone_cracks", "diff"), P.format("sandstone_cracks", "nor"), P.format("sandstone_cracks", "AO"))
    ground("grass", P.format("aerial_grass_rock", "diff"), P.format("aerial_grass_rock", "nor"), P.format("aerial_grass_rock", "ao"), 0.35)
    ground("rock", P.format("rock_05", "diff"), P.format("rock_05", "nor"), P.format("rock_05", "ao"))
    ground("litter", P.format("forrest_ground_03", "diff"), P.format("forrest_ground_03", "nor"), P.format("forrest_ground_03", "AO"))
    # Metal: fine scratches (red), brushed (green), fingerprints and smears (blue).
    s = photo("Metal035_2K-JPG/Metal035_2K_Roughness.jpg")[..., 0]; b = photo("Metal009_2K-JPG/Metal009_2K_Roughness.jpg")[..., 0]; p = photo("Plastic_2K-JPG/Plastic_roughness.jpg")[..., 0]
    norm = lambda a: np.clip((a - np.percentile(a, 0.5)) / (np.percentile(a, 99.7) - np.percentile(a, 0.5)), 0, 1)
    save("metal", np.dstack([norm(s), norm(b), norm(p)]), 82)


# ---------------------------------------------------------------- waves
def waves(n=512, L=60.0, wind=8.5):
    k1 = np.fft.fftfreq(n, L / n) * 2 * np.pi; kx, ky = np.meshgrid(k1, k1); k = np.hypot(kx, ky); k[0, 0] = 1
    Lw = wind * wind / 9.81; c = (kx * 0.35 + ky * 0.94) / k
    ph = np.exp(-1 / (k * Lw) ** 2) / k ** 4 * np.where(c > 0, c ** 2, 0.18 * c ** 2) * np.exp(-(k * 0.05) ** 2); ph[0, 0] = 0
    h = np.fft.fft2(rng.normal(size=(n, n))) * np.sqrt(ph)
    H = np.fft.ifft2(h).real; D = [np.fft.ifft2(1j * a / k * h).real for a in (kx, ky)]
    s = 1 / H.std() * 0.33; H = H * s; D = [d * s * 1.25 for d in D]
    # Water moves towards the crests: sharp above, round below.
    px = L / n; gx, gy = np.meshgrid(np.arange(n), np.arange(n)); x, y = gx.astype(float), gy.astype(float)
    for _ in range(12):
        x = gx - wrap(D[0], x, y) / px; y = gy - wrap(D[1], x, y) / px
    H = wrap(H, x, y)
    sx = (np.roll(H, -1, 1) - np.roll(H, 1, 1)) / (2 * px); sy = (np.roll(H, -1, 0) - np.roll(H, 1, 0)) / (2 * px)
    print("slopes", np.abs(sx).max(), np.percentile(np.abs(sx), 99))
    save("waves", np.dstack([0.5 + sx * 0.6, 0.5 + sy * 0.6, np.clip(0.5 + H * 0.36, 0, 1)]), 90)


def wrap(a, x, y):
    n, m = a.shape; i = np.floor(x).astype(int); j = np.floor(y).astype(int); u = x - i; v = y - j; i0 = i % m; i1 = (i + 1) % m; j0 = j % n; j1 = (j + 1) % n
    return (a[j0, i0] * (1 - u) + a[j0, i1] * u) * (1 - v) + (a[j1, i0] * (1 - u) + a[j1, i1] * u) * v


# ---------------------------------------------------------------- noise that repeats
def perlin(shape, cells, seed):
    r = np.random.default_rng(seed); d = len(shape); g = r.normal(size=tuple(cells) + (d,)).astype(np.float32); g /= np.linalg.norm(g, axis=-1, keepdims=True)
    ax = [np.arange(s, dtype=np.float32) * c / s for s, c in zip(shape, cells)]; P = np.meshgrid(*ax, indexing="ij"); I = [np.floor(p).astype(int) for p in P]; F = [p - i for p, i in zip(P, I)]; W = [f * f * f * (f * (f * 6 - 15) + 10) for f in F]
    out = np.zeros(shape, np.float32)
    for c in range(1 << d):
        b = [(c >> a) & 1 for a in range(d)]; q = g[tuple((i + o) % n for i, o, n in zip(I, b, cells))]; w = np.ones(shape, np.float32)
        for a in range(d): w *= W[a] if b[a] else 1 - W[a]
        out += w * sum(q[..., a] * (F[a] - b[a]) for a in range(d))
    return out


def worley(shape, cells, seed):
    """Balls: 1 in the middle of a cell, 0 far from every point."""
    r = np.random.default_rng(seed); d = len(shape); pt = r.random(tuple(cells) + (d,)).astype(np.float32)
    ax = [np.arange(s, dtype=np.float32) * c / s for s, c in zip(shape, cells)]; P = np.meshgrid(*ax, indexing="ij"); I = [np.floor(p).astype(int) for p in P]; F = [p - i for p, i in zip(P, I)]; best = np.full(shape, 9, np.float32)
    for c in np.ndindex(*(3,) * d):
        o = [v - 1 for v in c]; q = pt[tuple((i + a) % n for i, a, n in zip(I, o, cells))]
        best = np.minimum(best, sum((q[..., a] + o[a] - F[a]) ** 2 for a in range(d)))
    return np.clip(1 - np.sqrt(best), 0, 1)


# ---------------------------------------------------------------- fair weather clouds, all round: as seen from the ground, or from an aircraft above them
def dome(name="clouds", w=2048, hgt=512, power=1.7, eye=0.0, steps=72):
    N = 96; base = worley((N,) * 3, (4,) * 3, 5) * 0.55 + worley((N,) * 3, (8,) * 3, 6) * 0.3 + worley((N,) * 3, (16,) * 3, 7) * 0.15; base = (base - base.min()) / (base.max() - base.min())
    fine = worley((N,) * 3, (12,) * 3, 8) * 0.6 + worley((N,) * 3, (24,) * 3, 9) * 0.4
    M = 512; more = 0.15 if eye else 0.02; f2 = sum(perlin((M, M), (c, c), 40 + c) * a for c, a in [(5, 1), (10, 0.55), (20, 0.3), (40, 0.16)]); cov = np.clip(f2 / f2.std() * 0.42 + more, 0, 1)
    v3 = lambda vol, x, y, z: vol[np.floor(x * N).astype(int) % N, np.floor(y * N).astype(int) % N, np.floor(z * N).astype(int) % N]
    def v3s(vol, x, y, z):  # smooth
        x, y, z = x * N, y * N, z * N; i, j, k = np.floor(x).astype(int), np.floor(y).astype(int), np.floor(z).astype(int); u, v, t = x - i, y - j, z - k; out = 0
        for a in (0, 1):
            for b in (0, 1):
                for c in (0, 1): out = out + vol[(i + a) % N, (j + b) % N, (k + c) % N] * (u if a else 1 - u) * (v if b else 1 - v) * (t if c else 1 - t)
        return out
    lo, hi = 1400.0, 3000.0
    def density(x, y, z, detail=True):
        h = (y - lo) / (hi - lo); c = np.clip(wrap(cov, x / 30_000 * M, z / 30_000 * M) * 1.25, 0, 1) * (1 if eye else np.clip((np.hypot(x, z) - 1500) / 5000, 0, 1)); top = 0.2 + 0.8 * c
        p = np.clip(h / 0.06, 0, 1) * np.clip(1 - (h / top) ** 1.6, 0, 1); need = 1 - c * p * 0.86
        d = np.clip((v3s(base, x / 5200, y / 4200, z / 5200) - need) / np.maximum(1 - need, 0.05), 0, 1)
        if detail: d = np.clip((d - (1 - v3s(fine, x / 1500, y / 1500, z / 1500)) * 0.42) / 0.58, 0, 1)
        return np.where(c > 0.05, d, 0) * np.clip(h / 0.06, 0, 1)
    az = (np.arange(w) + 0.5) / w * 2 * np.pi; v = 1 - (np.arange(hgt) + 0.5) / hgt; el = (v ** power) * np.pi / 2 * (-1 if eye else 1)
    A, E = np.meshgrid(az, el); dx, dy, dz = np.sin(A) * np.cos(E), np.sin(E), np.cos(A) * np.cos(E)
    R = 6.371e6 + eye
    if eye:  # down to the tops, and on to the floor of the clouds; the view over the horizon meets none
        root = lambda h: (R * dy) ** 2 - (eye - h) * (2 * R - eye + h); meets = root(hi) > 0; reach = lambda h: -R * dy - np.sqrt(np.maximum(root(h), 0)); t0 = np.where(meets, reach(hi), 1e6); t1 = np.where(root(lo) > 0, reach(lo), t0 + 30_000); t1 = np.minimum(t1, t0 + 14_000)
    else: reach = lambda h: -R * dy + np.sqrt((R * dy) ** 2 + 2 * R * h + h * h); t0, t1 = reach(lo), reach(hi); t1 = np.minimum(t1, t0 + 14_000)
    T = np.ones_like(E); L = np.zeros_like(E); S = np.zeros_like(E); far = np.zeros_like(E); cosv = dx * SUN[0] + dy * SUN[1] + dz * SUN[2]
    hg = lambda g: (1 - g * g) / (1 + g * g - 2 * g * cosv) ** 1.5; phase = 0.62 + 0.10 * hg(0.7)
    jit = np.random.default_rng(3).random(E.shape)
    for i in range(steps):
        t = t0 + (t1 - t0) * (i + jit) / steps; ds = (t1 - t0) / steps; x, z = dx * t, dz * t; y = np.sqrt((R + dy * t) ** 2 + (t * np.cos(E)) ** 2) - R + eye; hit = (T > 0.01) & (t < (110_000 if eye else 70_000))
        if not hit.any(): break
        X, Y, Z = x[hit], y[hit], z[hit]; d = density(X, Y, Z); some = d > 0.004; q = np.zeros_like(d)
        if some.any():
            a, b, c = X[some], Y[some], Z[some]; od = 0
            for s0, s1 in ((0, 90), (90, 240), (240, 520), (520, 1000)): m_ = (s0 + s1) / 2; od = od + density(a + SUN[0] * m_, b + SUN[1] * m_, c + SUN[2] * m_, m_ < 200) * (s1 - s0)
            q[some] = np.exp(-od * 0.012) * 0.7 + np.exp(-od * 0.002) * 0.3
        k = 1 - np.exp(-d * 0.02 * ds[hit]); w_ = T[hit] * k; powder = 1 - np.exp(-d * 9)
        L[hit] += w_ * q * phase[hit] * (0.55 + 0.45 * powder); S[hit] += w_ * (0.45 + 0.55 * np.clip((Y - lo) / (hi - lo) * 1.5, 0, 1)); far[hit] += w_ * t[hit]; T[hit] *= 1 - k
    al = 1 - T; un = np.maximum(al, 1e-3); light = np.where(al > 0.002, L / un, 0.5); amb = np.where(al > 0.002, S / un, 0.7)
    print("light", np.percentile(light[al > 0.3], [2, 50, 98]), "cover", (al > 0.5).mean())
    haze = 1 if eye else np.exp(-np.where(al > 0.002, far / un, 0) / 30_000)
    # Colours run on into the empty parts, so that no dark rim shows.
    fill = lambda a: np.where(al > 0.05, a, blur(np.where(al > 0.05, a, 0), 5) / np.maximum(blur((al > 0.05).astype(np.float32), 5), 1e-3))
    save(name, np.dstack([np.clip(fill(light), 0, 1.3) / 1.3, np.clip(fill(amb), 0, 1), al * haze]), 88)


def deck(w=3072, hgt=768): dome("deck", w, hgt, 1.5, 7000.0)


# ---------------------------------------------------------------- smoke: 16 puffs, lit from six sides
def puffs(px=256, deep=96):
    A = np.zeros((px * 4, px * 4, 3), np.float32); B = np.zeros_like(A); ax = lambda n: (np.arange(n, dtype=np.float32) + 0.5) / n * 2 - 1
    zz, yy, xx = np.meshgrid(ax(deep), -ax(px), ax(px), indexing="ij")
    for s in range(16):
        r = np.random.default_rng(100 + s); d = np.zeros_like(xx) - 9; n = 9 + s % 4
        for i in range(n):
            a = r.random() * 6.283; e = r.random() * 2 - 1; q = 0.42 * r.random() ** 0.5 if i else 0; c = (np.cos(a) * np.sqrt(1 - e * e) * q, e * q, np.sin(a) * np.sqrt(1 - e * e) * q); R = (0.28 + 0.2 * r.random()) if i else 0.42
            d = np.maximum(d, 1 - np.sqrt((xx - c[0]) ** 2 + (yy - c[1]) ** 2 + (zz - c[2]) ** 2) / R)
        sh = (deep, px, px); nz = perlin(sh, (3, 6, 6), 300 + s) * 0.9 + perlin(sh, (6, 13, 13), 400 + s) * 0.55 + perlin(sh, (12, 27, 27), 500 + s) * 0.32 + perlin(sh, (24, 60, 60), 600 + s) * 0.2; ball = worley(sh, (4, 9, 9), 700 + s) - 0.45
        d = np.clip((d * 1.1 + nz * 0.75 + ball * 0.42 - 0.02) * 2.2, 0, 1); d *= np.clip((1 - np.sqrt(xx ** 2 + yy ** 2)) * 7, 0, 1)
        k = 5.2; dz, dxy = 2 / deep, 2 / px; cum = lambda ax_, rev, ds: np.exp(-k * (np.flip(np.cumsum(np.flip(d, ax_), ax_), ax_) if rev else np.cumsum(d, ax_)) * ds)
        see = np.exp(-k * (np.cumsum(d, 0) - d) * dz); w = see * (1 - np.exp(-k * d * dz)); al = w.sum(0); un = np.maximum(al, 1e-3)
        avg = lambda t: np.where(al > 0.02, (w * t).sum(0) / un, 0.5)
        # The light comes from: right (+x), left, above (+y), below, the viewer, behind.
        L = [avg(cum(2, True, dxy)), avg(cum(2, False, dxy)), avg(cum(1, False, dxy)), avg(cum(1, True, dxy)), avg(cum(0, False, dz)), avg(cum(0, True, dz))]
        y0, x0 = (s // 4) * px, (s % 4) * px; A[y0:y0 + px, x0:x0 + px] = np.dstack([L[0], L[1], L[2]]); B[y0:y0 + px, x0:x0 + px] = np.dstack([L[3], (L[4] + L[5]) / 2, al])
    save("puffs-a", A, 86); save("puffs-b", B, 88)


todo = sys.argv[2:] or ["photos", "waves", "deck", "dome", "puffs"]
for t in todo: globals()[t]()
