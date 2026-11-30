"""
Document font (견적서·계약서, /d/[token] and its PDF) = full Paperlogy, split in two:
  paperlogy-doc-<w>.woff2        every glyph except CJK ideographs (all 11,172 Hangul syllables,
                                 Latin, symbols) — loaded on every document page
  paperlogy-doc-<w>-hanja.woff2  CJK ideographs only, picked up via unicode-range when a document
                                 actually contains 한자

Usage: python scripts/subset-doc-font.py <dir with the official Paperlogy-*.ttf v1.001>
Source: github.com/Freesentation/paperlogy (SIL OFL 1.1, see public/fonts/paperlogy/OFL.txt).
"""
import sys
from pathlib import Path
from fontTools import subset
from fontTools.ttLib import TTFont

src = Path(sys.argv[1])
out = Path(__file__).resolve().parent.parent / "public" / "fonts" / "paperlogy" / "doc"
out.mkdir(parents=True, exist_ok=True)

cmap = TTFont(src / "Paperlogy-4Regular.ttf").getBestCmap()
hanja = [c for c in cmap if 0x4E00 <= c <= 0x9FFF or 0xF900 <= c <= 0xFAFF]
main = [c for c in cmap if c not in set(hanja)]

for weight, num in [("4Regular", 400), ("6SemiBold", 600), ("8ExtraBold", 800)]:
    for suffix, codepoints in [("", main), ("-hanja", hanja)]:
        o = subset.Options()
        o.flavor = "woff2"
        o.layout_features = ["*"]
        o.name_IDs = ["*"]
        o.name_languages = ["*"]
        o.notdef_outline = True
        o.hinting = False
        font = subset.load_font(str(src / f"Paperlogy-{weight}.ttf"), o)
        s = subset.Subsetter(o)
        s.populate(unicodes=codepoints)
        s.subset(font)
        subset.save_font(font, str(out / f"paperlogy-doc-{num}{suffix}.woff2"), o)
        print(f"paperlogy-doc-{num}{suffix}.woff2")
