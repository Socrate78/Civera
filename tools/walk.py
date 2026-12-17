# Génère : planche de marche (4 directions × 9 images : pose + 8 pas) et masques de recoloration.
import cv2, numpy as np, sys, json
src = cv2.imread(sys.argv[1], cv2.IMREAD_UNCHANGED); out = sys.argv[2]
FW, FH = 256, 384
N = 8
VIEWS = ['south', 'east', 'north', 'west']
# repères mesurés sur la planche (hanche, séparation des jambes)
HIP = {'south': 238, 'east': 252, 'north': 252, 'west': 250}
SPLIT = {'south': 130, 'east': 131, 'north': 126, 'west': 126}

def masks_for(f, i):
    a = f[:, :, 3] > 40
    ys, xs = np.where(a); top, bot = ys.min(), ys.max(); H = bot - top
    hsv = cv2.cvtColor(np.ascontiguousarray(f[:, :, :3]), cv2.COLOR_BGR2HSV)
    yy = (np.arange(FH)[:, None] - top) / H
    xx = np.arange(FW)[None, :]
    skin = a & (hsv[:, :, 0] < 26) & (hsv[:, :, 1] > 55) & (hsv[:, :, 2] > 85) & (yy < .9)
    dark = a & (hsv[:, :, 2] < 100) & (hsv[:, :, 1] < 120)
    sk = np.where(skin & (yy > .1) & (yy < .34))[1]
    face = (xx >= sk.min() - 2) & (xx <= sk.max() + 2) if len(sk) and i != 2 else np.zeros((1, FW), bool)
    hair = dark & ((yy < (.25 if i == 2 else .265)) | (face & (yy >= .2) & (yy < .34)))
    top_ = dark & ~hair & (yy >= .22) & (yy < .6)
    bottom = dark & (yy >= .6) & (yy < .875)
    m = np.zeros((FH, FW), np.uint8)
    m[skin] = 60; m[hair] = 120; m[top_] = 180; m[bottom] = 240
    m[~a] = 0
    return m

def warp(img, M, inter=cv2.INTER_NEAREST):
    return cv2.warpAffine(img, M, (FW, FH), flags=inter, borderMode=cv2.BORDER_CONSTANT, borderValue=0)

def over(dst, src):
    a = src[:, :, 3:4].astype(np.float32) / 255
    dst[:, :, :3] = (src[:, :, :3] * a + dst[:, :, :3] * (1 - a)).astype(np.uint8)
    dst[:, :, 3] = np.maximum(dst[:, :, 3], src[:, :, 3])

def over_mask(dm, sm, salpha):
    sel = salpha > 40; dm[sel] = sm[sel]

def frame(f, m, view, t):
    hip, cx = HIP[view], SPLIT[view]
    s = np.sin(2 * np.pi * t); c = np.cos(2 * np.pi * t)
    side = view in ('east', 'west')
    foot = 380
    L = foot - hip
    upper = f.copy(); upper[hip + 4:] = 0   # recouvrement de 4 px à la taille : pas de jointure visible
    um = m.copy(); um[hip + 4:] = 0
    legA = f.copy(); legA[:hip] = 0; legB = legA.copy()
    ov = 4  # recouvrement pour éviter une fente entre les jambes
    legA[:, cx + ov:] = 0; legB[:, :cx - ov] = 0
    mA = m.copy(); mA[:hip] = 0; mB = mA.copy(); mA[:, cx + ov:] = 0; mB[:, :cx - ov] = 0
    out = np.zeros_like(f); om = np.zeros_like(m)
    if side:
        fwd = 1 if view == 'east' else -1
        amp = 19
        bob = round(2.2 * abs(s)) - 1        # plus bas quand les jambes sont écartées
        legs = []
        for leg, lm, ph in ((legA, mA, s), (legB, mB, -s)):
            # cisaillement autour de la hanche : le pied avance / recule
            k = fwd * amp * ph / L
            # la jambe en phase de balancier (qui avance) se soulève un peu
            swing = max(0.0, fwd * (c if leg is legA else -c))
            sq = 1 - .07 * swing
            M = np.float32([[1, k, -k * hip], [0, sq, hip * (1 - sq) + bob]])
            legs.append((swing, warp(leg, M), warp(lm, M)))
        # la jambe d'appui (au sol) est dessinée devant
        legs.sort(key=lambda z: -z[0])
        for _, li, lmk in legs: over(out, li); over_mask(om, lmk, li[:, :, 3])
        Mu = np.float32([[1, 0, fwd * 1.0 * s], [0, 1, bob]])
    else:
        bob = round(2.4 * abs(s)) - 1
        for leg, lm, ph in ((legA, mA, s), (legB, mB, -s)):
            lift = max(0.0, ph)
            sq = 1 - .085 * lift
            sh = (1 if view == 'south' else -1) * 0  # pas de glissement latéral
            M = np.float32([[1, 0, sh], [0, sq, hip * (1 - sq) + bob * (1 - lift) - 1.5 * lift]])
            li, lmk = warp(leg, M), warp(lm, M)
            over(out, li); over_mask(om, lmk, li[:, :, 3])
        Mu = np.float32([[1, 0, 0], [0, 1, bob - 1]])
    ui, umk = warp(upper, Mu), warp(um, Mu)
    over(out, ui); over_mask(om, umk, ui[:, :, 3])
    # balancement des bras (face/dos) : petites translations verticales opposées aux jambes
    if not side:
        for x0, x1, ph in ((0, cx - 38, -s), (cx + 38, FW, s)):
            band = out[150:hip + 18, x0:x1].copy(); bm = om[150:hip + 18, x0:x1].copy()
            if band[:, :, 3].any():
                d = int(round(2.5 * ph))
                # on superpose la bande décalée sans effacer l'original : pas de fente
                y0 = 150 + d
                tgt = out[y0:y0 + band.shape[0], x0:x1]; src = band[:tgt.shape[0]]
                sel = src[:, :, 3] > 40
                tgt[sel] = src[sel]
                tm = om[y0:y0 + band.shape[0], x0:x1]; tm[sel] = bm[:tgt.shape[0]][sel]
    return out, om

COLS = 1 + N
sheet = np.zeros((FH * 4, FW * COLS, 4), np.uint8)
msheet = np.zeros((FH * 4, FW * COLS), np.uint8)
for i, v in enumerate(VIEWS):
    f = src[:, i * FW:(i + 1) * FW].copy()
    m = masks_for(f, i)
    sheet[i * FH:(i + 1) * FH, :FW] = f; msheet[i * FH:(i + 1) * FH, :FW] = m
    for k in range(N):
        fr, fm = frame(f, m, v, k / N)
        sheet[i * FH:(i + 1) * FH, (k + 1) * FW:(k + 2) * FW] = fr
        msheet[i * FH:(i + 1) * FH, (k + 1) * FW:(k + 2) * FW] = fm
cv2.imwrite(out + '/sofian-walk.png', sheet)
cv2.imwrite(out + '/sofian-mask.png', msheet)
anims = {}
for i, v in enumerate(VIEWS):
    base = i * COLS
    anims['walk_' + v] = {'frames': [base + 1 + k for k in range(N)], 'fps': 11}
print(json.dumps({'directions': {v: i * COLS for i, v in enumerate(VIEWS)}, 'animations': anims}))
