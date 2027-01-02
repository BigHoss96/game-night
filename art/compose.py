# Turns the generated pictures in art/b/ into the site's files in v1/img/. Run from the repo root: python3 art/compose.py
# Coordinates are on an 860-wide (upright) or 1600-wide (sideways) copy of each picture.
from PIL import Image, ImageOps
load = lambda n: Image.open(f'art/b/{n}.webp').convert('RGB')
b2, b3, front = load('building-2'), load('building-3'), load('front-tall-2')
k = b2.width / 860
R = lambda *a: tuple(round(v * k) for v in a)
def paste(dst, src, box): x = R(*box); dst.paste(src.resize((x[2] - x[0], x[3] - x[1]), Image.LANCZOS), x[:2])

# lobby (from building-3): clear the news stand off its left wall by mirroring the empty right wall, then enlarge two signs
lobby = b3.copy()
paste(lobby, ImageOps.mirror(b3.crop(R(560, 937, 787, 1058))), (73, 937, 300, 1058)); paste(lobby, ImageOps.mirror(b3.crop(R(575, 1058, 787, 1196))), (73, 1058, 285, 1196))
sign = b2.crop(R(354, 500, 507, 571))
paste(lobby, sign, (98, 1170, 274, 1264)); paste(lobby, sign, (590, 1186, 768, 1284))
# upper floors (from building-2), with bigger signs
up = b2.copy()
for box in [(340, 252, 520, 312), (332, 490, 529, 580), (332, 714, 529, 804), (262, 946, 421, 1032), (536, 946, 692, 1032)]: paste(up, sign, box)
TOP, MID, CUT, END = 147, 1191, 935, 1528     # start at the roof edge; upper floors end at MID; lobby starts at CUT
H = (MID - TOP) + (END - CUT)
def stack(parts):
    o = Image.new('RGB', R(860, H)); y = 0
    for p in parts: o.paste(p, (0, y)); y += p.height
    return o
building = stack([up.crop(R(0, TOP, 860, MID)), lobby.crop(R(0, CUT, 860, END))])
# the closed front gets one more row of windows so it matches the extra floor
extra = front.crop(R(0, 692, 860, 935)).resize(R(860, MID - CUT), Image.LANCZOS)
closed = stack([front.crop(R(0, TOP, 860, CUT)), extra, front.crop(R(0, CUT, 860, END))])
def save(im, name, w, q=78): im.resize((w, round(im.height * w / im.width)), Image.LANCZOS).save(f'v1/img/{name}.webp', quality=q, method=6)
save(building, 'building', 1170); save(closed, 'building-front', 1000, 74)

# sideways store: four shelves become two
s = load('store-2'); k = s.width / 1600; o = s.copy()
paste(o, s.crop(R(646, 424, 990, 486)), (646, 334, 990, 486)); paste(o, s.crop(R(648, 597, 988, 655)), (648, 512, 988, 655))
save(o, 'store', 2200); save(load('front-wide'), 'store-front', 1800, 74)
for r in ['arcade', 'lounge', 'parlor', 'newsstand', 'food', 'closet', 'counter']:
    save(load(f'room-{r}-tall'), f'room-{r}-tall', 940, 72); save(load(f'room-{r}-wide'), f'room-{r}-wide', 1800, 72)
print('building is 860 x', H)
