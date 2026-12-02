"""Folha de quadros lado a lado (protótipo, antes, depois) a partir das pastas de quadros.

  python3 scripts/folha-quadros.py <saida.png> <ms_por_coluna> <colunas> <largura> <altura> <rotulo>=<pasta>[:pulo] ...

Cada linha começa no primeiro quadro com movimento depois de <pulo> quadros (24 por segundo).
"""
import glob, sys
from PIL import Image, ImageChops, ImageDraw

saida, ms, cols, w, h = sys.argv[1], float(sys.argv[2]), int(sys.argv[3]), int(sys.argv[4]), int(sys.argv[5])
linhas = []
for arg in sys.argv[6:]:
    rot, resto = arg.split('=', 1)
    pasta, _, pulo = resto.partition(':')
    fs = sorted(glob.glob(f'{pasta}/*.png'))
    ini = int(pulo or 0)
    for i in range(max(1, ini), len(fs)):
        a = Image.open(fs[i - 1]).convert('L').resize((160, 90)); b = Image.open(fs[i]).convert('L').resize((160, 90))
        if sum(ImageChops.difference(a, b).histogram()[10:]) > 30:
            ini = i - 1
            break
    passo = max(1, round(ms / (1000 / 24)))
    linhas.append((rot, [Image.open(fs[min(len(fs) - 1, ini + k * passo)]).convert('RGB').resize((w, h)) for k in range(cols)]))
img = Image.new('RGB', (90 + w * cols, 18 + (h + 18) * len(linhas)), 'white')
d = ImageDraw.Draw(img)
for k in range(cols):
    d.text((90 + k * w + 3, 2), f'{int(k * ms)} ms', fill='black')
for r, (rot, ims) in enumerate(linhas):
    y = 18 + r * (h + 18)
    d.text((4, y + h // 2), rot, fill='black')
    for k, im in enumerate(ims):
        img.paste(im, (90 + k * w, y))
img.save(saida)
