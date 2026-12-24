"""Writes src/features/design/glyphs.json: the letter shapes the hanger designer draws with, so the preview and the
print PDF are the same drawing and the PDF needs no font on the printer's side. Run by hand when a face changes:
  pip install fonttools brotli uharfbuzz && python3 scripts/hanger-glyphs.py <anton woff2> <dm serif display woff2>
The faces are under the SIL Open Font License; their licences are in src/fonts."""
import io, json, os, sys
import uharfbuzz as hb
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont

root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
CHARS = [chr(c) for c in range(0x20, 0x7F)] + list('ÀÂÄÇÈÉÊËÎÏÔÖÙÛÜàâäçèéêëîïôöùûüñÑ°½¼¢£€®©™·•‘’“”…×')
FACES = {
    'text': (os.path.join(root, 'src/fonts/inter-latin-wght-normal.woff2'), {'wght': 500}),
    'strong': (os.path.join(root, 'src/fonts/inter-latin-wght-normal.woff2'), {'wght': 700}),
    'modern': (os.path.join(root, 'src/fonts/plus-jakarta-sans-latin-wght-normal.woff2'), {'wght': 800}),
    'poster': (sys.argv[1], None),
    'classic': (sys.argv[2], None),
}
out = {}
for name, (path, axes) in FACES.items():
    font = TTFont(path)
    if axes: font = instantiateVariableFont(font, axes)
    font.flavor = None
    buf = io.BytesIO(); font.save(buf)
    upm = font['head'].unitsPerEm; k = 1000 / upm
    cmap, gs = font.getBestCmap(), font.getGlyphSet()
    glyphs = {}
    for ch in CHARS:
        g = cmap.get(ord(ch))
        if not g: continue
        pen = SVGPathPen(gs, ntos=lambda v: str(round(v)))
        gs[g].draw(TransformPen(pen, (k, 0, 0, -k, 0, 0)))
        glyphs[ch] = [round(gs[g].width * k), pen.getCommands()]
    hbf = hb.Font(hb.Face(buf.getvalue()))
    def width(s):
        b = hb.Buffer(); b.add_str(s); b.guess_segment_properties(); hb.shape(hbf, b, {'liga': False, 'clig': False, 'calt': False})
        return sum(p.x_advance for p in b.glyph_positions) * k
    pairs = [c for c in glyphs if 0x21 <= ord(c) <= 0x7E]
    solo = {c: width(c) for c in pairs}
    kern = {}
    for a in pairs:
        for b in pairs:
            d = round(width(a + b) - solo[a] - solo[b])
            if abs(d) >= 12: kern[a + b] = d
    out[name] = {'cap': round(font['OS/2'].sCapHeight * k), 'glyphs': glyphs, 'kern': kern}
    print(name, len(glyphs), 'glyphs', len(kern), 'pairs')
with open(os.path.join(root, 'src/features/design/glyphs.json'), 'w', encoding='utf8') as f:
    json.dump(out, f, ensure_ascii=False, separators=(',', ':'))
