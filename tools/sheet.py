# python3 tools/sheet.py out.png cols width file...  (contact sheet for looking at captures)
import sys
from PIL import Image
out, cols, w = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]); im = [Image.open(f).convert('RGB') for f in sys.argv[4:]]
im = [i.resize((w, i.height * w // i.width), Image.LANCZOS) for i in im]; h = max(i.height for i in im); rows = -(-len(im) // cols)
c = Image.new('RGB', (cols * (w + 6), rows * (h + 6)), (70, 0, 70))
for k, i in enumerate(im): c.paste(i, (k % cols * (w + 6), k // cols * (h + 6)))
c.save(out)
