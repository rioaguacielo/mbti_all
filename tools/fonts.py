# 손글씨 글꼴을 앱에 실제로 쓰는 글자만 남겨 작게 만들어요 (dist/fonts/hand.css)
import re, os, sys, glob
from fontTools import subset
from fontTools.ttLib import TTFont

root = sys.argv[1] if len(sys.argv) > 1 else "."
out = sys.argv[2] if len(sys.argv) > 2 else os.path.join(root, "dist/fonts")
os.makedirs(out, exist_ok=True)
corpus = set(chr(c) for c in range(0x20, 0x7f))
for f in ["index.html", "square.html", "data.js", "app.js", "square.js", "share.js", "gate.js"]:
    corpus |= set(open(os.path.join(root, f), encoding="utf-8").read())
corpus = {c for c in corpus if ord(c) >= 0x20}
cps = {ord(c) for c in corpus}

FAMS = [("Gaegu", "gaegu", ["400", "700"]), ("Nanum Pen Script", "nanum-pen-script", ["400"])]
css = []
for fam, pkg, weights in FAMS:
    for w in weights:
        files = sorted(glob.glob(os.path.join("/home/claude/mbti_all", f"node_modules/@fontsource/{pkg}/files/{pkg}-*-{w}-normal.woff2")))
        for fp in files:
            f = TTFont(fp)
            have = set(f.getBestCmap().keys())
            need = sorted(have & cps)
            if not need: continue
            opts = subset.Options(); opts.flavor = "woff2"; opts.layout_features = ["*"]
            s = subset.Subsetter(opts); s.populate(unicodes=need); s.subset(f)
            name = os.path.basename(fp)
            f.flavor = "woff2"; f.save(os.path.join(out, name))
            rng = ",".join("U+%04x" % c for c in need)
            css.append(f"@font-face{{font-family:'{fam}';font-weight:{w};font-display:swap;src:url(./{name}) format('woff2');unicode-range:{rng}}}")
open(os.path.join(out, "hand.css"), "w").write("\n".join(css))
tot = sum(os.path.getsize(os.path.join(out, x)) for x in os.listdir(out))
print("fonts", len(css), "files", tot // 1024, "KB")
