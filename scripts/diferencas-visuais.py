"""Depois de uma falha de regressão visual no CI: para cada imagem de diferença
do Playwright (*-diff.png), escreve no log a área com pixels diferentes e um
recorte pequeno (base64) da captura atual e da esperada nessa área."""
import base64, glob, io, os
from PIL import Image

for diff in sorted(glob.glob('test-results/**/*-diff.png', recursive=True)):
    img = Image.open(diff).convert('RGB')
    # o Playwright pinta de vermelho os pixels diferentes
    px = img.load()
    w, h = img.size
    xs, ys = [], []
    for y in range(0, h, 2):
        for x in range(0, w, 2):
            r, g, b = px[x, y]
            if r > 200 and g < 80 and b < 80:
                xs.append(x); ys.append(y)
    if not xs:
        continue
    caixa = (max(min(xs) - 10, 0), max(min(ys) - 10, 0), min(max(xs) + 10, w), min(max(ys) + 10, h))
    print(f'::warning::{diff}: pixels diferentes em x={caixa[0]}..{caixa[2]}, y={caixa[1]}..{caixa[3]} (imagem {w}x{h})')
    for tipo in ('actual', 'expected'):
        arq = diff.replace('-diff.png', f'-{tipo}.png')
        if not os.path.exists(arq):
            continue
        recorte = Image.open(arq).convert('RGB').crop(caixa)
        recorte.thumbnail((360, 360))
        buf = io.BytesIO()
        recorte.save(buf, 'PNG', optimize=True)
        print(f'{tipo} {recorte.size}: data:image/png;base64,{base64.b64encode(buf.getvalue()).decode()}')
