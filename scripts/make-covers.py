"""Draws the box-lid cover art for the bookshelf home page (icons/cover-<game>.svg).
Original illustrations; the game title is laid over them in HTML on the lid.
    python3 scripts/make-covers.py
"""
import math, os
OUT = os.path.join(os.path.dirname(__file__), '..', 'icons')
W, H = 400, 320

def svg(body, defs=''):
    return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" preserveAspectRatio="xMidYMid slice"><defs>{defs}</defs>{body}</svg>'

def burst(cx, cy, n, r, color, op=0.12):
    s = ''
    for i in range(n):
        a0 = 2 * math.pi * i / n; a1 = a0 + math.pi / n
        s += f'<path d="M{cx},{cy} L{cx + r * math.cos(a0):.1f},{cy + r * math.sin(a0):.1f} L{cx + r * math.cos(a1):.1f},{cy + r * math.sin(a1):.1f}Z" fill="{color}" opacity="{op}"/>'
    return s

def card(x, y, w, h, rot, num, color, face='#fffdf6'):
    fs = h * 0.5
    return (f'<g transform="translate({x},{y}) rotate({rot})">'
            f'<rect x="{-w/2+3}" y="{-h/2+5}" width="{w}" height="{h}" rx="{w*0.1}" fill="#000" opacity=".3"/>'
            f'<rect x="{-w/2}" y="{-h/2}" width="{w}" height="{h}" rx="{w*0.1}" fill="{face}" stroke="#d8cfbf" stroke-width="1.5"/>'
            f'<rect x="{-w/2+6}" y="{-h/2+6}" width="{w-12}" height="{h-12}" rx="{w*0.07}" fill="none" stroke="{color}" stroke-width="2" opacity=".35"/>'
            f'<text x="0" y="{fs*0.36}" text-anchor="middle" font-family="Arial Black,Arial,Helvetica,sans-serif" font-weight="900" font-size="{fs}" fill="{color}">{num}</text>'
            f'<text x="{-w/2+10}" y="{-h/2+20}" font-family="Arial,Helvetica,sans-serif" font-weight="700" font-size="14" fill="{color}">{num}</text></g>')

PIPS = {1: [(0, 0)], 2: [(-1, -1), (1, 1)], 3: [(-1, -1), (0, 0), (1, 1)], 4: [(-1, -1), (1, -1), (-1, 1), (1, 1)],
        5: [(-1, -1), (1, -1), (0, 0), (-1, 1), (1, 1)], 6: [(-1, -1), (1, -1), (-1, 0), (1, 0), (-1, 1), (1, 1)]}

def die(cx, cy, s, top, front, right, rot=0, face='#ffffff', pip='#1a1f2e', red1=True):
    """Isometric-ish die: top, front-left, front-right faces with pips."""
    h = s * 0.5
    # face polygons around (cx,cy) = top corner of the front edge
    T = [(cx, cy - h), (cx + s * 0.87, cy - h - s * 0.5 + h), (cx, cy - s), (cx - s * 0.87, cy - h - s * 0.5 + h)]
    T = [(cx, cy - s * 0.0), (cx + s * 0.87, cy - s * 0.5), (cx, cy - s), (cx - s * 0.87, cy - s * 0.5)]
    L = [(cx - s * 0.87, cy - s * 0.5), (cx, cy), (cx, cy + s), (cx - s * 0.87, cy + s * 0.5)]
    R = [(cx, cy), (cx + s * 0.87, cy - s * 0.5), (cx + s * 0.87, cy + s * 0.5), (cx, cy + s)]
    poly = lambda P, f: f'<polygon points="{" ".join(f"{x:.1f},{y:.1f}" for x, y in P)}" fill="{f}" stroke="#00000022" stroke-width="1" stroke-linejoin="round"/>'
    def pips(n, origin, e1, e2, col):
        # draw pips in face-local coordinates and skew them onto the face with a matrix
        out = f'<g transform="matrix({e1[0]:.2f} {e1[1]:.2f} {e2[0]:.2f} {e2[1]:.2f} {origin[0]:.1f} {origin[1]:.1f})">'
        for a, b in PIPS[n]:
            c = '#d8432f' if (n == 1 and red1) else col
            out += f'<circle cx="{a * 0.27:.2f}" cy="{b * 0.27:.2f}" r="{0.15 if n == 1 else 0.095}" fill="{c}"/>'
        return out + '</g>'
    tc = (cx, cy - s * 0.5); lc = (cx - s * 0.435, cy + s * 0.25); rc = (cx + s * 0.435, cy + s * 0.25)
    g = f'<g transform="rotate({rot} {cx} {cy})">'
    g += f'<ellipse cx="{cx+6}" cy="{cy+s*1.02}" rx="{s*0.95}" ry="{s*0.22}" fill="#000" opacity=".28"/>'
    g += poly(T, face) + poly(L, '#e8e3d8' if face == '#ffffff' else face) + poly(R, '#d6d0c2' if face == '#ffffff' else face)
    g += pips(top, tc, (s * 0.87, -s * 0.5), (-s * 0.87, -s * 0.5), pip)
    g += pips(front, lc, (s * 0.87, s * 0.5), (0, s), pip)
    g += pips(right, rc, (s * 0.87, -s * 0.5), (0, s), pip)
    return g + '</g>'

covers = {}

# ---- Flip 7: a fan of number cards under a starburst
b = '<rect width="400" height="320" fill="url(#bg)"/>' + burst(200, 150, 22, 420, '#ffffff', .06)
for i, (n, c) in enumerate([(3, '#2f8fd8'), (11, '#2f9a5a'), (5, '#e08a1c'), (12, '#8e44c4'), (7, '#e8384f')]):
    ang = -36 + i * 18
    rad = math.radians(ang)
    b += card(200 + 150 * math.sin(rad), 215 - 150 * math.cos(rad) + 70, 84, 120, ang, n, c) if n != 7 else ''
b += card(200, 140, 104, 148, 0, 7, '#e8384f')
for x, y, r in [(70, 60, 5), (335, 52, 7), (300, 120, 4), (95, 135, 3), (350, 175, 3)]:
    b += f'<path d="M{x},{y-r*2} L{x+r*.5},{y-r*.5} L{x+r*2},{y} L{x+r*.5},{y+r*.5} L{x},{y+r*2} L{x-r*.5},{y+r*.5} L{x-r*2},{y} L{x-r*.5},{y-r*.5}Z" fill="#ffd36b"/>'
covers['flip7'] = svg(b, '<radialGradient id="bg" cx="50%" cy="40%" r="75%"><stop offset="0" stop-color="#5a46b8"/><stop offset="1" stop-color="#160f33"/></radialGradient>')

# ---- Tap 4: four 4s slammed onto a stack, with impact lines
b = '<rect width="400" height="320" fill="url(#bg)"/>'
b += '<ellipse cx="200" cy="250" rx="170" ry="40" fill="#000" opacity=".25"/>'
for i, rot in enumerate([-14, -5, 6, 15]):
    b += card(200 + (i - 1.5) * 26, 165 - abs(i - 1.5) * 4, 92, 130, rot, 4, ['#d84a2a', '#2f6fd1', '#2f9a5a', '#c48a12'][i])
for a in range(-70, 71, 28):
    r = math.radians(a - 90)
    b += f'<line x1="{200+120*math.cos(r):.0f}" y1="{165+120*math.sin(r):.0f}" x2="{200+160*math.cos(r):.0f}" y2="{165+160*math.sin(r):.0f}" stroke="#ffd36b" stroke-width="7" stroke-linecap="round"/>'
covers['tap4'] = svg(b, '<radialGradient id="bg" cx="50%" cy="40%" r="75%"><stop offset="0" stop-color="#c46a2c"/><stop offset="1" stop-color="#3f1c08"/></radialGradient>')

# ---- Yahtzee: three dice tumbling under a spotlight, roll arcs behind
b = '<rect width="400" height="320" fill="url(#bg)"/>'
b += '<ellipse cx="200" cy="120" rx="190" ry="130" fill="url(#spot)"/>'
for d in ['M40,250 Q120,60 230,90', 'M60,280 Q200,110 330,140']:
    b += f'<path d="{d}" fill="none" stroke="#ffffff" stroke-width="3" stroke-dasharray="2 12" stroke-linecap="round" opacity=".35"/>'
b += die(110, 130, 52, 5, 3, 2, -8) + die(205, 95, 62, 5, 4, 6, 6) + die(300, 140, 50, 5, 2, 3, 12)
covers['yahtzee'] = svg(b, '<radialGradient id="bg" cx="50%" cy="30%" r="80%"><stop offset="0" stop-color="#2c4a94"/><stop offset="1" stop-color="#0c1530"/></radialGradient>'
                        '<radialGradient id="spot"><stop offset="0" stop-color="#ffffff" stop-opacity=".18"/><stop offset="1" stop-color="#ffffff" stop-opacity="0"/></radialGradient>')

# ---- Farkle: six red-pip dice spilling across a wooden table, a stack of chips
b = '<rect width="400" height="320" fill="url(#bg)"/>'
for y in range(0, 320, 46):
    b += f'<rect y="{y}" width="400" height="44" fill="#000" opacity="{.05 if (y//46)%2 else .0}"/><line x1="0" y1="{y+44}" x2="400" y2="{y+44}" stroke="#2a1208" stroke-width="2" opacity=".5"/>'
for i, c in enumerate(['#d8432f', '#f5b83d', '#2f9a5a', '#d8432f', '#f5b83d']):
    b += f'<ellipse cx="330" cy="{205-i*12}" rx="38" ry="13" fill="{c}" stroke="#00000044"/><ellipse cx="330" cy="{205-i*12}" rx="24" ry="8" fill="none" stroke="#ffffff88" stroke-width="2" stroke-dasharray="5 5"/>'
for args in [(95, 90, 40, 1, 2, 3, -10), (170, 140, 46, 5, 4, 6, 8), (80, 190, 38, 1, 3, 2, 15), (245, 95, 36, 1, 6, 4, -4), (255, 185, 42, 5, 1, 3, -12), (165, 235, 34, 1, 2, 4, 20)]:
    cx, cy, s, t, f, r, rot = args
    b += die(cx, cy, s, t, f, r, rot, face='#ffffff', pip='#d8432f', red1=True)
covers['farkle'] = svg(b, '<linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8a4424"/><stop offset="1" stop-color="#3b1d12"/></linearGradient>')

# ---- Mahj: a rack of ivory tiles (dots, bamboo, flowers) on green felt
b = '<rect width="400" height="320" fill="url(#bg)"/>'
def tile(x, y, kind, rot=0):
    g = f'<g transform="translate({x},{y}) rotate({rot})"><rect x="-24" y="-30" width="52" height="68" rx="7" fill="#1d6b3d"/><rect x="-26" y="-34" width="52" height="68" rx="7" fill="#fbf6e6" stroke="#d6caa8"/>'
    if kind[0] == 'dot':
        n = kind[1]; pts = {1: [(0, 0)], 2: [(0, -12), (0, 12)], 3: [(-10, -14), (0, 0), (10, 14)], 4: [(-9, -11), (9, -11), (-9, 11), (9, 11)], 5: [(-10, -13), (10, -13), (0, 0), (-10, 13), (10, 13)]}[n]
        for px, py in pts:
            g += f'<circle cx="{px}" cy="{py}" r="{9 if n == 1 else 6}" fill="none" stroke="{"#c62d1f" if (px, py) == (0, 0) else "#2a5fb8"}" stroke-width="3"/><circle cx="{px}" cy="{py}" r="2" fill="#2a5fb8"/>'
    elif kind[0] == 'bam':
        for px in [-10, 0, 10][:kind[1]]:
            g += f'<rect x="{px-3}" y="-20" width="6" height="40" rx="3" fill="#2f9a5a"/><line x1="{px-3}" y1="0" x2="{px+3}" y2="0" stroke="#fbf6e6" stroke-width="2"/>'
    elif kind[0] == 'flower':
        for a in range(0, 360, 60):
            r = math.radians(a); g += f'<ellipse cx="{8*math.cos(r):.1f}" cy="{8*math.sin(r):.1f}" rx="7" ry="5" transform="rotate({a} {8*math.cos(r):.1f} {8*math.sin(r):.1f})" fill="#e8607a"/>'
        g += '<circle r="5" fill="#f5b83d"/>'
    elif kind[0] == 'joker':
        g += '<text y="9" text-anchor="middle" font-family="Arial Black,Arial,sans-serif" font-weight="900" font-size="20" fill="#7a3fc6">JKR</text>'
    return g + '</g>'
b += '<rect x="30" y="196" width="340" height="26" rx="6" fill="#0a2a17" opacity=".55"/>'
for i, k in enumerate([('dot', 1), ('dot', 3), ('bam', 2), ('flower',), ('bam', 3), ('dot', 5)]):
    b += tile(64 + i * 55, 160, k)
b += tile(130, 70, ('joker',), -14) + tile(270, 72, ('dot', 4), 12)
covers['mahj'] = svg(b, '<radialGradient id="bg" cx="50%" cy="40%" r="80%"><stop offset="0" stop-color="#2f9a5a"/><stop offset="1" stop-color="#0a3420"/></radialGradient>')

# ---- Doomlings: a small planet with blob creatures, a meteor streaking in
b = '<rect width="400" height="320" fill="url(#bg)"/>'
for x, y, r in [(30, 40, 1.6), (80, 110, 1), (140, 30, 1.2), (330, 60, 1.8), (370, 140, 1), (60, 250, 1.3), (300, 280, 1), (220, 20, 1)]:
    b += f'<circle cx="{x}" cy="{y}" r="{r}" fill="#fff"/>'
b += '<path d="M390,10 L250,95" stroke="url(#trail)" stroke-width="14" stroke-linecap="round"/><circle cx="250" cy="95" r="14" fill="#ff8a3c"/><circle cx="250" cy="95" r="8" fill="#ffd36b"/>'
b += '<circle cx="190" cy="260" r="150" fill="url(#planet)"/><path d="M60,210 Q120,190 160,215 T260,205 T330,220" fill="none" stroke="#2c7a3a" stroke-width="10" opacity=".55"/>'
def blob(x, y, c, s=1):
    return (f'<g transform="translate({x},{y}) scale({s})"><path d="M-22,0 Q-24,-34 0,-36 Q24,-34 22,0 Z" fill="{c}"/>'
            f'<circle cx="-8" cy="-20" r="6" fill="#fff"/><circle cx="8" cy="-20" r="6" fill="#fff"/><circle cx="-7" cy="-19" r="3" fill="#111"/><circle cx="9" cy="-19" r="3" fill="#111"/>'
            f'<path d="M-6,-8 Q0,-3 6,-8" stroke="#111" stroke-width="2" fill="none"/></g>')
b += blob(150, 118, '#9be15d') + blob(205, 112, '#ff7ab6', 1.15) + blob(258, 122, '#6bc6ff', .9)
covers['doomlings'] = svg(b, '<radialGradient id="bg" cx="40%" cy="30%" r="90%"><stop offset="0" stop-color="#3d3170"/><stop offset="1" stop-color="#0d0b18"/></radialGradient>'
    '<radialGradient id="planet" cx="40%" cy="25%" r="70%"><stop offset="0" stop-color="#5cc47a"/><stop offset="1" stop-color="#1e5a3a"/></radialGradient>'
    '<linearGradient id="trail" x1="1" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff8a3c" stop-opacity="0"/><stop offset="1" stop-color="#ffd36b"/></linearGradient>')

# ---- Paydirt: a retro sunburst over a field in perspective, football up front
b = '<rect width="400" height="320" fill="#e9dcb5"/>' + burst(200, 110, 18, 420, '#c8372d', .22)
b += '<path d="M0,190 L400,190 L400,320 L0,320 Z" fill="#2f6b34"/>'
for i in range(-6, 7):
    b += f'<line x1="{200+i*40}" y1="190" x2="{200+i*150}" y2="320" stroke="#f4f1e6" stroke-width="2" opacity=".55"/>'
for y in [205, 228, 258, 296]:
    b += f'<line x1="0" y1="{y}" x2="400" y2="{y}" stroke="#f4f1e6" stroke-width="3" opacity=".7"/>'
b += '<g transform="translate(200,200) rotate(-20)"><ellipse rx="92" ry="54" fill="#000" opacity=".25" transform="translate(8,10)"/><ellipse rx="92" ry="54" fill="#7a3d17"/>'
b += '<path d="M-92,0 Q0,-80 92,0" fill="none" stroke="#5d2c0f" stroke-width="3"/><line x1="-40" y1="0" x2="40" y2="0" stroke="#fff" stroke-width="6"/>'
for x in range(-30, 31, 12): b += f'<line x1="{x}" y1="-9" x2="{x}" y2="9" stroke="#fff" stroke-width="4"/>'
b += '<path d="M-74,-26 Q-80,0 -74,26" stroke="#fff" stroke-width="5" fill="none"/><path d="M74,-26 Q80,0 74,26" stroke="#fff" stroke-width="5" fill="none"/></g>'
b += '<rect x="0" y="0" width="400" height="16" fill="#e0a526"/><rect x="0" y="22" width="400" height="6" fill="#c8372d"/>'
covers['paydirt'] = svg(b)

# ---- Tally: a legal pad with tally marks and a pencil
b = '<rect width="400" height="320" fill="#6b4a2c"/>'
b += '<g transform="rotate(-4 200 160)"><rect x="70" y="30" width="260" height="280" rx="4" fill="#fff6a8"/><rect x="70" y="30" width="260" height="34" rx="4" fill="#8b5a2b"/>'
for y in range(84, 300, 22): b += f'<line x1="70" y1="{y}" x2="330" y2="{y}" stroke="#9cc3e8" stroke-width="2"/>'
b += '<line x1="104" y1="64" x2="104" y2="310" stroke="#e88" stroke-width="2"/>'
for row, (name, n) in enumerate([('AJ', 7), ('Mom', 5), ('Sam', 9)]):
    y = 100 + row * 66
    b += f'<text x="112" y="{y+8}" font-family="Comic Sans MS,Chalkboard,Marker Felt,cursive" font-size="22" fill="#2b3a8a">{name}</text>'
    for k in range(n):
        g, j = divmod(k, 5)
        x = 175 + g * 70 + j * 10
        if j < 4: b += f'<line x1="{x}" y1="{y-10}" x2="{x+2}" y2="{y+18}" stroke="#2b3a8a" stroke-width="4" stroke-linecap="round"/>'
        else: b += f'<line x1="{x-44}" y1="{y+12}" x2="{x+2}" y2="{y-6}" stroke="#2b3a8a" stroke-width="4" stroke-linecap="round"/>'
b += '</g><g transform="translate(300,250) rotate(-35)"><rect x="-90" y="-9" width="170" height="18" fill="#f5b83d"/><rect x="80" y="-9" width="18" height="18" fill="#e8a0a0"/><rect x="74" y="-9" width="8" height="18" fill="#c0c0c0"/><path d="M-90,-9 L-112,0 L-90,9 Z" fill="#e9c896"/><path d="M-104,-3 L-112,0 L-104,3 Z" fill="#333"/></g>'
covers['tally'] = svg(b)

# ---- Uno: a red card slapped down over a fan, color wheel behind
b = '<rect width="400" height="320" fill="url(#bg)"/>' + burst(200, 150, 24, 420, '#ffffff', .07)
def ucard(x, y, rot, fill, num):
    return (f'<g transform="translate({x},{y}) rotate({rot})"><rect x="-47" y="-67" width="100" height="140" rx="12" fill="#000" opacity=".3"/>'
            f'<rect x="-50" y="-70" width="100" height="140" rx="12" fill="#fff"/><rect x="-43" y="-63" width="86" height="126" rx="9" fill="{fill}"/>'
            f'<circle r="34" fill="#fff"/><text y="17" text-anchor="middle" font-family="Arial Black,Arial,sans-serif" font-weight="900" font-size="46" fill="{fill}">{num}</text></g>')
b += ucard(120, 170, -24, '#2e6fd8', '4') + ucard(280, 170, 22, '#2fa35a', '+2') + ucard(160, 150, -8, '#f5c021', '9') + ucard(225, 145, 6, '#e23b2e', '7')
covers['uno'] = svg(b, '<radialGradient id="bg" cx="50%" cy="40%" r="75%"><stop offset="0" stop-color="#d8342a"/><stop offset="1" stop-color="#5c0b0b"/></radialGradient>')

# ---- Phase 10: a staircase of numbered cards climbing to 10
b = '<rect width="400" height="320" fill="url(#bg)"/>'
for i in range(10):
    x, y = 30 + i * 36, 230 - i * 16
    col = ['#e23b2e', '#2e6fd8', '#2fa35a', '#e9a810'][i % 4]
    b += (f'<g transform="translate({x},{y})"><rect x="3" y="4" width="46" height="66" rx="7" fill="#000" opacity=".3"/><rect width="46" height="66" rx="7" fill="#fff"/>'
          f'<rect x="4" y="4" width="38" height="58" rx="5" fill="{col}"/><text x="23" y="44" text-anchor="middle" font-family="Arial Black,Arial,sans-serif" font-weight="900" font-size="{26 if i < 9 else 22}" fill="#fff">{i + 1}</text></g>')
covers['phase10'] = svg(b, '<radialGradient id="bg" cx="50%" cy="30%" r="85%"><stop offset="0" stop-color="#2a4bb0"/><stop offset="1" stop-color="#0f1f4d"/></radialGradient>')

# ---- Skip-Bo: four build piles counting up, a wild on top
b = '<rect width="400" height="320" fill="url(#bg)"/>'
def scard(x, y, rot, v):
    if v == 'SB':
        inner = '<rect x="4" y="4" width="62" height="88" rx="7" fill="#f28c28"/><text x="35" y="58" text-anchor="middle" font-family="Arial Black,Arial,sans-serif" font-weight="900" font-style="italic" font-size="28" fill="#fff">SB</text>'
    else:
        col = '#2e6fd8' if v <= 4 else '#2fa35a' if v <= 8 else '#e23b2e'
        inner = f'<text x="35" y="64" text-anchor="middle" font-family="Arial Black,Arial,sans-serif" font-weight="900" font-size="44" fill="{col}">{v}</text><text x="9" y="20" font-family="Arial,sans-serif" font-weight="700" font-size="13" fill="{col}">{v}</text>'
    return f'<g transform="translate({x},{y}) rotate({rot} 35 48)"><rect x="3" y="5" width="70" height="96" rx="9" fill="#000" opacity=".3"/><rect width="70" height="96" rx="9" fill="#fff"/>{inner}</g>'
for col, vals in enumerate([[1, 2, 3], [5, 6, 7, 8], [9, 10, 'SB', 12], [2, 3, 4]]):
    for k, v in enumerate(vals):
        b += scard(30 + col * 88, 90 + k * 26, (k - 1) * 3, v)
covers['skipbo'] = svg(b, '<radialGradient id="bg" cx="50%" cy="30%" r="85%"><stop offset="0" stop-color="#16808a"/><stop offset="1" stop-color="#08363c"/></radialGradient>')

# ---- Monopoly: a row of colored lots in perspective, little houses and a hotel, two dice up front
b = '<rect width="400" height="320" fill="url(#bg)"/>' + burst(200, 90, 20, 420, '#ffffff', .06)
lots = ['#8a4b2a', '#9fd7f5', '#d6409f', '#f39324', '#e2272c', '#f2d82b', '#1f9e4a', '#1f4fa8']
for k, c in enumerate(lots):
    x = 6 + k * 49
    b += f'<rect x="{x}" y="168" width="46" height="74" rx="3" fill="#f6f3e7"/><rect x="{x}" y="168" width="46" height="18" rx="3" fill="{c}"/>'
def house(x, y, s, wall, roof):
    return (f'<g transform="translate({x},{y}) scale({s})"><rect x="-13" y="-4" width="26" height="22" fill="#000" opacity=".25" transform="translate(3,3)"/>'
            f'<rect x="-13" y="-4" width="26" height="22" fill="{wall}"/><path d="M-17,-2 L0,-18 L17,-2 Z" fill="{roof}"/><rect x="-4" y="6" width="8" height="12" fill="#00000055"/></g>')
for k, x in enumerate([60, 108, 157, 206]): b += house(x, 150, 1.05, '#2fae5b', '#1b7a3b')
b += ('<g transform="translate(300,128)"><rect x="-36" y="-20" width="72" height="44" fill="#000" opacity=".25" transform="translate(4,4)"/>'
      '<rect x="-36" y="-20" width="72" height="44" fill="#e2463b"/><path d="M-42,-18 L0,-46 L42,-18 Z" fill="#9c1f18"/>'
      + ''.join(f'<rect x="{-28 + j * 15}" y="-10" width="9" height="10" fill="#ffe9a6"/>' for j in range(4)) + '</g>')
b += die(150, 262, 34, 6, 3, 5) + die(250, 268, 34, 5, 2, 4)
covers['monopoly'] = svg(b, '<radialGradient id="bg" cx="50%" cy="25%" r="85%"><stop offset="0" stop-color="#2f8a5e"/><stop offset="1" stop-color="#0c2a1d"/></radialGradient>')

# ---- Bananagrams: a little crossword of letter tiles with a banana lying across the table
def ltile(x, y, s, l, rot=0):
    return (f'<g transform="translate({x},{y}) rotate({rot})"><rect x="{-s/2+2}" y="{-s/2+4}" width="{s}" height="{s}" rx="{s*0.17}" fill="#000" opacity=".3"/>'
            f'<rect x="{-s/2}" y="{-s/2}" width="{s}" height="{s}" rx="{s*0.17}" fill="#f8ecc8"/><rect x="{-s/2}" y="{s/2-5}" width="{s}" height="5" rx="2" fill="#d8c08a"/>'
            f'<text x="0" y="{s*0.22}" text-anchor="middle" font-family="Arial Rounded MT Bold,Arial,Helvetica,sans-serif" font-weight="700" font-size="{s*0.62}" fill="#3b2a12">{l}</text></g>')
b = '<rect width="400" height="320" fill="url(#bg)"/>' + burst(200, 150, 22, 420, '#ffd23f', .07)
S = 40
for k, l in enumerate('SPLIT'): b += ltile(96 + k * S, 120, S - 3, l)
for k, l in enumerate('PEEL'): b += ltile(136, 120 + k * S, S - 3, l) if k else ''
for k, l in enumerate('TILE'): b += ltile(256, 120 + k * S, S - 3, l) if k else ''
for k, l in enumerate('LORE'): b += ltile(136 + k * S, 240, S - 3, l) if 0 < k < 3 else ''
b += ltile(338, 262, 34, 'Q', 14) + ltile(56, 268, 34, 'Z', -12)
b += ('<g transform="translate(300,52) rotate(-10)"><path d="M-70,10 C-40,46 40,46 70,6 C58,22 -52,26 -70,10 Z" fill="#000" opacity=".25" transform="translate(4,6)"/>'
      '<path d="M-70,10 C-40,46 40,46 70,6 C58,22 -52,26 -70,10 Z" fill="#ffd23f"/><path d="M-62,14 C-30,36 36,34 64,12" stroke="#e2a91b" stroke-width="4" fill="none"/>'
      '<path d="M70,6 l9,-9 l4,5 z" fill="#6b4a1c"/><path d="M-70,10 l-6,2 l2,5 z" fill="#3b2a12"/></g>')
covers['bananagrams'] = svg(b, '<radialGradient id="bg" cx="50%" cy="25%" r="85%"><stop offset="0" stop-color="#2a5a88"/><stop offset="1" stop-color="#0c1d2e"/></radialGradient>')

# ---- Qwixx: six dice (two white, four colours) tumbling over a torn-off score sheet
b = '<rect width="400" height="320" fill="url(#bg)"/>' + burst(200, 140, 20, 420, '#ffffff', .04)
ROWC = [('#d7262e', '#a3161d'), ('#f2bd00', '#b88f00'), ('#1f9a4b', '#136b32'), ('#2161b8', '#143f80')]
b += '<g transform="translate(200,150) rotate(-6)"><rect x="-170" y="-58" width="340" height="132" rx="6" fill="#000" opacity=".3" transform="translate(5,7)"/><rect x="-170" y="-58" width="340" height="132" rx="6" fill="#fbfaf6"/>'
for r, (c, c2) in enumerate(ROWC):
    y = -50 + r * 31
    b += f'<rect x="-162" y="{y}" width="324" height="27" rx="4" fill="{c}"/>'
    nums = list(range(2, 13)) if r < 2 else list(range(12, 1, -1))
    for k, n in enumerate(nums[:9]):
        x = -158 + k * 36
        b += f'<rect x="{x}" y="{y + 3}" width="32" height="21" rx="3" fill="#fff" opacity=".9"/><text x="{x + 16}" y="{y + 19}" text-anchor="middle" font-family="Arial Black,Arial,sans-serif" font-weight="900" font-size="14" fill="{c2}">{n}</text>'
        if (r, k) in [(0, 1), (0, 3), (0, 4), (1, 0), (1, 2), (2, 2), (2, 3), (2, 5), (3, 1)]:
            b += f'<path d="M{x + 5},{y + 5} L{x + 27},{y + 22} M{x + 27},{y + 5} L{x + 5},{y + 22}" stroke="#1f232b" stroke-width="3.5" stroke-linecap="round"/>'
b += '</g>'
for (x, y, s, t, f, r_, rot, face, pip) in [(52, 46, 28, 5, 3, 1, 0, '#ffffff', '#1a1f2e'), (350, 40, 26, 6, 2, 4, 0, '#ffffff', '#1a1f2e'), (70, 214, 30, 4, 1, 3, 0, '#d7262e', '#ffffff'),
                                             (150, 236, 26, 3, 5, 2, 0, '#f2bd00', '#1a1f2e'), (262, 232, 28, 2, 6, 1, 0, '#1f9a4b', '#ffffff'), (342, 208, 30, 1, 4, 5, 0, '#2161b8', '#ffffff')]:
    b += die(x, y, s, t, f, r_, rot, face, pip, red1=False)
covers['qwixx'] = svg(b, '<radialGradient id="bg" cx="50%" cy="20%" r="85%"><stop offset="0" stop-color="#3b414e"/><stop offset="1" stop-color="#121418"/></radialGradient>')

# ---- Azul: a corner of a glazed palace wall, and a ceramic plate holding four tiles
AZC = [('#1f57b8', 'flower'), ('#eab02a', 'diamond'), ('#c9402d', 'ring'), ('#23262f', 'dots'), ('#f3ede0', 'star')]
def aztile(x, y, s, c, rot=0, op=1):
    col, m = AZC[c]
    h = s / 2
    inner = ''
    if m == 'flower': inner = ''.join(f'<ellipse cx="{dx * s * .22:.1f}" cy="{dy * s * .22:.1f}" rx="{s * (.12 if dx else .2):.1f}" ry="{s * (.2 if dx else .12):.1f}" fill="#fff" opacity=".85"/>' for dx, dy in [(0, 1), (0, -1), (1, 0), (-1, 0)]) + f'<circle r="{s * .09:.1f}" fill="#f2c94c"/>'
    if m == 'diamond': inner = f'<path d="M0,{-s * .36:.1f} L{s * .36:.1f},0 L0,{s * .36:.1f} L{-s * .36:.1f},0Z" fill="none" stroke="#7a4a05" stroke-width="{s * .08:.1f}"/><path d="M0,{-s * .14:.1f} L{s * .14:.1f},0 L0,{s * .14:.1f} L{-s * .14:.1f},0Z" fill="#7a4a05"/>'
    if m == 'ring': inner = f'<circle r="{s * .3:.1f}" fill="none" stroke="#ffe6c7" stroke-width="{s * .09:.1f}"/><circle r="{s * .09:.1f}" fill="#ffe6c7"/>'
    if m == 'dots': inner = ''.join(f'<circle cx="{dx * s * .24:.1f}" cy="{dy * s * .24:.1f}" r="{s * .09:.1f}" fill="#7fd1c8"/>' for dx, dy in [(-1, -1), (1, -1), (-1, 1), (1, 1)]) + f'<circle r="{s * .12:.1f}" fill="#7fd1c8"/>'
    if m == 'star': inner = f'<path d="M0,{-s * .42:.1f} L{s * .09:.1f},{-s * .09:.1f} L{s * .42:.1f},0 L{s * .09:.1f},{s * .09:.1f} L0,{s * .42:.1f} L{-s * .09:.1f},{s * .09:.1f} L{-s * .42:.1f},0 L{-s * .09:.1f},{-s * .09:.1f}Z" fill="#2a5cb0"/>'
    return (f'<g transform="translate({x},{y}) rotate({rot})" opacity="{op}"><rect x="{-h + 2}" y="{-h + 4}" width="{s}" height="{s}" rx="{s * .12:.1f}" fill="#000" opacity=".3"/>'
            f'<rect x="{-h}" y="{-h}" width="{s}" height="{s}" rx="{s * .12:.1f}" fill="{col}"/><rect x="{-h}" y="{-h}" width="{s}" height="{s * .45:.1f}" rx="{s * .12:.1f}" fill="#fff" opacity=".14"/>{inner}</g>')
b = '<rect width="400" height="320" fill="url(#bg)"/>'
for r in range(-1, 7):
    for c in range(-1, 10):
        if (r + c) % 3 != 0: b += aztile(c * 46 + 10, r * 46 + 12, 40, (c - r) % 5, 0, .22)
b += '<g transform="translate(270,170)"><circle r="96" fill="#000" opacity=".3" transform="translate(6,9)"/><circle r="96" fill="url(#plate)"/><circle r="96" fill="none" stroke="#c8b386" stroke-width="6"/>'
b += aztile(-27, -27, 48, 2, -4) + aztile(27, -25, 48, 2, 3) + aztile(-25, 29, 48, 0, 2) + aztile(29, 27, 48, 4, -3) + '</g>'
b += aztile(78, 250, 54, 1, -14) + aztile(118, 196, 46, 3, 10)
covers['azul'] = svg(b, '<radialGradient id="bg" cx="40%" cy="20%" r="90%"><stop offset="0" stop-color="#2a5aa0"/><stop offset="1" stop-color="#0b1d40"/></radialGradient>'
                         '<radialGradient id="plate" cx="40%" cy="30%" r="80%"><stop offset="0" stop-color="#fdf9ef"/><stop offset=".7" stop-color="#e9dcbd"/><stop offset="1" stop-color="#d2c09a"/></radialGradient>')

# ---- Monopoly Deal: a fanned hand on a dark card table — a property, a money card, a rent card, an action
MDC = {'dblue': '#1f4fa8', 'green': '#1f9e4a', 'red': '#e2272c', 'yellow': '#f2d82b', 'orange': '#f39324', 'pink': '#d6409f'}
def mdcard(x, y, rot, kind, s=1.0):
    w, h = 104 * s, 146 * s
    g = f'<g transform="translate({x},{y}) rotate({rot})"><rect x="{-w/2+4}" y="{-h/2+7}" width="{w}" height="{h}" rx="{10*s}" fill="#000" opacity=".35"/>'
    if kind == 'money':
        g += f'<rect x="{-w/2}" y="{-h/2}" width="{w}" height="{h}" rx="{10*s}" fill="#b6a2e0"/><rect x="{-w/2+7*s}" y="{-h/2+7*s}" width="{w-14*s}" height="{h-14*s}" rx="{7*s}" fill="none" stroke="#fff" stroke-width="{2.5*s}" opacity=".6"/>'
        g += f'<text y="{14*s}" text-anchor="middle" font-family="Arial Black,Arial,sans-serif" font-weight="900" font-size="{38*s}" fill="#43277a">$5M</text>'
    elif kind == 'rent':
        g += f'<rect x="{-w/2}" y="{-h/2}" width="{w}" height="{h}" rx="{10*s}" fill="#fffdf6"/><circle cy="{-12*s}" r="{32*s}" fill="{MDC["red"]}"/><path d="M0,{-44*s} A{32*s},{32*s} 0 0 1 0,{20*s}Z" fill="{MDC["yellow"]}"/><circle cy="{-12*s}" r="{32*s}" fill="none" stroke="#fff" stroke-width="{4*s}"/>'
        g += f'<text y="{48*s}" text-anchor="middle" font-family="Arial Black,Arial,sans-serif" font-weight="900" font-size="{18*s}" letter-spacing="2" fill="#1f2230">RENT</text>'
    elif kind == 'action':
        g += f'<rect x="{-w/2}" y="{-h/2}" width="{w}" height="{h}" rx="{10*s}" fill="#f6efdc"/><rect x="{-w/2+6*s}" y="{-h/2+6*s}" width="{w-12*s}" height="{h-12*s}" rx="{7*s}" fill="none" stroke="#d8402f" stroke-width="{3*s}"/>'
        g += f'<circle cy="{-10*s}" r="{26*s}" fill="none" stroke="#d8402f" stroke-width="{7*s}"/><path d="M{-18*s},{8*s} L{18*s},{-28*s}" stroke="#d8402f" stroke-width="{7*s}"/>'
        g += f'<text y="{44*s}" text-anchor="middle" font-family="Arial Black,Arial,sans-serif" font-weight="900" font-size="{13*s}" fill="#1f2230">JUST SAY NO</text>'
    else:
        col = MDC[kind]
        g += f'<rect x="{-w/2}" y="{-h/2}" width="{w}" height="{h}" rx="{10*s}" fill="#fffdf6"/><path d="M{-w/2},{-h/2+10*s} Q{-w/2},{-h/2} {-w/2+10*s},{-h/2} L{w/2-10*s},{-h/2} Q{w/2},{-h/2} {w/2},{-h/2+10*s} L{w/2},{-h/2+46*s} L{-w/2},{-h/2+46*s}Z" fill="{col}"/>'
        g += ''.join(f'<rect x="{-30*s + k * 22*s}" y="{6*s}" width="{16*s}" height="{12*s}" rx="{2*s}" fill="{col}" opacity="{.35 + .3 * k}"/>' for k in range(3))
        g += f'<path d="M{-20*s},{42*s} L0,{24*s} L{20*s},{42*s}Z" fill="#c0392b"/><rect x="{-13*s}" y="{41*s}" width="{26*s}" height="{18*s}" fill="#2f9a5a"/>'
    return g + '</g>'
b = '<rect width="400" height="320" fill="url(#bg)"/>'
b += '<ellipse cx="200" cy="300" rx="230" ry="70" fill="#24603f" opacity=".55"/>'
for k, (c, x) in enumerate([('orange', 40), ('pink', 362), ('green', 18)]):
    b += f'<rect x="{x - 20}" y="{30 + k * 90}" width="40" height="56" rx="5" fill="{MDC[c]}" opacity=".18" transform="rotate({-12 + k * 10} {x} {58 + k * 90})"/>'
b += mdcard(112, 178, -24, 'money') + mdcard(170, 160, -8, 'rent') + mdcard(232, 160, 8, 'dblue') + mdcard(292, 180, 24, 'action')
covers['monopolydeal'] = svg(b, '<radialGradient id="bg" cx="50%" cy="25%" r="90%"><stop offset="0" stop-color="#363b58"/><stop offset="1" stop-color="#141624"/></radialGradient>')

# ---- Sagrada: a lit stained-glass window of dice under a gothic arch
SGC = ['#d33b3b', '#f0c22c', '#2fa45b', '#2f6fd0', '#8a48c4']
b = '<rect width="400" height="320" fill="url(#bg)"/><ellipse cx="200" cy="150" rx="190" ry="150" fill="#f6d98a" opacity=".12"/>'
b += '<path d="M90,312 L90,120 Q90,24 200,14 Q310,24 310,120 L310,312Z" fill="#1a161f"/>'
b += '<path d="M104,312 L104,122 Q104,40 200,30 Q296,40 296,122 L296,312Z" fill="#2a2232"/>'
import random as _r
_rng = _r.Random(7)
pips = {1: [(0, 0)], 2: [(-1, -1), (1, 1)], 3: [(-1, -1), (0, 0), (1, 1)], 4: [(-1, -1), (1, -1), (-1, 1), (1, 1)], 5: [(-1, -1), (1, -1), (0, 0), (-1, 1), (1, 1)], 6: [(-1, -1), (1, -1), (-1, 0), (1, 0), (-1, 1), (1, 1)]}
for r in range(5):
    for c in range(5):
        x, y = 112 + c * 36.5, 132 + r * 36
        k = (c * 2 + r * 3 + _rng.randint(0, 1)) % 5
        b += f'<rect x="{x}" y="{y}" width="32" height="32" rx="4" fill="{SGC[k]}"/><rect x="{x}" y="{y}" width="32" height="14" rx="4" fill="#fff" opacity=".22"/>'
        v = _rng.randint(1, 6)
        pc = '#3a2a00' if k == 1 else '#fff'
        for dx, dy in pips[v]: b += f'<circle cx="{x + 16 + dx * 8}" cy="{y + 16 + dy * 8}" r="3.1" fill="{pc}"/>'
# rose window in the arch
b += '<circle cx="200" cy="84" r="44" fill="#1a161f"/>'
for k in range(10):
    import math
    a1 = k * math.pi / 5
    b += f'<path d="M200,84 L{200 + 40 * math.cos(a1):.1f},{84 + 40 * math.sin(a1):.1f} A40,40 0 0,1 {200 + 40 * math.cos(a1 + math.pi / 5):.1f},{84 + 40 * math.sin(a1 + math.pi / 5):.1f}Z" fill="{SGC[k % 5]}" opacity=".9" stroke="#1a161f" stroke-width="3"/>'
b += '<circle cx="200" cy="84" r="12" fill="#f6d98a" stroke="#1a161f" stroke-width="3"/>'
covers['sagrada'] = svg(b, '<radialGradient id="bg" cx="50%" cy="30%" r="85%"><stop offset="0" stop-color="#4a3860"/><stop offset="1" stop-color="#0e0b13"/></radialGradient>')

# ---- Can't Stop: the mountain of peg columns with climbers, and four dice
b = '<rect width="400" height="320" fill="url(#bg)"/>' + burst(200, 120, 18, 420, '#ffb24a', .05)
HT = [3, 5, 7, 9, 11, 13, 11, 9, 7, 5, 3]
b += '<rect x="44" y="24" width="312" height="232" rx="18" fill="#5a3118"/><rect x="44" y="24" width="312" height="232" rx="18" fill="none" stroke="#7a4422" stroke-width="4"/>'
PEG = {0: ('#e8762c', 2), 3: ('#2f8fd8', 5), 5: ('#e8762c', 9), 6: ('#2fa05a', 6), 8: ('#2f8fd8', 4), 10: ('#2fa05a', 3)}
CLIMB = {2: 5, 5: 11, 7: 7}
for k, h in enumerate(HT):
    x = 66 + k * 27
    for j in range(h):
        y = 236 - j * 16.5
        b += f'<circle cx="{x}" cy="{y:.1f}" r="6.5" fill="#24110a"/>'
        if k in PEG and PEG[k][1] == j + 1: b += f'<circle cx="{x}" cy="{y:.1f}" r="6" fill="{PEG[k][0]}"/>'
        if k in CLIMB and CLIMB[k] == j + 1: b += f'<circle cx="{x}" cy="{y:.1f}" r="7.5" fill="#f4efe4" stroke="#2b170c" stroke-width="2"/>'
    b += f'<circle cx="{x}" cy="252" r="9" fill="#ffb24a"/><text x="{x}" y="256.5" text-anchor="middle" font-family="Arial,sans-serif" font-weight="800" font-size="11" fill="#3a1f10">{k + 2}</text>'
for (x, y, s_, t, f, r_) in [(62, 270, 26, 6, 2, 3), (132, 280, 24, 3, 5, 1), (268, 276, 25, 4, 1, 2), (338, 268, 26, 2, 6, 4)]:
    b += die(x, y, s_, t, f, r_, 0, '#ffffff', '#1a1f2e', red1=False)
covers['cantstop'] = svg(b, '<radialGradient id="bg" cx="50%" cy="25%" r="85%"><stop offset="0" stop-color="#8a4a22"/><stop offset="1" stop-color="#1c0f07"/></radialGradient>')

# ---- That's Pretty Clever: corners of a colorful score sheet under six colored dice
b = '<rect width="400" height="320" fill="url(#bg)"/>'
b += '<g transform="translate(200,200) rotate(-5)"><rect x="-176" y="-92" width="352" height="190" rx="12" fill="#000" opacity=".3" transform="translate(6,8)"/><rect x="-176" y="-92" width="352" height="190" rx="12" fill="#fffdf7"/>'
AC = [('#f5c518', '#fbe9a0'), ('#2d7de0', '#bcd6f6'), ('#3aa655', '#c3e6cb'), ('#f08a24', '#fbd5ad'), ('#8b4fc9', '#ddc6f1')]
for r in range(4):
    for c in range(4):
        x, y = -166 + c * 26, -82 + r * 26
        b += f'<rect x="{x}" y="{y}" width="22" height="22" rx="4" fill="#fff" stroke="#f5c518" stroke-width="2.5"/>'
        if (r, c) in [(0, 3), (1, 2), (2, 1), (3, 0), (0, 0), (2, 3)]: b += f'<path d="M{x + 4},{y + 4} L{x + 18},{y + 18} M{x + 18},{y + 4} L{x + 4},{y + 18}" stroke="#1c2a30" stroke-width="3"/>'
for r in range(3):
    for c in range(4):
        x, y = -50 + c * 26, -82 + r * 26
        b += f'<rect x="{x}" y="{y}" width="22" height="22" rx="4" fill="#fff" stroke="#2d7de0" stroke-width="2.5"/>'
        if (r, c) in [(1, 1), (1, 2), (2, 3)]: b += f'<path d="M{x + 4},{y + 4} L{x + 18},{y + 18} M{x + 18},{y + 4} L{x + 4},{y + 18}" stroke="#1c2a30" stroke-width="3"/>'
for row, (col, lt) in enumerate(AC[2:]):
    y = 26 + row * 24
    b += f'<rect x="-168" y="{y - 3}" width="336" height="24" rx="6" fill="{lt}"/>'
    for k in range(11):
        x = -164 + k * 30
        b += f'<rect x="{x}" y="{y}" width="24" height="18" rx="3" fill="#fff" stroke="{col}" stroke-width="2"/>'
        if k < [6, 4, 5][row]:
            b += f'<text x="{x + 12}" y="{y + 14}" text-anchor="middle" font-family="Arial,sans-serif" font-weight="800" font-size="12" fill="#1c2a30">{["✕", str(3 + k % 4), str(1 + k)][row]}</text>'
b += '</g>'
for (x, y, s_, t, f, r_, face, pip) in [(60, 60, 30, 5, 3, 1, '#f6f4ee', '#2a2a2a'), (126, 40, 28, 4, 2, 6, '#f5c518', '#2a2a2a'), (192, 62, 30, 6, 3, 5, '#2d7de0', '#ffffff'),
                                        (256, 38, 28, 2, 4, 1, '#3aa655', '#ffffff'), (318, 60, 30, 3, 1, 2, '#f08a24', '#ffffff'), (352, 116, 26, 1, 5, 3, '#8b4fc9', '#ffffff')]:
    b += die(x, y, s_, t, f, r_, 0, face, pip, red1=False)
covers['clever'] = svg(b, '<radialGradient id="bg" cx="50%" cy="20%" r="85%"><stop offset="0" stop-color="#2a7078"/><stop offset="1" stop-color="#0b2629"/></radialGradient>')

# ---- King of Tokyo: an original horned monster over a night skyline, and the dice faces
b = '<rect width="400" height="320" fill="url(#bg)"/>'
b += '<path d="M120,0 L170,320 L230,320 Z" fill="#fff" opacity=".05"/><path d="M330,0 L250,320 L300,320 Z" fill="#fff" opacity=".04"/>'
b += '<circle cx="318" cy="64" r="34" fill="#fff4c8" opacity=".85"/>'
# monster: a big round horned blob with stubby arms
b += '<g transform="translate(200,150)"><ellipse cx="0" cy="40" rx="92" ry="96" fill="#5fbf6a"/><ellipse cx="0" cy="62" rx="56" ry="58" fill="#a8e2a0"/>'
b += '<path d="M-58,-38 L-78,-92 L-30,-52Z" fill="#f4efe4"/><path d="M58,-38 L78,-92 L30,-52Z" fill="#f4efe4"/>'
b += '<ellipse cx="-30" cy="-8" rx="17" ry="20" fill="#fff"/><ellipse cx="30" cy="-8" rx="17" ry="20" fill="#fff"/><circle cx="-26" cy="-4" r="8" fill="#1d1a2e"/><circle cx="34" cy="-4" r="8" fill="#1d1a2e"/>'
b += '<path d="M-34,26 Q0,50 34,26 L28,38 L20,30 L12,40 L4,30 L-4,40 L-12,30 L-20,40 L-28,30Z" fill="#1d1a2e"/>'
b += '<path d="M-90,24 Q-130,-10 -118,-40" stroke="#5fbf6a" stroke-width="22" fill="none" stroke-linecap="round"/><path d="M90,24 Q130,-6 122,-36" stroke="#5fbf6a" stroke-width="22" fill="none" stroke-linecap="round"/></g>'
# skyline in front
for (x, w, h) in [(0, 46, 92), (40, 34, 128), (70, 50, 74), (116, 30, 104), (290, 40, 118), (326, 34, 84), (356, 44, 136)]:
    b += f'<rect x="{x}" y="{320 - h}" width="{w}" height="{h}" fill="#0d0a1c"/>'
    for wy in range(320 - h + 12, 310, 16):
        for wx in range(x + 6, x + w - 8, 10):
            if (wx * 7 + wy * 3) % 5 == 0: b += f'<rect x="{wx}" y="{wy}" width="4" height="6" fill="#ffd23a" opacity=".7"/>'
for k, (x, sym) in enumerate([(150, '♥'), (200, '⚡'), (250, '3')]):
    b += f'<g transform="translate({x},268) rotate({(k - 1) * 8})"><rect x="-21" y="-21" width="42" height="42" rx="9" fill="#f4f1ff" stroke="#1d1a2e" stroke-width="2"/><text x="0" y="10" text-anchor="middle" font-family="Arial,sans-serif" font-weight="900" font-size="26" fill="{["#e2364e", "#1f9fd0", "#1d1a2e"][k]}">{sym}</text></g>'
covers['kingoftokyo'] = svg(b, '<linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3b2f6e"/><stop offset="1" stop-color="#15122b"/></linearGradient>')

# ---------- Pinball: a lit football playfield seen from the player's end ----------
b = '<rect width="400" height="320" fill="url(#bg)"/>' + burst(200, 120, 18, 320, '#ffb347', 0.06)
for y in range(40, 320, 36): b += f'<rect x="0" y="{y}" width="400" height="2" fill="#fff" opacity=".12"/>'
for k, y in enumerate([290, 262, 236, 212, 190, 170]):
    s_ = 14 - k * 1.4; lit = k < 4
    b += f'<path d="M200,{y - s_} L{200 + s_},{y + s_ * .2} L{200 + s_ * .55},{y + s_ * .55} L200,{y + s_ * .05} L{200 - s_ * .55},{y + s_ * .55} L{200 - s_},{y + s_ * .2}Z" fill="{"#ffd23a" if lit else "#5b4a1c"}"/>'
    if lit: b += f'<circle cx="200" cy="{y}" r="{s_ * 2.2}" fill="#ffd23a" opacity=".18"/>'
for (x, y, r) in [(140, 92, 30), (262, 92, 30), (201, 150, 30)]:
    b += f'<circle cx="{x + 3}" cy="{y + 5}" r="{r + 4}" fill="#000" opacity=".4"/><circle cx="{x}" cy="{y}" r="{r + 4}" fill="#cfd5de"/><circle cx="{x}" cy="{y}" r="{r}" fill="#1c3a8a"/><rect x="{x - 4}" y="{y - r + 3}" width="8" height="{2 * r - 6}" fill="#ff8a1f"/><circle cx="{x}" cy="{y}" r="9" fill="#eef1f6"/>'
b += '<circle cx="262" cy="92" r="58" fill="#ffb347" opacity=".22"/>'
for (px, sgn) in [(118, 1), (282, -1)]:
    b += f'<g transform="translate({px},300) rotate({sgn * 24})"><path d="M0,-13 L{sgn * 92},-6 A6,6 0 0 {1 if sgn > 0 else 0} {sgn * 92},6 L0,13 A13,13 0 0 {1 if sgn > 0 else 0} 0,-13Z" fill="#d63a2a"/><path d="M0,-10 L{sgn * 90},-4 L{sgn * 90},4 L0,10Z" fill="#f4f6fa"/><circle r="4" fill="#8a8f99"/></g>'
b += '<circle cx="232" cy="226" r="28" fill="#cfe6ff" opacity=".12"/><circle cx="236" cy="232" r="17" fill="#000" opacity=".35"/>'
b += '<circle cx="230" cy="224" r="17" fill="url(#ball)"/>'
covers['pinball'] = svg(b, '<linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#122a52"/><stop offset=".3" stop-color="#1f5a31"/><stop offset="1" stop-color="#123620"/></linearGradient><radialGradient id="ball" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#fff"/><stop offset=".35" stop-color="#e4e8ee"/><stop offset=".8" stop-color="#8d96a3"/><stop offset="1" stop-color="#3b4049"/></radialGradient>')

# ---------- Rock Drift: glowing vector rocks and a ship on a dark tube ----------
import random as _r
_r.seed(7)
def _rock(cx, cy, rad, n=11):
    pts = []
    for i in range(n):
        a = i / n * 6.2832; m = 0.72 + _r.random() * 0.34
        pts.append(f'{cx + math.cos(a) * rad * m:.1f},{cy + math.sin(a) * rad * m:.1f}')
    return 'M' + ' L'.join(pts) + 'Z'
b = '<rect width="400" height="320" fill="url(#bg)"/>'
for _ in range(60): b += f'<circle cx="{_r.random()*400:.0f}" cy="{_r.random()*320:.0f}" r="{_r.random()*1.2+.3:.1f}" fill="#9fc8ff" opacity="{_r.random()*.5+.15:.2f}"/>'
paths = [_rock(92, 92, 54), _rock(312, 88, 34), _rock(300, 236, 60), _rock(86, 250, 22), _rock(190, 46, 16)]
for d in paths: b += f'<path d="{d}" fill="none" stroke="#d9ecf7" stroke-width="10" opacity=".12" stroke-linejoin="round"/><path d="{d}" fill="none" stroke="#e9f6ff" stroke-width="2.6" stroke-linejoin="round"/>'
ship = 'M0,-26 L17,18 L0,9 L-17,18Z'
b += f'<g transform="translate(196,176) rotate(28)"><path d="{ship}" fill="none" stroke="#bff3ff" stroke-width="12" opacity=".15" stroke-linejoin="round"/><path d="{ship}" fill="none" stroke="#dffaff" stroke-width="3" stroke-linejoin="round"/><path d="M-7,14 L0,34 L7,14" fill="none" stroke="#ffb347" stroke-width="2.6"/></g>'
for k in range(3): b += f'<circle cx="{222 + k * 18}" cy="{130 - k * 32}" r="3.2" fill="#fff"/><circle cx="{222 + k * 18}" cy="{130 - k * 32}" r="8" fill="#bff3ff" opacity=".25"/>'
b += '<rect width="400" height="320" fill="url(#scan)"/>'
covers['rockdrift'] = svg(b, '<radialGradient id="bg" cx=".5" cy=".45" r=".75"><stop offset="0" stop-color="#0d1626"/><stop offset="1" stop-color="#03050a"/></radialGradient><pattern id="scan" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="4" height="1" fill="#000" opacity=".25"/></pattern>')

# ---------- Star Swarm: a neon formation over a dark starfield ----------
_r.seed(11)
b = '<rect width="400" height="320" fill="url(#bg)"/>'
for _ in range(70): b += f'<circle cx="{_r.random()*400:.0f}" cy="{_r.random()*320:.0f}" r="{_r.random()*1.3+.3:.1f}" fill="#c8b8ff" opacity="{_r.random()*.6+.2:.2f}"/>'
def _glow(d, col, w=2.6): return f'<path d="{d}" fill="{col}" fill-opacity=".25" stroke="{col}" stroke-width="{w*4}" stroke-opacity=".18" stroke-linejoin="round"/><path d="{d}" fill="none" stroke="{col}" stroke-width="{w}" stroke-linejoin="round"/>'
for row, col in enumerate(['#ff6fe0', '#ffb347', '#7fe3ff']):
    for k in range(6):
        x, y = 80 + k * 48 + (row % 2) * 10, 70 + row * 44
        b += _glow(f'M{x},{y-11} L{x+12},{y} L{x},{y+11} L{x-12},{y}Z M{x-12},{y} L{x-20},{y-9} M{x+12},{y} L{x+20},{y-9}', col)
b += _glow('M200,232 L210,248 L228,262 L210,260 L206,272 L194,272 L190,260 L172,262 L190,248Z', '#bff3ff', 3)
b += '<rect x="198" y="196" width="4" height="22" fill="#fff"/><rect x="194" y="192" width="12" height="30" fill="#bff3ff" opacity=".25"/>'
b += '<rect width="400" height="320" fill="url(#scan)"/>'
covers['starswarm'] = svg(b, '<radialGradient id="bg" cx=".5" cy=".35" r=".8"><stop offset="0" stop-color="#1c1038"/><stop offset="1" stop-color="#05030c"/></radialGradient><pattern id="scan" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="4" height="1" fill="#000" opacity=".25"/></pattern>')

# ---------- Hedge Hog: hedges, berries, a hedgehog and a fox ----------
b = '<rect width="400" height="320" fill="#1d130a"/>'
for (x, y, w, h) in [(0,0,400,26),(0,294,400,26),(0,0,26,320),(374,0,26,320),(70,70,90,26),(240,70,90,26),(70,150,26,90),(304,150,26,90),(150,200,100,26),(188,120,24,80)]:
    b += f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="13" fill="#2c6a2a" stroke="#173d18" stroke-width="3"/><rect x="{x+4}" y="{y+4}" width="{max(0,w-8)}" height="{max(0,h-8)}" rx="9" fill="#3b8337"/>'
for k in range(12): b += f'<circle cx="{60 + k*26}" cy="48" r="4" fill="#d8324a"/>'
for k in range(6): b += f'<circle cx="48" cy="{120 + k*26}" r="4" fill="#d8324a"/><circle cx="352" cy="{120 + k*26}" r="4" fill="#d8324a"/>'
b += '<g transform="translate(150,262)"><path d="M-30,0 L-26,-14 L-18,-8 L-14,-24 L-6,-12 L0,-28 L6,-12 L12,-22 L16,-6 L20,-12 L22,4Z" fill="#5a3c22"/><ellipse cx="0" cy="4" rx="24" ry="16" fill="#b08355"/><ellipse cx="16" cy="6" rx="16" ry="11" fill="#e9d3b0"/><circle cx="32" cy="6" r="4" fill="#2a1a10"/><circle cx="16" cy="0" r="3" fill="#2a1a10"/></g>'
b += '<g transform="translate(286,262)"><path d="M14,4 Q40,0 36,-22 Q26,-4 8,10Z" fill="#e0582a"/><circle cx="36" cy="-20" r="6" fill="#fff"/><ellipse cx="0" cy="6" rx="18" ry="13" fill="#e0582a"/><path d="M-4,-2 L-10,-26 L-16,-8 L-24,-26 L-28,-2 L-38,2 L-16,12Z" fill="#e0582a"/><path d="M-16,2 L-38,2 L-18,12Z" fill="#fff3e6"/><circle cx="-38" cy="2" r="3.4" fill="#1a120c"/><circle cx="-20" cy="-6" r="3" fill="#1a120c"/></g>'
b += '<g transform="translate(336,48)"><ellipse cx="0" cy="4" rx="11" ry="13" fill="#e8a22a"/><ellipse cx="0" cy="-6" rx="14" ry="7" fill="#7a4d1e"/></g>'
covers['hedgehog'] = svg(b, '')

# ---------- Roll Ball: a lane rolling up into the rings ----------
b = '<rect width="400" height="320" fill="url(#bg)"/>'
b += '<path d="M90,320 L310,320 L262,160 L138,160Z" fill="#e0ad6c"/><path d="M130,168 Q200,140 270,168Z" fill="#f2cf96"/>'
b += '<path d="M120,160 L280,160 L262,20 L138,20Z" fill="#6b3c1c"/>'
for (r, col) in [(62,'#e9c27d'),(54,'#8a5428'),(44,'#e9c27d'),(38,'#a0642f'),(28,'#e9c27d'),(22,'#b87538'),(12,'#0a0502')]:
    b += f'<ellipse cx="200" cy="96" rx="{r}" ry="{r*0.62:.1f}" fill="{col}"/>'
for x in (150, 250): b += f'<ellipse cx="{x}" cy="40" rx="15" ry="10" fill="#ffcf3a"/><ellipse cx="{x}" cy="40" rx="9" ry="6" fill="#000"/>'
b += '<circle cx="206" cy="246" r="20" fill="url(#ball)"/><path d="M196,300 Q200,280 205,266" stroke="#fff5dc" stroke-width="5" stroke-linecap="round" opacity=".5" fill="none"/>'
covers['rollball'] = svg(b, '<linearGradient id="bg" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a2414"/><stop offset="1" stop-color="#140b06"/></linearGradient><radialGradient id="ball" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#fff"/><stop offset=".5" stop-color="#e4ddcf"/><stop offset="1" stop-color="#8d877a"/></radialGradient>')

# ---------- Gopher Bop: holes in the grass, a gopher popping up, a mallet ----------
b = '<rect width="400" height="320" fill="#3c7c27"/>'
for i in range(9):
    x, y = 100 + (i % 3) * 100, 90 + (i // 3) * 90
    b += f'<ellipse cx="{x}" cy="{y}" rx="38" ry="15" fill="#6b4320"/><ellipse cx="{x}" cy="{y}" rx="31" ry="11" fill="#1a0e06"/>'
b += '<clipPath id="c"><rect x="150" y="90" width="100" height="90"/></clipPath><g clip-path="url(#c)"><ellipse cx="200" cy="170" rx="26" ry="32" fill="#a9743e"/><circle cx="182" cy="146" r="7" fill="#a9743e"/><circle cx="218" cy="146" r="7" fill="#a9743e"/><ellipse cx="200" cy="176" rx="16" ry="20" fill="#e6c08a"/><circle cx="191" cy="160" r="4" fill="#1a0e06"/><circle cx="209" cy="160" r="4" fill="#1a0e06"/><ellipse cx="200" cy="169" rx="5" ry="3.5" fill="#3a1a10"/><rect x="196" y="173" width="3.5" height="7" fill="#fff"/><rect x="200.5" y="173" width="3.5" height="7" fill="#fff"/></g>'
b += '<ellipse cx="200" cy="180" rx="38" ry="15" fill="none"/><path d="M162,180 A38,15 0 0 0 238,180 L231,181 A31,11 0 0 1 169,181Z" fill="#7d5128"/>'
b += '<g transform="translate(268,118) rotate(28)"><rect x="-5" y="-6" width="10" height="100" fill="#8a5a2a"/><rect x="-40" y="-40" width="62" height="38" rx="10" fill="#d8322a"/><rect x="-40" y="-27" width="62" height="8" fill="#f4f1ea"/></g>'
b += '<text x="128" y="120" font-size="22" fill="#ffe14d">★</text><text x="252" y="104" font-size="18" fill="#ffe14d">★</text>'
covers['gopher'] = svg(b, '')

# ---------- Can Slam: a can pyramid under a striped awning ----------
b = ''.join(f'<rect x="{i*40}" y="0" width="40" height="320" fill="{"#7a1a1a" if i % 2 else "#8e2222"}"/>' for i in range(10))
b += ''.join(f'<rect x="{i*40}" y="0" width="40" height="52" fill="{"#f4efe4" if i % 2 else "#d8322a"}"/><circle cx="{i*40+20}" cy="52" r="20" fill="{"#f4efe4" if i % 2 else "#d8322a"}"/>' for i in range(10))
b += '<rect x="40" y="250" width="320" height="14" fill="#6b3f1c"/><rect x="40" y="250" width="320" height="4" fill="#8e5a2c"/>'
for (x, row) in [(-1,0),(0,0),(1,0),(-0.5,1),(0.5,1),(0,2)]:
    cx_, cy_ = 200 + x * 52, 250 - row * 64
    b += f'<rect x="{cx_-24}" y="{cy_-62}" width="48" height="62" fill="url(#can)"/><rect x="{cx_-24}" y="{cy_-48}" width="48" height="30" fill="#d8322a"/><rect x="{cx_-24}" y="{cy_-62}" width="48" height="3" fill="#000" opacity=".25"/>'
b += '<circle cx="300" cy="286" r="22" fill="url(#ball)"/>'
covers['canslam'] = svg(b, '<linearGradient id="can" x1="0" x2="1"><stop offset="0" stop-color="#8d9096"/><stop offset=".35" stop-color="#f2f3f5"/><stop offset="1" stop-color="#7a7d84"/></linearGradient><radialGradient id="ball" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#fff"/><stop offset=".55" stop-color="#e8e2d2"/><stop offset="1" stop-color="#9a9384"/></radialGradient>')

for k, v in covers.items():
    with open(os.path.join(OUT, f'cover-{k}.svg'), 'w') as f: f.write(v)
print('wrote', ', '.join(covers))
