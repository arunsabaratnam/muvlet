"""Rebuild the four Muvlet character artboards inside their existing Rive containers.

Run python3 scripts/coaches/build.py from a checkout with assets/coaches.
Each process constructs a single vector hierarchy and compiles its timeline tracks.
The app bindings and input defaults stay intact. Only neutral return timing changes.
Rive 7 field IDs follow github.com/rive-app/rive-runtime/tree/main/include/rive/generated.
"""

import sys
from hashlib import sha256
import subprocess
from math import cos, sin, pi, atan2, hypot, radians, sqrt
from pathlib import Path
from struct import pack
from collections import defaultdict

coaches = ("rex", "axel", "sage", "luna")
if __name__ == "__main__" and len(sys.argv) == 1:
    for coach in coaches:
        subprocess.run([sys.executable, __file__, coach], check=True)
    sys.exit(0)
if len(sys.argv) != 2 or sys.argv[1] not in coaches:
    raise SystemExit("Expected rex, axel, sage or luna")
name = sys.argv[1]
rex, axel, sage, luna = (name == n for n in coaches)
path_out = Path(__file__).resolve().parents[2] / "assets" / "coaches" / (name + ".riv")
FPS = 60
# Body clips follow the original state machine indices. Timings are in frames.
actions = dict(
    wave=144,
    hello=80,
    bow=88,
    jump=45,
    clap=102,
    dance=178,
    victory=132,
    thumbsUp=95,
    highFive=78,
    flex=104,
    spin=91,
    backflip=114,
    laugh=105,
    love=116,
    sad=142,
    surprised=88,
    shrug=90,
    nod=54,
    shake=64,
    think=136,
    idea=116,
    confused=107,
    pout=97,
    embarrassed=124,
    sneeze=100,
    peekaboo=116,
    fall=158,
    walk=138,
    run=102,
    squat=126,
    jacks=100,
    lift=178,
    stretch=178,
    punch=76,
    tired=120,
    drink=178,
    yawn=154,
    sleep=430,
    wake=110,
    point=101,
    lookAround=126,
    giggle=78,
    cheer=140,
    fidget=118,
)
moods = "neutral happy excited proud surprised thinking concerned determined sleepy".split()
durations = {"idle": (210, 224, 226, 252)[coaches.index(name)], **actions}
stream = []
objects = []


def u(n):
    return bytes([n]) if n < 128 else bytes([128 | (n & 127)]) + u(n >> 7)


def enc(k, v):
    if isinstance(v, str):
        raw = v.encode()
        return u(len(raw)) + raw
    if isinstance(v, bytes):
        return u(len(v)) + v
    if k == 37:
        return pack("<I", v)
    if k in {
        7,
        8,
        13,
        14,
        15,
        16,
        17,
        18,
        20,
        21,
        24,
        25,
        26,
        31,
        47,
        70,
        84,
        85,
        86,
        87,
        89,
        90,
        91,
        123,
        124,
        161,
        162,
        163,
    }:
        return pack("<f", v)
    return u(v)


def emit(t, p=None):
    stream.append(u(t) + b"".join(u(k) + enc(k, v) for k, v in (p or {}).items()) + b"\0")


def add(t, p):
    objects.append((t, p))
    return len(objects) - 1


def node(parent, name, x=0, y=0, r=0):
    return add(2, {4: name, 5: parent, 13: x, 14: y, 15: r})


def shape(parent, name, x=0, y=0, r=0):
    return add(3, {4: name, 5: parent, 13: x, 14: y, 15: r})


def paint(s, color, stroke=0):
    p = add(24, {5: s, 47: stroke, 48: 1, 49: 1}) if stroke else add(20, {5: s})
    add(18, {5: p, 37: color})


def oval(parent, name, x, y, w, h, color, r=0):
    s = shape(parent, name, x, y, r)
    add(4, {5: s, 20: w, 21: h})
    paint(s, color)
    return s


def pill(parent, name, x, y, w, h, radius, color, r=0):
    s = shape(parent, name, x, y, r)
    add(7, {5: s, 20: w, 21: h, 164: 1, 31: radius, 161: radius, 162: radius, 163: radius})
    paint(s, color)
    return s


def path(parent, name, points, color, width=0):
    # A point can carry incoming and outgoing handle offsets.
    s = shape(parent, name)
    p = add(16, {5: s, 32: int(not width)})
    vertices = []
    for x, y, *handles in points:
        dx, dy, ex, ey = handles or [0, 0, 0, 0]
        vertices.append(
            add(
                6,
                {
                    5: p,
                    24: x,
                    25: y,
                    84: atan2(dy, dx),
                    85: hypot(dx, dy),
                    86: atan2(ey, ex),
                    87: hypot(ex, ey),
                },
            )
        )
    paint(s, color, width)
    return s, vertices


def line(p, n, x, y, X, Y, c, w):
    return path(p, n, [(x, y), (X, Y)], c, w)[0]


def arc(p, n, x, y, X, Y, control, color, width):
    a, b = control
    return path(
        p,
        n,
        [(x, y, 0, 0, (a - x) * 2 / 3, (b - y) * 2 / 3), (X, Y, (a - X) * 2 / 3, (b - Y) * 2 / 3, 0, 0)],
        color,
        width,
    )[0]


def leg(parent, side, a, target):
    thigh = add(41, {4: side + ".thigh", 5: parent, 90: 18 * a, 91: 24, 89: 27.006, 15: pi / 2})
    shin = add(40, {4: side + ".shin", 5: thigh, 89: 27.006})
    add(81, {4: side + ".ankleIK", 5: shin, 173: target, 174: int(a > 0), 175: 1})
    pill(shin, "sock", 23.1, 0, 9, 12, 2.3, ivory)
    for part in (shin, thigh):
        line(part, "leg", 0, 0, 27.006, 0, deep, 11.5)
        oval(part, "knee", 0, 0, 11.5, 11.5, deep)


# Draw the foreground first. Feet and contact shadow live in world coordinates.
orange, deep, edge, light = 0xFFFF892E, 0xFFEC591E, 0xFFDA451D, 0xFFFFB449
ink, navy, ivory, white = 0xFF302442, 0xFF303454, 0xFFFFF9F0, 0xFFFFFFFF
ink, white = 0xFF302442, 0xFFFFFFFF
main, deep, browColor, blush = {
    "axel": (orange, deep, 0xFFAD401B, 0xFFFFB957),
    "rex": (0xFF4877FF, 0xFF2C52D8, 0xFF213A92, 0xFF89B6FF),
    "sage": (0xFF28C6A0, 0xFF119D85, 0xFF087564, 0xFFFF9A8D),
    "luna": (0xFFA084FA, 0xFF7956DC, 0xFF5B38AE, 0xFFFFA1C7),
}[name]
board = add(1, {4: name, 7: 200, 8: 190, 196: 0, 583: 0})
# Turn the whole rig together while the shadow remains on the floor.
pivot = node(board, "rotation", 100, 95)
world = node(pivot, "stage", -100, -95)
accent = node(world, "accent", 100, 105)
stage = node(accent, "character", -100, -105)
mass = node(stage, "mass")
if axel:
    pelvis = node(stage, "pelvis", 100, 90)
shell = node(mass, "silhouette")
face = node(shell, "face")
expression = node(face, "expression")
# Props have a single anchor. Wrist, grip and object rotate together.
weights = {}
for a in [-1, 1]:
    w = weights[a] = node(stage, "dumbbell")
    pill(w, "knuckles", 0, 0, 14, 13, 6, deep)
    for k in [-1, 1]:
        pill(w, "end", k * 20, 0, 6, 9, 2, 0xFF292844)
        pill(w, "plate", k * 14, 0, 9, 23, 3.8, 0xFF343654)
        pill(w, "shine", k * 14, -6, 5.3, 3, 1.5, 0xFF636D91)
    pill(w, "bar", 0, 0, 28, 5, 2, 0xFF727D98)
bottle = node(stage, "water bottle")
near_arm, near_v = path(stage, "near forearm", [(0, 0), (0, 0)], deep, 13.4)
pill(bottle, "grip", -1, 22, 17, 12, 6, deep, -0.25)
pill(bottle, "thumb", -6, 16, 7, 8, 3, deep, 0.38)
pill(bottle, "spout", 0, 3, 8, 7, 2, 0xFF30404E)
pill(bottle, "cap", 0, 7, 17, 6, 2.7, 0xFFFFB32F)
pill(bottle, "gloss", -5, 16, 2.6, 8, 1.3, 0xFFC1FAFA)
pill(bottle, "base", 0, 31, 18, 7, 3.5, 0xFF408CD6)
pill(bottle, "water", 0, 25, 18, 16, 3, 0xFF439CF3)
pill(bottle, "bottle", 0, 20, 18, 27, 5, 0xFF82DBFF)
sip = oval(face, "sip", 0, 18, 5.4, 6.9, ink)
# Hands that cross the face need a foreground drawing layer.
heart = node(stage, "heart")
path(
    heart,
    "love",
    [(0, 13, -4, -3, 4, -3), (14, -4, 0, 7, 0, -10), (0, -9, 6, -7, -6, -7), (-14, -4, 0, -10, 0, 7)],
    0xFFFF4667,
)
oval(heart, "reflection", -7, -6, 5, 3, white, -0.5)
front = {}
for a in [-1, 1]:
    pad = node(stage, "palm")
    oval(pad, "palm", 0, 0, 21, 21, deep)
    thumb = pill(pad, "thumb", -5, -11, 8, 17, 4, deep, 0.1)
    index = pill(pad, "index", 11, -4, 19, 7, 3.5, deep)
    sleeve, points = path(stage, "forearm", [(0, 0), (0, 0)], deep, 13.6)
    front[a] = (pad, thumb, index, sleeve, points)
features = {}
gaze = {}
auto_lids = {}

for a, side in [(-1, "left"), (1, "right")]:
    socket = node(face, side + ".socket", a * 14.45, -2.6)
    brow = node(socket, side + ".brow", 0, -18)
    arc(brow, "brow", -5, 1, 5, 1, (0, -1.5), browColor, 4.3 if rex else 3.3)
    lid = node(socket, side + ".smileLid")
    arc(lid, "lid", -8, 1.6, 8, 1.6, (0, -8), ink, 4)
    if luna:
        lash = node(socket, side + ".lashes")
        line(lash, "lash", a * 11, -6, a * 17.6, -10, ink, 2.9)
        line(lash, "lash", a * 12, -3, a * 18.8, -4.2, ink, 2.9)
        features[side] = lash
    auto_lids[a] = node(socket, side + ".blink")
    eye = node(auto_lids[a], side + ".eye")
    aperture = shape(eye, side + ".aperture")
    add(4, {5: aperture, 20: 29.6, 21: 29.6})
    add(42, {5: eye, 92: aperture, 93: 0, 94: 1})
    top = aperture
    gaze[a] = node(eye, side + ".aim")
    pupil = node(gaze[a], side + ".pupil", -a * 2, 0)
    oval(pupil, "catchlight", 3.7, -4.2, 6.2, 6.2, white)
    oval(pupil, "twinkle", -4.1, 3.5, 2.4, 2.4, white)
    oval(pupil, "iris", 0, 0, 17.6, 19.1, ink)
    oval(eye, "sclera", 0, 0, 29.6, 30, white)
    cheek = oval(face, "cheek", a * 28, 10.5, 10 if rex else 13.3, 4.4 if rex else 6, blush, a * 0.04)
    features[a] = (socket, brow, eye, pupil, lid, cheek, top)
smirk = node(expression, "determined", 0, 19)
arc(smirk, "smirk", -7, -0.6, 7, -2 if rex else -0.6, (0, 5.8), ink, 3.8)
mouth = node(expression, "mouth", 0, 19)
# The curved smile and inner shapes share a single jaw control.
path(
    mouth,
    "tongue",
    [(-6, 4, 3, 4, 3, -3.2), (6, 4, -3, -3.2, -2.6, 4), (0, 6.9, 2.4, 0, -2.4, 0)],
    0xFFFF7281,
)
path(
    mouth,
    "teeth",
    [(-8.7, -5.2, 2.4, 6, 4, 2.1), (8.7, -5.2, -4, 2.1, -2.4, 6), (0, -0.9, 4, 0, -4, 0)],
    white,
)
path(
    mouth,
    "smile",
    [
        (-11.5, -5, -0.5, -2.6, 1.2, 7.7),
        (0, 8.1, -6, 0, 6, 0),
        (11.5, -5, -1.2, 7.7, 0.5, -2.6),
        (8.7, -7.3, 1.9, -0.8, -4, 1.9),
        (-8.7, -7.3, 4, 1.9, -1.9, -0.8),
    ],
    ink,
)
speech = node(face, "speech", 0, 19)
oval(speech, "lip", 0, 0, 19, 13, ink)

if axel:
    # Dial marks make the stopwatch identifiable at icon size.
    pill(shell, "twelve", 0, -31, 4.6, 7.2, 2.3, deep)
    for a in (-1, 1):
        pill(shell, "tick", a * 21, -25.7, 3, 5.3, 1.5, light, a * 0.68)
    oval(shell, "dial face", 0, -3, 89, 75, orange)
    oval(shell, "case", 0, 0, 89, 81, deep)
    crown = node(shell, "crown", 0, -36)
    pill(crown, "button", 0, -13, 29, 11, 5.3, orange)
    pill(crown, "lower lip", 0, -10, 29, 9, 4.4, deep)
    pill(crown, "stem", 0, -4, 14, 12, 3, edge)
    pill(shell, "split time", 34, -27, 11, 17, 4.9, deep, 0.73)
elif rex:
    band = node(shell, "headband", 0, -30)
    tie = node(band, "knot", 43, 2)
    oval(tie, "knot", 0, 0, 12, 12, 0xFFEE3049)
    tie1 = node(tie, "top ribbon")
    tie2 = node(tie, "lower ribbon")
    path(tie1, "tail", [(0, 3, 0, -10, 11, -1), (22, -15, -4, 14, -15, 2)], 0xFFFF4655)
    path(tie2, "tail", [(0, 2, 10, -5, 5, 10), (22, 8, -9, 6, -6, -5)], 0xFFD83249)
    arc(band, "band", -46, 3, 46, 3, (0, -15), 0xFFFF4655, 13)
    # The bottom of the bell stays flat through the weight shift.
    path(
        shell,
        "bell",
        [
            (-50, 7, 0, -32, 0, 18),
            (0, 38, -34, 0, 34, 0),
            (50, 7, 0, 18, 0, -32),
            (0, -48, 32, 0, -32, 0),
        ],
        main,
    )
    path(
        shell,
        "base",
        [(-50, 7, 0, 0, 0, 13), (-32, 46, -13, 0, 18, 0), (32, 46, -18, 0, 13, 0), (50, 7, 0, 13, 0, 0)],
        deep,
    )
    path(shell, "handle", [(-28, -38, 0, 0, 0, -45), (28, -38, 0, -45, 0, 0)], deep, 18)
elif sage:
    # A flexible tip shares its displacement with the short reflected highlight.
    shine, hv = path(shell, "shine", [(-25, -36, 0, 0, 2, -6), (-12, -59, -5, 7, 0, 0)], 0xFFA6F7DD, 5.5)
    body, dv = path(
        shell,
        "drop",
        [
            (0, -84, -6, 0, 6, 0),
            (45, 10, 0, -38, 0, 19),
            (0, 40, 23, 0, -23, 0),
            (-45, 10, 0, 19, 0, -38),
        ],
        main,
    )
    oval(shell, "rounded base", 0, 10, 90, 74, deep)
else:
    hat = node(shell, "sleep cap", 0, -31)
    brim = node(hat, "brim")
    arc(brim, "fluff", -33, -3, 30, -5, (-4, -19), 0xFFFFFBF7, 8)
    path(
        hat,
        "cap",
        [
            (-33, -4, 14, -4, 9, -23),
            (18, -29, -21, -4, 10, 2),
            (35, -14, -3, -6, -8, -1),
            (24, -4, 2, -7, -24, -3),
        ],
        deep,
    )
    tail = node(hat, "cap tip", 19, -20)
    oval(tail, "pom", 27, 9, 17, 17, 0xFFFFD560)
    oval(tail, "gleam", 25, 6, 7, 5, 0xFFFFE8A6)
    path(tail, "fold", [(-2, -9, 1, 7, 14, 1), (26, 8, -4, -9, -9, -5), (-3, 11, 6, -10, -2, -11)], deep)
    oval(hat, "fold seam", 17, -17, 19, 16, deep)

    def cloud(y, color):
        oval(shell, "left puff", -31, 7 + y, 51, 50, color)
        oval(shell, "right puff", 31, 7 + y, 51, 50, color)
        pill(shell, "pillow", 0, 3 + y, 86, 65, 29, color)
        oval(shell, "cloud top", 0, -11 + y, 95, 60, color)

    cloud(0, main)
    cloud(6, deep)
arms = {}
feet = {}
for a, side in [(-1, "left"), (1, "right")]:
    hand = node(stage, side + ".hand")
    objects[hand][1][16] = a
    if axel:
        pill(hand, "sweatband", 0, -10.5, 16.4, 6.6, 3.2, white)
    if rex:
        pill(hand, "cuff", 0, -10, 18.5, 6.2, 3, 0xFFFF4655)
    oval(hand, "thumb", -7, 0.8, 8, 10, deep, -0.44)
    oval(hand, "mitt", 0, 1, 20 if rex else 18, 20 if rex else 18, deep)
    fingers = node(hand, "open palm")
    for j, x in enumerate([-5.4, 0.5, 6.2]):
        pill(fingers, "finger", x, 7.6 - (j != 1) * 1.3, 6.3, 12.6, 3.1, deep, (1 - j) * 0.18)
    arm, verts = path(stage, side + ".soft arm", [(0, 0), (0, 0), (0, 0)], deep, 16 if rex else 13.5)
    arms[a] = (hand, fingers, verts)
    if axel:
        foot = node(stage, side + ".shoe", 100 + a * 18, 168)
        objects[foot][1][16] = a
        feet[a] = foot
        pill(foot, "outsole", 2, 10, 36.5, 5.8, 2.9, white)
        for x in [-6, 0.4]:
            pill(foot, "speed stripe", x, 3.7, 3.4, 11.4, 1.7, orange, -0.62)
        path(
            foot,
            "trainer",
            [
                (-15, 7, 0, -10, 0, 1),
                (19, 7, 0, 1, 0, -9),
                (5, -4.5, 7.5, 1, -5, -1.1),
                (-6, -6.4, 4.6, 0, -5.6, 0),
            ],
            navy,
        )
        leg(pelvis, side, a, foot)
glints = []
for i in range(3):
    star = node(board, "spark" + str(i))
    path(
        star,
        "light",
        [
            (0, -10, -1.4, 6, 1.4, 6),
            (8, 0, -5, -1.3, -5, 1.3),
            (0, 10, 1.4, -6, -1.4, -6),
            (-8, 0, 5, 1.3, 5, -1.3),
        ],
        0xFFFFB014 if i != 2 else 0xFFFFCC42,
    )
    glints.append(star)
shadow = oval(board, "shadow", 100, 181.5, 87, 9, 0x232E2858)


# Pose splines. Preserve velocity through intermediate keys and ease at reversals.
def curve(t, *pairs):
    if t <= pairs[0][0]:
        return pairs[0][1]
    if t >= pairs[-1][0]:
        return pairs[-1][1]
    i = next(j for j, k in enumerate(pairs) if k[0] >= t) - 1

    def tangent(j):
        if j == 0 or j == len(pairs) - 1:
            return 0
        (a, b), (c, d), (e, f) = pairs[j - 1 : j + 2]
        m = (d - b) / (c - a)
        n = (f - d) / (e - c)
        return 2 * m * n / (m + n) if m * n > 0 else 0

    (x, y), (X, Y) = pairs[i : i + 2]
    q = (t - x) / (X - x)
    return (
        y
        + (Y - y) * q * q * (3 - 2 * q)
        + (X - x) * q * (1 - q) * ((1 - q) * tangent(i) - q * tangent(i + 1))
    )


def clamp(x):
    return min(1, max(0, x))


def pose(action, t):
    output = {}

    def key(obj, **values):
        for n, v in values.items():
            output[(obj, int(n[1:]))] = v

    def c(*keys, delay=0):
        return curve(t - delay, *keys)

    def blink(start, hold=1):
        return c((start, 0), (start + 4, 1), (start + 4 + hold, 1), (start + 11 + hold, 0))

    # Animate attention before shifting the body. Phase is measured in frames.
    duration = durations[action]
    phase = t / duration
    x = y = tilt = squash = look = down = shut = joy = focus = brows = turn = nod = drag = lift = 0
    prop = swallow = stretch = flex = 0
    grin = 0.69 if rex else 0.78 if sage else 0.7
    neutral = grin
    sign = -1 if luna or rex else 1
    if action == "idle":
        inhale = 0.5 - 0.5 * cos(phase * pi * 4)
        squash = (0.025 if rex else 0.04 if sage else 0.016) * inhale
        x = (1.1 if rex else 2.4 if sage else 3) * sin(phase * pi * 2)
        tilt = (1.5 if rex else 3) * sin(phase * pi * 2)
        drag = sin(phase * pi * 4) * (0.6 if rex else 1)
        if luna:
            y = -7 * inhale
        elif sage:
            y = -3.2 * inhale
        shut = blink(32 + (19 if sage else 0), 4 if luna else 1) + blink(duration - 54, 2)
        look = sign * c((0, 0), (61, 0), (69, 2.8), (109, 2.8), (117, 0))
        turn = sign * c((0, 0), (65, 0), (84, 2.2), (114, 2.2), (140, 0))
        brows = c((0, 0), (64, 0), (82, 0.8), (118, 0.4), (149, 0))
        grin += c((0, 0), (61, 0), (74, -0.15), (133, 0.15), (167, 0))
    if action == "nod":
        nod = c((0, 0), (7, -1), (17, 3.1), (29, -0.65), (36, 1.3), (51, 0))
        tilt = -nod * 1.2
        squash = nod * 0.024
        y = nod * (1.45 if luna else 0.45)
        shut = blink(10, 2)
        grin += c((0, 0), (15, 0.3), (34, 0.22), (53, 0))
        drag = c((0, 0), (13, -0.55), (23, 1), (34, -0.36), (48, 0))
    if action == "wave":
        x = sign * c((0, 0), (17, 2), (38, -5.4), (69, -3.8), (92, -4.5), (118, 0.9), (141, 0))
        tilt = sign * c(
            (0, 0), (15, 3), (35, -9), (50, -5), (67, -7.4), (88, -5.5), (115, 3.1), (140, 0)
        )
        squash = c(
            (0, 0),
            (17, 0.065),
            (32, -0.041),
            (48, 0.014),
            (69, 0),
            (96, 0),
            (111, 0.045),
            (124, -0.015),
            (140, 0),
        )
        y = c((0, 0), (19, 1), (36, -3.5), (66, -1), (96, -2), (116, 0), (144, 0))
        if luna:
            y *= 2.55
        if sage:
            y *= 1.65
        down = c((0, 0), (9, -1.4), (26, 0))
        look = sign * c((0, 0), (6, 3), (17, 3), (25, 0))
        turn = sign * c((0, 0), (17, 2.8), (39, 0.5), (99, 0.2), (126, 0))
        shut = blink(15) + blink(100, 4 if luna else 1)
        brows = c((0, 0), (11, 1), (18, -0.25), (34, 1), (61, 0.45), (105, 0.2), (131, 0))
        grin = c((0, neutral), (14, 0.51), (36, 1.18), (65, 1.02), (97, 1.12), (129, neutral))
        drag = sign * c(
            (0, 0),
            (19, -0.49),
            (37, 1),
            (56, -0.33),
            (72, 0.39),
            (89, 0),
            (117, -0.76),
            (133, 0.3),
            (144, 0),
        )
    if action == "victory":
        # A short, weighty pop, an elastic second bounce, or a slow suspended rise.
        air = clamp((t - 24) / (39 if rex else 48 if sage else 65))
        lift = (29 if rex else 33 if sage else 27) * 4 * air * (1 - air)
        if luna:
            lift = 27 * sin(air * pi) ** 2
        end = 63 if rex else 72 if sage else 89
        if sage:
            bounce = clamp((t - 82) / 21)
            lift += 7 * 4 * bounce * (1 - bounce)
        squash = c(
            (0, 0),
            (7, -0.01),
            (17, 0.132),
            (24, -0.077),
            (38, -0.008),
            (51, 0.021),
            (end - 4, -0.045),
            (end + 5, 0.127),
            (end + 15, -0.029),
            (end + 24, 0.016),
            (124, 0),
        )
        if luna:
            squash *= 0.42
        tilt = c((0, 0), (15, 4), (35, -9), (48, -7), (end, 4.5), (end + 10, -2), (119, 0))
        if sage:
            tilt *= -1
        x = c((0, 0), (18, -1), (44, 3), (end + 5, -1), (end + 19, 0.5), (119, 0))
        y = -lift
        down = c((0, 0), (7, -2.2), (18, -2), (32, 0))
        nod = c((0, 0), (17, 1.1), (27, -1.8), (48, 0), (end + 5, 1.85), (end + 16, -0.7), (126, 0))
        shut = blink(11) + blink(29, 18 if rex else 24 if sage else 34) + blink(end + 1, 2)
        joy = c((0, 0), (23, 0), (32, 1), (end - 7, 1), (end + 6, 0))
        brows = c((0, 0), (13, -0.42), (33, 1), (end, 0.25), (122, 0))
        grin = c(
            (0, neutral),
            (17, 0.28),
            (32, 1.28),
            (end - 8, 1.23),
            (end + 4, 0.7),
            (end + 16, 1.08),
            (125, neutral),
        )
        drag = c(
            (0, 0),
            (19, -0.76),
            (31, 1),
            (49, -0.36),
            (end + 3, -1),
            (end + 15, 0.68),
            (end + 24, -0.25),
            (126, 0),
        )
    if action == "lift":
        # The two dumbbells follow the palms through two curls.
        prop = c((0, 0), (8, 0), (19, 1), (145, 1), (158, 0))
        flex = c(
            (0, 0), (25, 0), (45, 1), (54, 0.98), (75, 0.05), (86, 0.04), (106, 1), (117, 0.98), (143, 0)
        )
        squash = c(
            (0, 0),
            (22, 0.072),
            (45, -0.028),
            (56, 0.005),
            (76, 0.075),
            (85, 0.066),
            (104, -0.047),
            (115, 0),
            (145, 0.06),
            (164, -0.018),
            (178, 0),
        )
        tilt = c((0, 0), (22, -2), (44, 3.2), (77, 0), (109, -3.1), (143, 1), (166, 0))
        shut = blink(18) + blink(99, 7) + blink(144)
        focus = c((0, 0), (19, 0.45), (37, 1), (83, 0.8), (100, 1), (123, 0.32), (151, 0))
        grin = c((0, neutral), (30, 0.31), (74, 0.4), (112, 0.33), (138, 1.05), (174, neutral))
        down = c((0, 0), (11, 2.1), (28, 0), (100, -1.1), (127, 0))
        drag = c((0, 0), (28, -0.7), (50, 0.9), (78, -0.8), (108, 1), (142, -0.5), (168, 0))
    if action == "drink":
        prop = c((0, 0), (7, 0), (21, 1), (145, 1), (158, 0))
        sip_in = c((0, 0), (26, 0), (58, 1), (106, 1), (141, 0))
        swallow = c((0, 0), (57, 0), (67, 1), (76, 0), (86, 1), (97, 0))
        tilt = c((0, 0), (23, 6), (45, 2), (65, -9), (96, -7), (123, 4.2), (151, -2), (173, 0))
        nod = c((0, 0), (25, 1.4), (60, -1.6), (99, -1.3), (120, 2), (142, -0.5), (175, 0))
        x = c((0, 0), (24, 2), (62, -4), (100, -3.8), (125, 2.8), (170, 0))
        look = c((0, 0), (8, 2.4), (41, 2.2), (56, 0))
        down = c((0, 0), (12, 2), (41, 1.8), (60, 0))
        squash = (
            c(
                (0, 0),
                (25, 0.05),
                (60, -0.033),
                (99, -0.028),
                (124, 0.056),
                (141, -0.035),
                (154, 0.02),
                (174, 0),
            )
            + 0.032 * swallow
        )
        shut = blink(45, 53) + blink(127, 8)
        drag = c((0, 0), (29, -0.8), (71, 0.82), (103, 0.42), (127, -1), (146, 0.4), (167, 0))
        grin = c(
            (0, neutral), (43, 0.45), (55, 0.25), (106, 0.25), (128, 1.14), (145, 1), (173, neutral)
        )
    if action == "stretch":
        stretch = c((0, 0), (18, 0), (48, 1), (118, 1), (156, 0))
        tilt = c(
            (0, 0),
            (15, 3),
            (51, -13),
            (66, -13.5),
            (89, 11),
            (107, 12.5),
            (135, -3),
            (161, 0.9),
            (178, 0),
        )
        x = c((0, 0), (19, 1), (56, -9), (96, 9), (146, -1.5), (175, 0))
        squash = c(
            (0, 0),
            (17, 0.058),
            (43, -0.084),
            (73, -0.048),
            (104, -0.088),
            (146, 0.063),
            (161, -0.016),
            (178, 0),
        )
        y = c(
            (0, 0), (19, 4), (48, -13), (70, -9), (99, -15), (119, -10), (145, 4), (164, -1.6), (178, 0)
        )
        shut = blink(20, 103) + blink(152, 1)
        grin = c((0, neutral), (15, 0.44), (40, 0.23), (108, 0.24), (135, 0.96), (178, neutral))
        focus = 0.78 * stretch
        drag = c((0, 0), (27, -0.45), (60, 1), (92, -1), (117, 0.34), (145, -0.5), (164, 0.3), (178, 0))
    # Shared gesture envelopes use percentage of clip length. Anticipation and
    # follow-through can lead or trail the contact without moving the contact.
    time = 100 * phase

    def env(*pairs, lag=0):
        return curve(time - lag, *pairs)

    def hold(start, peak, end, settle, lag=0):
        return env((start, 0), (peak, 1), (end, 1), (settle, 0), lag=lag)

    def pulse(start, peak, end):
        return env((start, 0), (peak, 1), (end, 0))

    pose_in = hold(6, 32, 68, 94)
    recoil = pulse(70, 82, 98)
    prep = pulse(0, 13, 29)
    accent_pose = pose_in + 0.10 * pulse(22, 32, 43) - 0.05 * recoil
    flutter = sin(phase * pi * 4)
    frown = hips = rotation = spin = badge = heart_y = stride = step = spread = 0
    gather = cover = point = thumb = raise_hand = 0
    sweep = sign
    if action == "lift" and rex:
        flex = hold(13, 39, 49, 80)
        squash = 0.065 * prep - 0.036 * flex + 0.053 * recoil
        tilt = 2 * prep - 3 * flex + 1.6 * recoil
        focus = hold(10, 26, 55, 79)
        shut = hold(26, 34, 43, 52)
        grin = neutral - 0.36 * flex + 0.25 * recoil
        down = 1.7 * prep - 0.84 * flex
        drag = -0.6 * prep + 0.9 * flex - 0.65 * recoil
    if action == "hello":
        # Quick, two-handed greeting. The eyes find the viewer before the hands rise.
        raise_hand = hold(10, 34, 55, 87)
        squash = 0.055 * prep - 0.046 * pulse(17, 30, 56) + 0.032 * recoil
        lift = (6 if rex else 10 if luna else 7) * pulse(15, 39, 78)
        y = -lift + 1.6 * prep
        tilt = sign * (3 * prep - 8 * accent_pose + 2 * recoil)
        x = sign * (2 * prep - 3 * pose_in)
        shut = blink(6)
        brows = pose_in
        grin += 0.48 * pose_in
        drag = sign * (pulse(17, 39, 55) - 0.7 * recoil)
    elif action == "jump":
        # Fast enough to land before Luna's plan-complete celebration.
        air = clamp((time - 23) / 46)
        lift = (23 if rex else 22 if axel else 29 if sage else 19) * 4 * air * (1 - air)
        if luna:
            lift *= sin(air * pi)
        hips = 3 * prep + 3 * pulse(68, 76, 94)
        y = -lift + hips
        squash = (
            0.093 * prep
            - 0.058 * pulse(14, 23, 42)
            + 0.094 * pulse(66, 76, 89)
            - 0.018 * pulse(77, 90, 100)
        )
        tilt = sign * (4 * prep - 5 * pose_in + 2 * recoil)
        shut = blink(1) + blink(28)
        down = -2 * prep
        grin += 0.48 * pose_in
        raise_hand = hold(18, 42, 57, 84)
        drag = pulse(18, 31, 63) - pulse(59, 78, 92)
    elif action == "squat":
        hips = env((0, 0), (16, 0), (28, 2), (42, 9.6), (53, 9.1), (63, 1.1), (70, 0), (100, 0))
        y = env(
            (0, 0),
            (12, -1.7),
            (20, 0.25),
            (34, 10.6),
            (42, 13.8),
            (54, 13.3),
            (68, -2.6),
            (76, 1.6),
            (87, -0.5),
            (100, 0),
        )
        if not axel:
            y *= 0.27 if not luna else 1.7
        squash = env(
            (0, 0),
            (14, -0.039),
            (38, 0.058),
            (45, 0.102),
            (53, 0.083),
            (64, -0.074),
            (76, 0.039),
            (86, -0.014),
            (100, 0),
        )
        if not axel:
            squash *= 1.5
        tilt = -3 * prep + 2 * pulse(55, 68, 79) - 1.4 * recoil
        down = 2.5 * hold(0, 6, 21, 43) - 1.65 * hold(40, 48, 56, 68)
        nod = 2 * hold(0, 26, 37, 56) - 1.1 * pulse(55, 67, 78)
        focus = hold(17, 39, 51, 65)
        grin += -0.55 * focus + 0.37 * pulse(53, 68, 99)
        shut = blink(20) + blink(86, 5)
        drag = 0.4 * prep - 0.3 * pose_in + 0.65 * pulse(57, 65, 71) - 0.6 * recoil
    elif action == "jacks":
        # Two distinct takeoffs. Arms travel up on the outward jump.
        spread = hold(9, 21, 31, 43) + hold(51, 63, 73, 85)
        hops = sum(pulse(s, s + 7, s + 14) for s in (8, 30, 50, 72))
        lift = (11 if axel else 16) * hops
        load = sum(pulse(s, s + 4, s + 9) for s in (0, 21, 42, 63, 85))
        hips = load * 2.7
        y = -lift + hips
        squash = 0.079 * load - 0.044 * hops
        drag = 0.7 * sin(phase * pi * 9) * hold(0, 10, 82, 100)
        grin += spread * 0.31
        shut = blink(36) + blink(84)
        raise_hand = spread
    elif action in ("clap", "love", "peekaboo", "giggle", "laugh"):
        if action == "clap":
            gather = sum(hold(i, i + 10, i + 12, i + 23) for i in (5, 30, 55))
            bounce = sum(pulse(i, i + 11, i + 25) for i in (6, 31, 56))
            squash = 0.042 * bounce - 0.02 * pose_in
            y = -4 * pose_in + 3 * bounce
            tilt = sign * (6 * pose_in - 3 * bounce)
            grin += 0.4 * pose_in
            shut = blink(29, 15)
            drag = bounce - 0.5 * pose_in
        elif action == "love":
            gather = hold(3, 28, 70, 96)
            badge = env(
                (0, 0), (23, 0), (34, 1.18), (44, 0.95), (54, 1.09), (62, 1), (73, 0.95), (93, 0)
            )
            heart_y = -23 * hold(68, 94, 96, 100)
            shut = blink(24, 46)
            joy = pose_in
            tilt = sign * 7 * pose_in
            lift = 5 * pose_in
            y = -lift
            squash = 0.032 * prep - 0.026 * pose_in + 0.015 * recoil
            grin += 0.3 * pose_in
            drag = flutter * pose_in
        elif action == "peekaboo":
            cover = hold(6, 26, 52, 66)
            nod = 4 * cover
            tilt = 9 * cover - 8 * pulse(50, 68, 92)
            raise_hand = hold(52, 64, 75, 95)
            shut = hold(16, 26, 49, 60)
            squash = 0.068 * cover - 0.045 * raise_hand
            y = 3 * cover - 7 * raise_hand
            grin += 0.54 * raise_hand - 0.32 * cover
            brows = raise_hand
            drag = cover - raise_hand
        else:
            chuckle = sin(phase * pi * (8 if action == "laugh" else 6)) * 0.5 + 0.5
            bounce = chuckle * pose_in
            tilt = sign * (7 * pose_in - 2 * bounce)
            squash = 0.066 * bounce - 0.036 * pose_in
            y = -5 * pose_in + 4 * bounce
            nod = 2 * bounce
            joy = pose_in
            shut = hold(12, 23, 68, 80)
            grin += (0.52 if action == "laugh" else 0.21) * pose_in + 0.27 * bounce
            drag = pose_in - 1.7 * bounce
    elif action in ("flex", "thumbsUp", "highFive", "point", "punch", "cheer"):
        raise_hand = accent_pose
        if action == "flex":
            squeeze = pulse(25, 37, 57) + pulse(54, 66, 83)
            raise_hand = 0.89 * pose_in + 0.11 * squeeze
            focus = 0.86 * pose_in
            squash = 0.04 * prep - 0.033 * pose_in + 0.027 * squeeze
            shut = blink(13) + blink(57, 4)
            tilt = sign * (4 * prep - 5 * pose_in + 3 * squeeze)
            y = -4 * pose_in + 2 * squeeze
            grin += 0.28 * recoil
            drag = squeeze - 0.5 * pose_in
        elif action == "cheer":
            raise_hand = hold(8, 24, 75, 95)
            lift = (13 if axel else 19) * pose_in * (0.63 + 0.37 * cos(phase * pi * 6))
            y = -lift
            tilt = 9 * pose_in * flutter
            joy = pose_in
            shut = hold(17, 24, 65, 76)
            grin += 0.55 * pose_in
            drag = flutter * pose_in
        else:
            sweep = 1
            if action == "thumbsUp":
                thumb = pose_in
            if action == "point":
                point = pose_in
            if action == "highFive":
                raise_hand = hold(7, 38, 52, 90)
            if action == "punch":
                raise_hand = hold(19, 35, 40, 65)
            lean = raise_hand - 1.1 * prep
            tilt = (8 if action == "punch" else -6) * lean
            x = (7 if action == "punch" else 2) * lean
            turn = 3 * raise_hand
            look = 2.8 * hold(0, 12, 53, 70)
            brows = raise_hand
            focus = raise_hand if action == "punch" else 0
            grin += 0.27 * raise_hand
            drag = prep - raise_hand + 0.6 * recoil
            shut = blink(8)
    elif action in ("walk", "run", "dance", "fidget"):
        active = hold(0, 17, 81, 100)
        step = phase * 2 * pi * (3 if action == "run" else 2)
        stride = active * sin(step)
        bounce = active * sin(step) ** 2
        if action in ("walk", "run"):
            lift = (9 if action == "run" else 3) * bounce
            tilt = (7 if action == "run" else 1) * active + 3 * stride
            x = 3 * stride
            turn = 2.5 * active
            look = 2 * active
            focus = 0.69 * active if action == "run" else 0
            y = -lift
            squash = 0.034 * active - 0.059 * bounce
        else:
            dance = action == "dance"
            tilt = (12 if dance else 4) * stride
            x = (8 if dance else 3) * stride
            y = -6 * bounce if dance else 2 * bounce
            look = 2.4 * stride
            nod = 2 * bounce
            grin += (0.33 if dance else -0.22) * active
            squash = 0.05 * bounce - 0.02 * active
            if dance:
                shut = hold(12, 20, 58, 70)
        drag = active * cos(step)
    elif action in ("spin", "backflip", "fall"):
        if action == "spin":
            spin = env((0, 0), (14, 0), (48, 0.5), (78, 1))
            tilt = 7 * prep - 5 * recoil
            lift = 9 * pulse(12, 44, 77)
            y = -lift
            shut = hold(21, 28, 62, 71)
        elif action == "backflip":
            air = clamp((time - 20) / 57)
            lift = 4 * air * (1 - air) * (16 if axel else 34)
            rotation = -360 * env((0, 0), (20, 0), (49, 0.51), (77, 1))
            y = -lift
            hips = 4 * (prep + recoil)
            shut = hold(14, 24, 68, 77)
        else:
            rotation = env((0, 0), (12, -9), (31, 81), (38, 69), (44, 79), (64, 77), (85, -5), (100, 0))
            shut = hold(18, 27, 53, 62)
            lift = 7 * prep
            y = -lift
            grin -= 0.53 * pose_in
            brows = pose_in
        squash = 0.079 * prep + 0.05 * recoil
        drag = prep - 0.7 * recoil
    else:
        # Expressions use separate eye, brow and jaw tracks. The hands arrive later.
        if action in ("bow", "sad", "embarrassed", "pout"):
            nod = (6 if action == "bow" else 3.4) * pose_in
            tilt = (11 if action == "embarrassed" else 4) * pose_in
            y = (8 if action == "bow" else 4) * pose_in
            squash = 0.062 * pose_in
            down = 2.7 * pose_in
            look = -2 * pose_in if action == "embarrassed" else 0
            shut = hold(12, 24, 63, 78) if action in ("bow", "embarrassed") else blink(24, 5)
            frown = pose_in if action in ("sad", "pout") else 0
            focus = frown
            brows = (2 if action == "sad" else -1) * pose_in
            grin -= 0.38 * pose_in
            drag = prep - recoil
        elif action in ("think", "confused", "lookAround", "shake", "shrug"):
            scan = env((0, 0), (18, -1), (38, -1), (57, 1), (76, 1), (95, 0))
            if action == "shake":
                scan = sin(phase * 4 * pi) * hold(0, 14, 76, 100)
            if action == "think":
                scan = pose_in
            if action == "shrug":
                scan = 0.5 * pose_in
            turn = scan * 5
            look = scan * 3
            tilt = scan * (11 if action == "confused" else 5)
            down = -2.8 * pose_in if action == "think" else 0
            shut = hold(11, 23, 65, 80) if action == "shake" else blink(16)
            brows = pose_in
            focus = 0.72 * pose_in if action == "think" else 0
            grin -= 0.39 * pose_in
            drag = -scan
            if action == "shrug":
                raise_hand = pose_in
        elif action in ("surprised", "sneeze", "idea"):
            surprise = pulse(14, 31, 80)
            if action == "sneeze":
                surprise = pulse(35, 45, 65)
                nod = -3 * hold(0, 31, 35, 46) + 7 * surprise
                squash = 0.14 * surprise - 0.058 * prep
                y = 8 * surprise - 4 * prep
                shut = hold(27, 36, 52, 60)
                tilt = 6 * prep - 8 * surprise
            else:
                y = 3 * prep - 9 * surprise
                squash = 0.07 * prep - 0.057 * surprise
                shut = blink(6)
                tilt = 3 * prep - 7 * pose_in
                raise_hand = pose_in
                if action == "idea":
                    point = pose_in
                    sweep = 1
            brows = 1.6 * surprise
            grin += 0.4 * surprise
            drag = prep - surprise + 0.44 * recoil
        elif action in ("sleep", "wake", "yawn", "tired"):
            breath = (1 - cos(phase * pi * 6)) * 0.5
            nap = hold(2, 14, 87, 98) if action == "sleep" else pose_in
            if action == "wake":
                nap = hold(0, 8, 29, 43)
            stretch = hold(32, 49, 60, 87) if action == "wake" else 0
            shut = nap
            down = 2 * nap
            nod = 3 * nap
            tilt = (11 if action == "sleep" else 7) * nap - 8 * stretch
            squash = (0.055 - 0.045 * breath) * nap
            y = (8 - 6 * breath) * nap - 7 * stretch
            grin += (0.62 if action == "yawn" else -0.42) * nap + 0.4 * stretch
            focus = 0.8 * nap if action in ("sleep", "tired") else 0
            drag = breath * nap - stretch
    if axel:
        if action == "victory":
            hips = 2.7 * (pulse(0, 13, 18) + pulse(47, 53, 63))
            lift *= 0.68
            y = hips - lift
            squash *= 0.68
        elif action == "wave":
            y *= 0.55
            squash *= 0.62
        elif action == "idle":
            y = 1.05 * (1 - cos(phase * pi * 4))
            squash *= 0.5
        elif action == "stretch":
            y *= 0.36
    if rex or sage:
        # Keep the weight over the base as the character leans forward.
        if action in ("bow", "sneeze", "tired", "yawn", "wake", "sleep", "sad", "embarrassed", "pout"):
            y *= 0.21
    key(pivot, p15=radians(rotation))
    # Only narrow the silhouette for a profile turn. Both mass and legs
    # share the same pivot so that a somersault never separates the ankles.
    turn_depth = abs(sin(spin * 2 * pi))
    key(face, p18=1 - hold(30, 40, 57, 70) if action == "spin" else 1)
    tumble = hold(12, 23, 73, 86) if action == "backflip" else 0
    topple = hold(12, 30, 69, 85) if action == "fall" else 0
    radius = 1 - 0.18 * tumble - 0.13 * topple
    key(
        pivot,
        p13=100 + topple * (24 if not axel else 8),
        p14=95 + topple * (12 if axel else -6 if rex else 7),
        p16=radius * (1 - 0.65 * turn_depth),
        p17=radius,
    )
    key(
        heart,
        p13=100 + x,
        p14=(90 if axel else 134 if rex else 133 if sage else 109) + y + 32 + heart_y,
        p16=badge + 0.001,
        p17=badge + 0.001,
        p18=clamp(badge * 8),
    )

    # Keep the base on the ground during compression.
    rest = 90 if axel else 134 if rex else 133 if sage else 109
    cx, cy = 100 + x, rest + y + (7 if luna else 46) * squash / (1 + squash)
    if axel:
        cy = rest + y
        key(pelvis, p13=100 + x * 0.36, p14=90 + hips - lift)
        key(crown, p15=radians(10 * drag), p14=-36 + min(2.5, 16 * squash))
    if rex:
        tilt *= 0.78
    if action in ("clap", "love"):
        nod -= 4 * pose_in
    key(mass, p13=cx, p14=cy)
    key(shell, p15=radians(tilt), p16=1 + squash, p17=1 / (1 + squash))
    if rex:
        key(tie1, p15=radians(23 * drag))
        key(tie2, p15=radians(16 * drag + tilt * 0.5))
    if sage:
        dx = drag * 10.4
        key(dv[0], p24=dx, p25=-84 + abs(drag) * 2)
        key(hv[0], p24=-25 + dx * 0.23)
        key(hv[1], p24=-12 + dx * 0.57)
    key(sip, p18=clamp((sip_in - 0.65) * 4) if action == "drink" else 0)
    if luna:
        key(tail, p15=radians(drag * 19 + tilt * 0.26))
        key(hat, p15=radians(drag * 3))
    faceScale = 0.94 if sage else 0.98 if rex else 1
    fy = 4 + nod if sage else nod - 1 if axel else nod
    key(face, p13=turn, p14=fy, p16=faceScale / (1 + squash * 0.5), p17=faceScale * (1 + squash * 0.5))
    closing = clamp((focus - 0.42) * 3)
    if action == "drink":
        closing = clamp((sip_in - 0.65) * 4)
    key(smirk, p18=closing if action != "drink" else 0, p15=pi * frown + (-0.09 if rex else 0))
    key(
        mouth,
        p16=0.89 + grin * 0.18,
        p17=grin,
        p14=18.6 + grin * 0.87,
        p15=-turn * 0.025 - (0.11 if rex else 0),
        p18=1 - closing,
    )
    for a in (-1, 1):
        socket, brow, eye, pupil, lid, cheek, top = features[a]
        key(
            brow,
            p14=-18 - 1.55 * brows + 1.4 * focus + 1.7 * shut + a * 0.5 * turn,
            p15=a * radians((-9 if rex else 3) - (16 if not luna else -8) * focus + 4 * brows),
        )
        key(top, p17=1 - 0.99 * shut - 0.09 * focus * (1 - shut))
        key(eye, p18=1 - clamp((shut - 0.50) / 0.29))
        key(lid, p17=0.76 + 0.35 * joy, p18=clamp((shut - 0.50) / 0.32))
        key(pupil, p13=-a * 2 + look, p14=down)
        key(cheek, p14=11.3 - shut * 1.5 - joy, p16=1 + 0.21 * joy + 0.25 * swallow)
        if luna:
            key(features["left" if a == -1 else "right"], p14=6 * shut, p18=1 - shut * 0.55)
        upper, lower, opening, wrist = 36, 94, 0, 0
        if action == "idle":
            upper += sin(phase * pi * 4) * 2.7
            lower -= sin(phase * pi * 4) * 3.4
        if action == "wave":
            if a == sign:
                upper = c(
                    (0, 36),
                    (16, 42),
                    (28, 10),
                    (40, -14),
                    (55, -9),
                    (69, -12),
                    (89, -7),
                    (98, -8),
                    (119, 39),
                    (140, 36),
                )
                if luna:
                    lower = c(
                        (0, 94),
                        (14, 102),
                        (25, 50),
                        (44, -85),
                        (68, -36),
                        (91, -81),
                        (104, -48),
                        (125, 99),
                        (142, 94),
                    )
                else:
                    lower = c(
                        (0, 94),
                        (14, 102),
                        (22, 55),
                        (39, -84),
                        (54, -35),
                        (67, -87),
                        (80, -39),
                        (93, -83),
                        (102, -40),
                        (122, 99),
                        (142, 94),
                    )
                wrist = c(
                    (0, 0),
                    (26, 24),
                    (45, -15),
                    (59, 13),
                    (72, -13),
                    (85, 14),
                    (96, -13),
                    (106, -20),
                    (126, 6),
                    (141, 0),
                )
                opening = c((0, 0), (26, 0), (35, 1), (102, 1), (116, 0))
            else:
                upper = c(
                    (0, 36), (18, 41), (34, 16), (55, 27), (78, 21), (96, 23), (119, 39), (144, 36)
                )
                lower = c((0, 94), (18, 100), (40, 80), (61, 91), (99, 86), (116, 94))
        if action == "victory":
            delay = (a + 1) * 1.4
            upper = c(
                (0, 36),
                (17, 44),
                (31, -29),
                (43, -51 + a * 6),
                (end - 6, -38 + a * 5),
                (end + 7, 4),
                (end + 18, 40),
                (129, 36),
                delay=delay,
            )
            lower = c(
                (0, 94),
                (18, 98),
                (25, 17),
                (39, -69 + a * 9),
                (end - 7, -60 + a * 9),
                (end + 7, 18),
                (end + 20, 98),
                (128, 94),
                delay=delay,
            )
            wrist = c((0, 0), (19, 0), (31, 16), (46, -9), (end + 4, -14), (end + 21, 5), (130, 0))
            opening = c((0, 0), (24, 0), (35, 1), (end - 1, 1), (end + 16, 0))
        if action == "stretch":
            upper = 36 - 85 * stretch + tilt * a
            lower = 94 - 165 * stretch + tilt * a
            opening = stretch
            wrist = stretch * 14
        if action == "lift":
            upper = 36 - 32 * flex - 19 * prop
            lower = 94 - 159 * flex - 16 * prop
        if action == "drink" and a == -1:
            upper = 36 - 24 * sip_in
            lower = 94 - 15 * sip_in
        if action in ("hello", "jump", "cheer", "jacks", "peekaboo", "surprised", "wake"):
            reach = stretch if action == "wake" else raise_hand
            if action == "cheer":
                reach *= 0.88 + 0.12 * a * flutter
            upper -= (50 if action in ("hello", "surprised") else 95) * reach
            lower -= 165 * reach
            opening = reach
            wrist = 14 * reach * a
        elif action == "squat":
            reach = hold(15, 42, 55, 76, lag=1 + a)
            upper -= 32 * reach
            lower -= 120 * reach
            wrist = 16 * (prep - recoil)
        elif action == "flex":
            upper -= 47 * raise_hand
            lower -= 192 * raise_hand
            wrist = 15 * raise_hand
        elif action in ("thumbsUp", "point", "highFive", "punch", "idea"):
            if a == sweep:
                u, v = {
                    "point": (0, 1),
                    "thumbsUp": (14, -53),
                    "highFive": (-39, -89),
                    "punch": (-4, 5),
                    "idea": (-3, -80),
                }[action]
                upper += (u - 36) * raise_hand
                lower += (v - 94) * raise_hand
                opening = raise_hand if action == "highFive" else 0
                wrist = 12 * raise_hand
            else:
                upper += 10 * raise_hand
                lower -= 18 * raise_hand
        elif action in ("clap", "love", "giggle", "laugh", "embarrassed", "think", "tired", "yawn"):
            upper += 16 * pose_in
            lower -= 44 * pose_in
        elif action == "shrug":
            upper -= 27 * pose_in
            lower -= 141 * pose_in
            wrist = 35 * pose_in
            opening = pose_in
        elif action in ("walk", "run", "dance", "fidget"):
            upper -= (55 if action == "dance" else 28) * stride * a
            lower -= (64 if action == "run" else 28) * active + 42 * stride * a
            if action == "dance":
                opening = active
        elif action in ("fall", "backflip", "spin"):
            upper += 26 * pose_in
            lower += 10 * pose_in
        elif action in ("bow", "sad", "sleep", "pout"):
            upper += 18 * pose_in
            lower += 3 * pose_in
        if axel:
            relaxed = clamp((lower + 5) / 100)
            upper -= 7 * relaxed
            lower -= 4 * relaxed

        A, B = radians(upper), radians(lower)
        # Round the elbow. Both control tangents follow the limb angles.
        sx, sy = cx + a * (41 if rex else 33 if sage else 44), cy + 7 + a * tilt * 0.32
        ulen = 19 if rex else 20 if sage else 16
        vlen = 21 if not luna else 19
        if axel:
            sx, sy = cx + a * 29, cy + 4 + tilt * a * 0.26
            ulen, vlen = 25, 28
        if rex:
            ulen += 2
            if action == "wave" and a == sign:
                B += radians(16 * opening)
            if action == "victory":
                A += radians(17 * opening)
                B += radians(15 * opening)
        ex, ey = sx + a * ulen * cos(A), sy + ulen * sin(A)
        hx, hy = ex + a * vlen * cos(B), ey + vlen * sin(B)
        if rex or sage:
            hy = min(hy, 169)
        # Clear the lower face and keep both weights inside the frame.
        if action == "lift":
            hx += prop * (cx + a * (68 + 5 * flex) - hx)
            hy += prop * (cy + 24 - 34 * flex - hy)
            ex += prop * (cx + a * 63 - ex)
            ey += prop * (cy + 18 - 3 * flex - ey)
            A += prop * (radians(35 + 12 * flex) - A)
            B += prop * (radians(86 - 154 * flex) - B)
        key(
            weights[a],
            p13=hx,
            p14=hy,
            p15=a * (0.17 - 0.48 * flex),
            p16=prop + 0.001,
            p17=prop + 0.001,
            p18=clamp(prop * 6) if action == "lift" else 0,
        )
        if a == 1:
            # Constrain the bottle spout to the transformed mouth while tipping.
            rot = radians(13)
            tipx, tipy = hx + 5, hy - 21
            if action == "drink":
                rot = radians(-12 - 99 * sip_in - 5 * swallow)
                offsetY = (fy + 18 * faceScale * (1 + squash * 0.5)) / (1 + squash)
                mouthX = cx - sin(radians(tilt)) * offsetY
                mouthY = cy + cos(radians(tilt)) * offsetY
                sweep = sin(pi * sip_in)
                tipx = (cx + 61) * (1 - sip_in) + mouthX * sip_in + 5 * sweep
                tipy = (cy + 1) * (1 - sip_in) + mouthY * sip_in - 15 * sweep
                gripX = tipx - 22 * sin(rot)
                gripY = tipy + 22 * cos(rot)
                hx += prop * (gripX - hx)
                hy += prop * (gripY - hy)
                ex += prop * (cx + 61 - 16 * sip_in - ex)
                ey += prop * (cy + 18 + 14 * sip_in - ey)
                A = radians(36 + 31 * sip_in)
                B = radians(94 + 100 * sip_in - 60 * prop)
            key(near_arm, p18=clamp((sip_in - 0.39) * 4) if action == "drink" else 0)
            key(near_v[0], p24=ex, p25=ey, p86=2.15, p87=11)
            key(near_v[1], p24=hx, p25=hy, p84=1.14, p85=13)
            key(
                bottle,
                p13=tipx,
                p14=tipy,
                p15=rot,
                p16=prop + 0.001,
                p17=prop + 0.001,
                p18=clamp(prop * 5) if action == "drink" else 0,
            )
        # Reach across the body in screen space, keeping both palms on the
        # same clap contact or on opposite sides of the floating heart.
        cross = gather if action != "love" else gather * 0.76
        target_y = cy + 32
        if action == "clap":
            cross += 0.34 * (1 - gather) * hold(0, 14, 71, 94)
            target_y += 2 * a
        elif action == "peekaboo":
            cross = cover
            target_y = cy - 2 + nod
        elif action in ("giggle", "think", "yawn", "embarrassed", "tired") and a == 1:
            cross = 0.84 * pose_in
            target_y = cy + (5 if action == "tired" else 22)
        if cross:
            hx += cross * (cx + a * (14 if action == "peekaboo" else 9) - hx)
            hy += cross * (target_y - hy)
            ex += cross * (cx + a * 45 - ex)
            ey += cross * (cy + 26 - ey)
        if action in ("point", "punch", "thumbsUp", "idea") and a == 1:
            hx = min(hx, 175 if action == "point" else 186)
        margin = 20 if action == "dance" else 14
        hx = min(200 - margin, max(margin, hx))
        hy = min(172, hy)
        pad, up, index, sleeve, points = front[a]
        visibility = clamp(cross * 4)
        key(
            pad,
            p13=hx,
            p14=hy,
            p18=max(visibility, thumb if a == 1 else 0, point if a == 1 else 0),
            p15=-pi / 2 * point if action == "idea" else 0,
        )
        key(up, p18=thumb)
        key(index, p18=point)
        key(sleeve, p18=visibility)
        key(points[0], p24=ex, p25=ey)
        key(points[1], p24=hx, p25=hy)
        if axel:
            dx = dy = angle = 0
            if action in ("jump", "victory", "backflip"):
                q = sin(pi * air) ** 2
                dx = (12 if a < 0 else 3) * q
                dy = (7 if a < 0 else 1.5) * q
                angle = a * (17 if a < 0 else 12) * q
            if action == "jacks":
                dx = 17 * spread
                angle = a * 9 * spread
            if action in ("walk", "run", "dance", "fidget"):
                dx = 4 * stride
                dy = max(0, stride * a) * (16 if action == "run" else 9)
                angle = dy * 0.79 * a
            # A 54-unit two-link leg can only extend so far. Lower the hip
            # line for wide landings and keep the shoes on the floor.
            if action == "jacks":
                key(pelvis, p14=90 + hips - lift + 54 - sqrt(54**2 - dx**2))
            key(feet[a], p13=100 + a * (18 + dx), p14=168 - dy - lift, p15=radians(angle))

        hand, fingers, vs = arms[a]
        key(hand, p13=hx, p14=hy, p15=a * (B - pi / 2 + radians(wrist)))
        key(fingers, p17=0.05 + 0.95 * opening, p18=clamp(opening * 3))
        root = 0 if a == 1 else pi
        mid = (A + B) * 0.5
        key(vs[0], p24=sx, p25=sy, p86=root + a * A, p87=8)
        key(
            vs[1],
            p24=ex + a * 2.4 * (cos(B) - cos(A)),
            p25=ey + 2.4 * (sin(B) - sin(A)),
            p84=root + a * mid + pi,
            p85=7,
            p86=root + a * mid,
            p87=7,
        )
        key(vs[2], p24=hx, p25=hy, p84=root + a * B + pi, p85=7)
    for i, (u, v, scale, start) in enumerate(
        [(-75, -34, 0.94, 31), (78, -24, 0.84, 35), (66, 14, 0.56, 39)]
    ):
        age = (
            clamp((t - start) / 28)
            if action in ("victory", "idea", "cheer", "highFive") and t < start + 30
            else 0
        )
        size = (
            scale * c((start, 0), (start + 8, 1), (start + 17, 0.78), (start + 28, 0))
            if action in ("victory", "idea", "cheer", "highFive")
            else 0
        )
        key(
            glints[i],
            p13=100 + u * (0.85 + 0.23 * age),
            p14=max(32, rest - 38 + v - 17 * age),
            p15=age * 0.62 - 0.31,
            p16=size + 0.001,
            p17=size + 0.001,
            p18=clamp(size * 10),
        )
    key(
        shadow,
        p16=1 + 0.005 * y - 0.005 * lift,
        p18=(0.65 if luna else 1) - lift * 0.016,
        p17=1 + 0.004 * y,
    )
    return output


# Omit a key only when the linear segment reproduces every intermediate
# sample within the channel tolerance. Preserve contacts and the loop seam.
def simplify(values, tolerance):
    def split(lo, hi):
        if hi - lo < 2:
            return
        slope = (values[hi] - values[lo]) / (hi - lo)
        error = tolerance
        at = None
        for i in range(lo + 1, hi):
            diff = abs(values[i] - values[lo] - (i - lo) * slope)
            if diff > error:
                at, error = i, diff
        if at is not None:
            yield from split(lo, at)
            yield at
            yield from split(at, hi)

    yield 0
    if min(values) != max(values):
        yield from split(0, len(values) - 1)
        yield len(values) - 1


def clip(label, frames, sample, loop=False, defaults=None):
    emit(31, {55: label, 56: FPS, 57: frames, 59: int(loop)})
    poses = [sample(i) for i in range(frames + 1)]
    tracks = defaultdict(list)
    for obj, k in poses[0]:
        values = [p[obj, k] for p in poses]
        if defaults is not None and all(abs(v - defaults[obj, k]) < 0.00001 for v in values):
            continue
        if loop:
            assert abs(values[0] - values[-1]) < 0.001, (label, obj, k, values[0], values[-1])
        tracks[obj].append((k, values))
    for obj, channels in tracks.items():
        emit(25, {51: obj})
        for k, values in channels:
            emit(26, {53: k})
            tolerance = (
                0.065 if k in (13, 14, 24, 25, 85, 87) else 0.003 if k in (15, 84, 86) else 0.0025
            )
            for i in simplify(values, tolerance):
                emit(30, {67: i, 68: 1, 70: values[i]})


def acting(mood, talking, i, length):
    t = i / length
    p = pose("idle", t * durations["idle"])
    # Mood-specific head angle, mouth opening, brow lift and gaze.
    lean, jaw, raise_by, glance = {
        "neutral": (0, 1, 0, 0),
        "happy": (-4, 1.24, 1, 0),
        "excited": (5, 1.5, 2, -2),
        "proud": (-6, 0.92, 1, -2),
        "surprised": (3, 1.45, 3, 0),
        "thinking": (9, 0.5, 0, -3),
        "concerned": (-6, 0.49, 1, 1),
        "determined": (0, 0.66, -2, 0),
        "sleepy": (7, 0.6, -1, 2),
    }[mood]
    p[shell, 15] += radians(lean)
    p[mouth, 17] *= jaw
    if mood == "surprised":
        p[mouth, 16] *= 0.57
    if mood == "concerned":
        p[mouth, 18] = 0
        p[smirk, 18] = 1
        p[smirk, 15] = pi
    for a in [-1, 1]:
        _, brow, eye, pupil, lid, _, top = features[a]
        p[brow, 14] -= raise_by
        p[pupil, 14] += glance
        if mood == "determined":
            p[brow, 15] -= a * 0.27
        if mood == "concerned":
            p[brow, 15] += a * 0.32
        if mood == "sleepy":
            p[top, 17] *= 0.52
    if talking:
        # Unequal syllables leave space for a pause before the loop repeats.
        beats = curve(
            i,
            (0, 0.55),
            (11, 1.1),
            (20, 0.34),
            (33, 1.32),
            (48, 0.48),
            (59, 1),
            (73, 0.2),
            (95, 0.2),
            (108, 1.24),
            (121, 0.46),
            (132, 0.92),
            (141, 0.4),
            (153, 1.13),
            (171, 0.3),
            (180, 0.55),
        )
        p[mouth, 17] = beats * jaw
        p[mouth, 18] = 1
        p[smirk, 18] = 0
        p[face, 14] += 1.7 * (beats - 0.55)
    return p


def build():
    data = path_out.read_bytes()
    board_tag = u(1) + u(4) + enc(4, name)
    graph_tag = u(53) + u(55) + enc(55, "coach")
    prefix = data[: data.index(board_tag)]
    graph = data[data.rindex(graph_tag) :]
    # The existing machine indexes clips by position and exposes one trigger
    # for each action plus beat. Refuse to write against a different contract.
    expected = b"".join(u(502) + u(557) + enc(557, label) + b"\0" for label in [*actions, "beat"])

    # A 300 ms exit blend used to swallow a trigger sent during the
    # return to idle. Every action now ends on the neutral pose, so the
    # neutral handoff is seamless and accepts a new move on the next tick.
    neutral = u(65) + u(151) + u(3) + u(152) + u(12) + u(158)

    def exits(ms):
        return neutral + u(ms) + u(160) + u(100) + b"\0"

    # Restrict the timing edit to the body layer. Beat also has a zero-duration exit.
    start = graph.index(u(57) + u(138) + enc(138, "body"))
    stop = graph.index(u(57) + u(138) + enc(138, "blink"), start)
    body = graph[start:stop]
    original = graph[:start] + body.replace(exits(0), exits(300)) + graph[stop:]
    if (
        expected not in prefix
        or sha256(original).hexdigest()
        != "a2cfd04282508ab4b34f1bac45c37e90739732641945ab4bf52c39eab7d5e27a"
    ):
        raise ValueError("Unexpected coach bindings or state graph")
    graph = original.replace(exits(300), exits(0))
    stream.clear()
    for obj, props in objects:
        emit(obj, props)
    base = pose("idle", 0)
    for talking in [False, True]:
        for mood in moods:
            length = 180 if talking else durations["idle"]
            label = ("talk_" if talking else "idle_") + mood
            clip(label, length, lambda i: acting(mood, talking, i, length), True, base)
    # Seconds available after the 700 ms cue are 0.9, 1.7, 2.5 and 3.3.
    slots = {
        ("rex", "lift"): 52,
        ("axel", "squat"): 96,
        ("sage", "drink"): 142,
        ("luna", "stretch"): 178,
    }
    for action, duration in actions.items():
        frames = slots.get((name, action), duration)
        if action == "wave":
            frames = (112, 105, 115, 123)[coaches.index(name)]
        if action == "victory":
            frames = 98
        clip(action, frames, lambda i: pose(action, duration * i / frames), False, base)

    # Separate channels let the native runtime blend gaze, lip sync and
    # emphasis over any gesture, without overriding the authored expressions.
    def blink_layer(i):
        h = curve(i, (0, 1), (291, 1), (296, 0.025), (299, 0.025), (306, 1), (444, 1))
        return {(auto_lids[a], 17): h for a in (-1, 1)}

    clip("blink", 444, blink_layer, True)
    for direction, k, delta in [("X", 13, 3.6), ("Y", 14, 3.2)]:
        for pos in [-1, 0, 1]:
            clip(f"look{direction}_{pos}", 1, lambda i: {(gaze[a], k): delta * pos for a in (-1, 1)})
    for sound, width, height in [
        ("off", 1, 1),
        ("rest", 0.76, 0.16),
        ("etc", 0.83, 0.55),
        ("AI", 1, 1.12),
        ("E", 1.14, 0.45),
        ("O", 0.65, 1.14),
        ("U", 0.48, 0.73),
        ("MBP", 0.88, 0.12),
        ("FV", 0.99, 0.33),
        ("L", 0.74, 0.78),
    ]:
        clip(
            "v_" + sound,
            1 if sound == "off" else 12,
            lambda i: {
                (expression, 18): int(sound == "off"),
                (speech, 18): int(sound != "off"),
                (speech, 16): width,
                (speech, 17): height,
            },
        )
    clip("beat", 25, lambda i: {(accent, 17): curve(i, (0, 1), (5, 0.968), (11, 1.035), (25, 1))})
    clip("none", 1, lambda i: {})
    clip("reset", 1, lambda i: base, True)
    path_out.write_bytes(prefix + b"".join(stream) + graph)
    print(name, path_out.stat().st_size, "bytes")


if __name__ == "__main__":
    build()
