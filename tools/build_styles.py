#!/usr/bin/env python3
"""Stage 8a: reads the "Kabati Looking For sketches" canvas files (a folder of .html files saved from the
design canvas) and writes tools/data/styles.json: the type lists, the detail rows and every drawing.
Run only when the sketches change:  python3 -I tools/build_styles.py <folder with the canvas .html files>
The sketch files are data only: nothing in them is run."""
import re, sys, json, glob, os, html

src = sys.argv[1]
out = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'data', 'styles.json')
files = {}
for f in glob.glob(os.path.join(src, '*.html')):
    t = open(f, encoding='utf-8').read()
    m = re.search(r'<title>([^<]*)', t)
    files[html.unescape(m.group(1))] = t

def txt(x): return re.sub(r'\s+', ' ', html.unescape(re.sub(r'<[^>]+>', ' ', x))).strip()

def walk(title):
    """[(h2, h3, [(label, hint, viewbox_h, svg_inner)])] in page order."""
    t = files[title]; h2 = h3 = ''; rows = []
    for m in re.finditer(r'<(h2|h3)[^>]*>(.*?)</\1>|<button[^>]*>(.*?)</button>', t, re.S):
        if m.group(1) == 'h2': h2 = txt(re.sub(r'<span.*?</span>', '', m.group(2), flags=re.S)); h3 = ''; rows.append([h2, h3, []])
        elif m.group(1) == 'h3': h3 = txt(m.group(2)); rows.append([h2, h3, []])
        else:
            b = m.group(3); sv = re.search(r'<svg[^>]*viewBox="0 0 (\d+) (\d+)"[^>]*>(.*?)</svg>', b, re.S)
            if not sv or not rows: continue
            spans = [txt(x) for x in re.findall(r'<span[^>]*>(.*?)</span>', re.sub(r'<svg.*?</svg>', '', b, flags=re.S), re.S)]
            spans = [x.replace('✓', '').strip() for x in spans if x.strip()]
            inner = re.sub(r'\s+', ' ', sv.group(3)).replace(' fill="#FFFFFF"', '').strip()
            rows[-1][2].append((spans[0], spans[1] if len(spans) > 1 else '', int(sv.group(2)), inner))
    return [r for r in rows if r[2]]

DRAW = {}  # drawing text -> id
def draw(h, inner):
    k = (h, inner)
    if k not in DRAW: DRAW[k] = len(DRAW)
    return DRAW[k]
def key(label): return re.sub(r'[^a-z0-9]+', '_', label.lower()).strip('_')[:20]

def row(title, h2, h3, rk, label=None, prefix=''):
    for a, b, opts in walk(title):
        if a == h2 and b == h3:
            return [rk, label or (h3 or h2), [[key(prefix + o[0]), o[0], draw(o[2], o[3])] + ([o[1]] if o[1] else []) for o in opts]]
    raise SystemExit('row not found: %s / %s / %s' % (title, h2, h3))
def merge(rk, label, *rows):
    opts = []
    for r in rows: opts += r[2]
    return [rk, label, opts]

WT, MT = "Women's tops, shirts and knitwear", "Men's T-shirts, shirts and knitwear"
WB, WS = "Women's trousers and jeans details", "Women's skirts and shorts"
WO, WJ = "Women's jumpsuits, playsuits and two-pieces", "Women's jackets, coats and activewear"
MB, MO = "Men's trousers, jeans and shorts", "Men's jackets, suits and activewear"
SW, SH, LO, SL, HB, BS = 'Swimwear for women and men', 'Shoes for women and men', 'Local wear for women and men', 'Sleepwear and lingerie', 'Hats and bags', 'Belts and scarves'
DR = "Women's dress details"
hat = [row(HB, 'Hats', 'Style', 'style')]
bag = [row(HB, 'Bags', 'Style', 'style'), row(HB, 'Bags', 'Size', 'bsize', 'Size')]
belt = [merge('style', 'Style', row(BS, 'Belts', 'Style', 'style', prefix='belt '), row(BS, 'Scarves', 'Style', 'style'))]
wleg = [row(WB, 'Leg', '', 'leg'), row(WB, 'Rise', '', 'rise')]
mleg = [row(MB, 'Trousers & jeans', 'Leg', 'leg')]
ROWS = {
 'w': {
  'dress': [row(DR, 'Shape', '', 'shape'), row(DR, 'Length', '', 'length'), row(DR, 'Sleeves', '', 'sleeves')],
  'top': [row(WT, 'Tops', 'Style', 'style'), row(WT, 'Tops', 'Fit', 'fit'), row(WT, 'Tops', 'Sleeves', 'sleeves')],
  'shirt': [row(WT, 'Shirts & blouses', 'Style', 'style'), row(WT, 'Shirts & blouses', 'Sleeves', 'sleeves')],
  'knit': [row(WT, 'Knitwear & sweatshirts', 'Style', 'style'), row(WT, 'Knitwear & sweatshirts', 'Length', 'length')],
  'skirt': [row(WS, 'Skirts', 'Shape', 'shape'), row(WS, 'Skirts', 'Length', 'length')],
  'shorts': [row(WS, 'Shorts', 'Style', 'style'), row(WS, 'Shorts', 'Length', 'length')],
  'trousers': wleg, 'jeans': wleg,
  'jumpsuit': [row(WO, 'Jumpsuits & playsuits', 'Kind', 'kind'), row(WO, 'Jumpsuits & playsuits', 'Leg', 'leg'), row(WO, 'Jumpsuits & playsuits', 'Top', 'sleeves', 'Top')],
  'twopiece': [row(WO, 'Two-pieces (sets)', 'Top', 'top'), row(WO, 'Two-pieces (sets)', 'Bottom', 'bottom')],
  'jacket': [row(WJ, 'Jackets & coats', 'Style', 'style'), row(WJ, 'Jackets & coats', 'Length', 'length')],
  'active': [row(WJ, 'Activewear', 'Piece', 'style', 'Piece')],
  'swim': [row(SW, 'Women', 'Style', 'style')], 'shoes': [row(SH, 'Women', 'Style', 'style')], 'local': [row(LO, 'Women', 'Style', 'style')],
  'sleep': [merge('style', 'Style', row(SL, 'Women', 'Sleepwear', 'style'), row(SL, 'Women', 'Lingerie', 'style'))],
  'hat': hat, 'bag': bag, 'belt': belt,
 },
 'm': {
  'top': [row(MT, 'T-shirts', 'Style', 'style'), row(MT, 'T-shirts', 'Fit', 'fit'), row(MT, 'T-shirts', 'Sleeves', 'sleeves')],
  'shirt': [row(MT, 'Shirts', 'Collar', 'collar'), row(MT, 'Shirts', 'Fit', 'fit'), row(MT, 'Shirts', 'Sleeves', 'sleeves')],
  'knit': [row(MT, 'Knitwear & sweatshirts', 'Style', 'style')],
  'trousers': mleg, 'jeans': mleg,
  'shorts': [row(MB, 'Shorts', 'Style', 'style'), row(MB, 'Shorts', 'Length', 'length')],
  'jacket': [row(MO, 'Jackets', 'Style', 'style')],
  'suit': [row(MO, 'Suits', 'Piece', 'style', 'Piece'), row(MO, 'Suits', 'Fit', 'fit')],
  'active': [row(MO, 'Activewear', 'Piece', 'style', 'Piece')],
  'swim': [row(SW, 'Men', 'Style', 'style')], 'shoes': [row(SH, 'Men', 'Style', 'style')], 'local': [row(LO, 'Men', 'Style', 'style')],
  'sleep': [row(SL, 'Men', 'Sleep & underwear', 'style', 'Style')],
  'hat': hat, 'bag': bag, 'belt': belt,
 },
}
# The type grids, in the sketch's order.
WK = ['dress', 'top', 'shirt', 'knit', 'skirt', 'shorts', 'trousers', 'jeans', 'jumpsuit', 'twopiece', 'jacket', 'active', 'swim', 'shoes', 'local', 'sleep', 'hat', 'bag', 'belt']
MK = ['top', 'shirt', 'knit', 'trousers', 'jeans', 'shorts', 'jacket', 'suit', 'active', 'swim', 'shoes', 'local', 'sleep', 'hat', 'bag', 'belt']
grid = {r[0]: r[2] for r in walk('Shopping for and type grids')}
def types(h2, keys):
    opts = grid[h2]
    if len(opts) != len(keys): raise SystemExit('type grid changed: ' + h2)
    return [[k, o[0], draw(o[2], o[3])] for k, o in zip(keys, opts)]
TYPES = {'w': types('Step 2: Women', WK), 'm': types('Step 2: Men', MK)}

# More details: pattern swatches (drawn), fabric and stretch chips, colour dots.
md = files['More details: pattern, fabric, stretch, colour']
def sect(name):
    i = md.index('>%s</h2>' % name); j = md.find('<section', i); return md[i:j if j > 0 else len(md)]
pattern = []
for m in re.finditer(r'<svg[^>]*>.*?<g clip-path="[^"]*">(.*?)</g>.*?</svg>\s*<span[^>]*>(.*?)</span>', sect('Pattern'), re.S):
    pattern.append([key(txt(m.group(2)).split('/')[0]), txt(m.group(2)), re.sub(r'\s+', ' ', m.group(1)).strip()])
def chips(name):
    return [x for x in [txt(c) for c in re.findall(r'<(?:span|button)[^>]*border-radius: 999px[^>]*>(.*?)</(?:span|button)>', sect(name), re.S)] if x and x.lower() != 'any']
fabric = [[key(x.split('/')[0]), x] for x in chips('Fabric')]
stretch = [[key(x), x] for x in chips('Stretch')]
colour = []
for m in re.finditer(r'<span[^>]*?background: ([^;"]+)[^>]*></span>\s*<span[^>]*>(.*?)</span>', sect('Colour'), re.S):
    colour.append([key(txt(m.group(2))), txt(m.group(2)), m.group(1).strip()])

draws = [None] * len(DRAW)
for (h, inner), n in DRAW.items(): draws[n] = [h, inner]
data = {'types': TYPES, 'rows': ROWS, 'draw': draws, 'pattern': pattern, 'fabric': fabric, 'stretch': stretch, 'colour': colour}
json.dump(data, open(out, 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
print('styles.json', os.path.getsize(out), 'bytes;', len(draws), 'drawings;', {g: len(v) for g, v in TYPES.items()}, 'types;',
      len(pattern), 'patterns', len(fabric), 'fabrics', len(stretch), 'stretch', len(colour), 'colours')
