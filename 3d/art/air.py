"""Works out the colours of a clear sky (../src/art/air.bin): sunlight scattered by the air, dust and ozone over a point near
sea level, for the sun at each of a list of heights from well below the horizon to 30 degrees up. Needs numpy.

    python3 art/air.py

After S. Hillaire, "A Scalable and Production Ready Sky and Atmosphere Rendering Technique" (2020), and its figures for the air.
air.bin: u8 how many sun heights (N), u8 steps round (A), u8 steps up (E), u8 0; then for each sun height nine float32: its height
in degrees, the sun's own light after the air it has come through (r, g, b), what the whole sky throws on level ground (r, g, b),
the scale of its picture, 0; then for each, A x E rgb bytes, the light from each part of the sky as scale x (byte / 255) squared.
Round goes from the sun (0) to the far side (180 degrees), a step at each end; up goes as the square root of the sine.
"""
import os, struct
import numpy as np

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'art', 'air.bin')
SUNS = [-14, -12, -10, -8, -7, -6, -5, -4, -3, -2, -1, 0, 1, 2, 3.5, 5, 7.5, 10, 15, 20, 30]
A, E = 24, 24
GROUND, TOP = 6360e3, 6460e3
RAY, RAY_H = np.array([5.802, 13.558, 33.1]) * 1e-6, 8000.0
MIE, MIE_OUT, MIE_H, G = 3.996e-6, 4.44e-6, 1200.0, 0.8
OZONE = np.array([0.650, 1.881, 0.085]) * 1e-6
ALBEDO = 0.25


def thick(h):
    """What's lost per metre at a height, and what the air and the dust each scatter."""
    h = np.maximum(h, 0); r, m, o = np.exp(-h / RAY_H), np.exp(-h / MIE_H), np.maximum(0, 1 - np.abs(h - 25000) / 15000)
    return r[..., None] * RAY + (m * MIE_OUT)[..., None] + o[..., None] * OZONE, r[..., None] * RAY, (m * MIE)[..., None]


def reach(r, mu, floor=True):
    """How far a ray goes, from radius r at cosine mu, before the top of the air (or the ground)."""
    out = -r * mu + np.sqrt(np.maximum(0, TOP ** 2 - r * r * (1 - mu * mu)))
    d = GROUND ** 2 - r * r * (1 - mu * mu)
    hit = (d >= 0) & (mu < 0)
    return np.where(hit & floor, -r * mu - np.sqrt(np.maximum(d, 0)), out), hit


def through(r, mu, n=60):
    """The share of light that gets in from the top along a ray; none if the ground's in the way."""
    far, hit = reach(r, mu, False)
    t = far[..., None] * ((np.arange(n) + 0.5) / n) ** 2; dt = far[..., None] * 2 * (np.arange(n) + 0.5) / n / n
    h = np.sqrt(r[..., None] ** 2 + t * t + 2 * r[..., None] * mu[..., None] * t) - GROUND
    out = np.exp(-(thick(h)[0] * dt[..., None]).sum(-2))
    # The sun is half a degree wide, so it sets over a few hundred metres of height rather than all at once.
    low = mu + np.sqrt(np.maximum(0, 1 - (GROUND / r) ** 2))
    return out * np.clip(low / 0.0093 + 0.5, 0, 1)[..., None]


HS, MUS = 48, 256
hgrid = GROUND + 50 + (TOP - GROUND - 100) * (np.arange(HS) / (HS - 1)) ** 2.2
mgrid = np.sign(np.linspace(-1, 1, MUS)) * np.abs(np.linspace(-1, 1, MUS)) ** 2 # fine round the horizon
SEEN = through(*np.meshgrid(hgrid, mgrid, indexing='ij'))


def seen(r, mu):
    y = np.interp(r, hgrid, np.arange(HS)); x = np.interp(mu, mgrid, np.arange(MUS))
    j = np.minimum(y.astype(int), HS - 2); i = np.minimum(x.astype(int), MUS - 2); v, u = (y - j)[..., None], (x - i)[..., None]
    return (SEEN[j, i] * (1 - u) + SEEN[j, i + 1] * u) * (1 - v) + (SEEN[j + 1, i] * (1 - u) + SEEN[j + 1, i + 1] * u) * v


def along(r, mu, mus, nu, many=None, n=48, even=False):
    """Light scattered into a ray, and how much of each step still gets out: r, mu the ray, mus the sun's cosine at its start, nu between them."""
    far, hit = reach(r, mu)
    k = (np.arange(n) + 0.5) / n
    t, dt = far[..., None] * k * k, far[..., None] * 2 * k / n
    R = np.sqrt(r[..., None] ** 2 + t * t + 2 * r[..., None] * mu[..., None] * t)
    ms = np.clip((r[..., None] * mus[..., None] + t * nu[..., None]) / R, -1, 1)
    lost, ray, mie = thick(R - GROUND)
    out = np.exp(-(np.cumsum(lost * dt[..., None], -2) - lost * dt[..., None] * 0.5))
    sun = seen(R, ms)
    if even: pr = pm = 1 / (4 * np.pi)
    else:
        pr = 3 / (16 * np.pi) * (1 + nu * nu)[..., None, None]
        pm = (3 / (8 * np.pi) * (1 - G * G) * (1 + nu * nu) / ((2 + G * G) * (1 + G * G - 2 * G * nu) ** 1.5))[..., None, None]
    s = sun * (ray * pr + mie * pm)
    if many is not None: s = s + many(R, ms) * (ray + mie)
    light = (s * out * dt[..., None]).sum(-2)
    pass_on = ((ray + mie) * out * dt[..., None]).sum(-2)
    # The lit ground at the end of a ray that meets it.
    RG = np.full(far.shape, GROUND + 50.0); mg = np.clip((r * mus + far * nu) / RG, -1, 1)
    light = light + np.where(hit[..., None], np.exp(-(lost * dt[..., None]).sum(-2)) * seen(RG, mg) * np.maximum(mg, 0)[..., None] * ALBEDO / np.pi, 0)
    return light, pass_on


# Light scattered more than once: the same all round, by height and by the sun's.
MH, MM = 32, 96
mh = GROUND + 100 + (TOP - GROUND - 200) * (np.arange(MH) / (MH - 1)) ** 2; mm = np.sign(np.linspace(-0.7, 1, MM)) * np.linspace(-0.7, 1, MM) ** 2 # fine round the horizon
z = (np.arange(16) + 0.5) / 8 - 1; az = (np.arange(16) + 0.5) / 8 * np.pi
rr, ss, zz, aa = np.meshgrid(mh, mm, z, az, indexing='ij')
nu = zz * ss + np.sqrt(np.maximum(0, 1 - zz ** 2)) * np.sqrt(np.maximum(0, 1 - ss ** 2)) * np.cos(aa)
L2, f = along(rr, zz, ss, nu, n=32, even=True)
MANY = L2.mean((2, 3)) / (1 - f.mean((2, 3)))


def many(r, mu):
    y = np.interp(r, mh, np.arange(MH)); x = np.interp(mu, mm, np.arange(MM))
    j = np.minimum(y.astype(int), MH - 2); i = np.minimum(x.astype(int), MM - 2); v, u = (y - j)[..., None], (x - i)[..., None]
    return (MANY[j, i] * (1 - u) + MANY[j, i + 1] * u) * (1 - v) + (MANY[j + 1, i] * (1 - u) + MANY[j + 1, i + 1] * u) * v


up = (np.arange(E) / (E - 1)) ** 2; up[0] = 0.002
turn = np.arange(A) / (A - 1) * np.pi
head, body = [], []
for deg in SUNS:
    s = np.sin(np.radians(deg)); c = np.cos(np.radians(deg)); r = np.full((E, A), GROUND + 400.0)
    U, T = np.meshgrid(up, turn, indexing='ij'); H = np.sqrt(1 - U * U)
    L = along(r, U, np.full_like(U, s), U * s + H * c * np.cos(T), many, n=80)[0]
    sun = seen(np.array([GROUND + 400.0]), np.array([s]))[0]
    # What falls on level ground: over the half ball, by the area each point stands for.
    g = np.gradient(up); w = (g * up)[:, None] * np.where((np.arange(A) == 0) | (np.arange(A) == A - 1), 0.5, 1)[None] * (2 * np.pi / (A - 1))
    sky = (L * w[..., None]).sum((0, 1))
    k = L.max()
    head.append(struct.pack('<9f', deg, *sun, *sky, k, 0)); body.append(np.round(np.sqrt(L / k) * 255).astype(np.uint8).tobytes())
    print(f'{deg:6.1f} sun {sun.round(3)} sky {sky.round(4)} zenith {L[-1, 0].round(4)} low {L[1, 0].round(4)} away {L[1, -1].round(4)}')
open(OUT, 'wb').write(bytes([len(SUNS), A, E, 0]) + b''.join(head) + b''.join(body))
print(OUT, os.path.getsize(OUT), 'bytes')
