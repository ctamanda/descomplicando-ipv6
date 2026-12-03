/**
 * Grava as animações do livro e mede cada quadro (lista de defeitos do CLAUDE.md).
 *
 *   node scripts/gravar-animacoes.mjs <pasta> [lento] [casos separados por vírgula]
 *
 * Casos: computador-abrir, computador-fechar, celular-abrir, celular-continuar, celular-tema, celular-fechar
 * (computador 1366 x 768, Chromium; celular: iPhone 13, 390 x 844, no WebKit se estiver instalado), nos temas claro e escuro.
 * "lento": CPU 4x mais lenta, sem vídeo (teste completo: fluidez e tarefas longas).
 *
 * Saída em capturas/<pasta>/: <caso>-<tema>.webm, quadros-<caso>-<tema>/ (24 por
 * segundo) e medidas.json. Para cada animação, quadro a quadro (requestAnimationFrame):
 *   - o livro (folhas, páginas, capa) inteiro dentro da tela;
 *   - salto: posição ou tamanho do livro mudando mais de 8% entre quadros seguidos;
 *   - quadro vazio: a cena existe, mas sem livro à vista;
 *   - proporção e tamanho do livro (altura de cada página e da tela);
 *   - quadros por segundo e tarefas longas (acima de 50 ms);
 *   - nos vídeos: clarão branco no tema escuro, e o salto entre o último quadro
 *     da animação e o primeiro da tela seguinte.
 * Chromium da máquina: PW_CHROMIUM=/caminho/do/chrome; Playwright com ffmpeg: PW_VIDEO=/caminho/playwright/index.mjs
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
const { chromium, devices, webkit } = await import(process.env.PW_VIDEO || 'playwright');

const [, , pasta = 'agora', modo = '', lista = ''] = process.argv;
const LENTO = modo === 'lento';
const BASE = process.env.BASE_URL || 'http://localhost:4321/descomplicando-ipv6/';
const dir = `capturas/${pasta}`;
mkdirSync(dir, { recursive: true });

const pronto = (p) => p.waitForFunction(() => document.querySelector('[data-livro]')?.dataset.pronto === 'true' && !document.querySelector('.abrindo'), null, { timeout: 30000 });
const naCapa = (p) => p.waitForFunction(() => location.pathname.endsWith('/descomplicando-ipv6/') && !document.querySelector('.abrindo'), null, { timeout: 15000 });

/** Sonda no navegador: mede cada quadro enquanto existir uma cena (.abrindo). */
function sonda() {
  const w = window;
  w.__medidas = { quadros: [], longas: [] };
  try {
    new PerformanceObserver((l) => l.getEntries().forEach((e) => w.__medidas.longas.push({ t: e.startTime, d: e.duration }))).observe({ type: 'longtask', buffered: false });
  } catch {}
  const passo = () => {
    const cena = document.querySelector('.abrindo');
    if (cena) {
      const partes = [...cena.querySelectorAll('.abrindo__folha, .celular__base, .fechando__base, .abrindo__moldura, .fechando__papel')].filter((el) => {
        const cs = getComputedStyle(el);
        return cs.visibility !== 'hidden' && Number(cs.opacity) > 0.01;
      });
      // a metade recortada (clip-path) conta só a parte visível, a da direita
      const rs = partes
        .map((el) => {
          const r = el.getBoundingClientRect();
          return el.classList.contains('fechando__base') ? new DOMRect(r.left + r.width / 2, r.top, r.width / 2, r.height) : r;
        })
        .filter((r) => r.width > 1 && r.height > 1);
      const pagina = cena.querySelector('.abrindo__folha');
      const rp = pagina?.getBoundingClientRect();
      const u = rs.length
        ? { x: Math.min(...rs.map((r) => r.left)), y: Math.min(...rs.map((r) => r.top)), r: Math.max(...rs.map((r) => r.right)), b: Math.max(...rs.map((r) => r.bottom)) }
        : null;
      // a página do zoom (celular): quanto texto do leitor aparece nela (0 = página vazia)
      const base = cena.querySelector('.celular__base');
      let textoNaPagina = null;
      if (base) {
        const rb = base.getBoundingClientRect();
        textoNaPagina = [...base.querySelectorAll('.abrindo__copia :is(p, li, h1, h2, h3, .bloco, figure, table, pre)')].filter((el) => {
          const r = el.getBoundingClientRect();
          return r.height > 0 && r.bottom > Math.max(rb.top, 0) && r.top < Math.min(rb.bottom, innerHeight);
        }).length;
      }
      // no zoom final do celular, a página passa a ocupar a tela: aí o livro pode sair dela
      w.__medidas.quadros.push({ textoNaPagina, t: performance.now(), u, vw: innerWidth, vh: innerHeight, folha: rp ? { w: rp.width, h: rp.height } : null, zoom: cena.dataset.fase === 'zoom' });
    }
    requestAnimationFrame(passo);
  };
  requestAnimationFrame(passo);
}

/** Troca de tema: a cada quadro, as cores de várias partes da tela (para achar quadro misturado). */
function sondaTema() {
  const w = window;
  w.__tema = [];
  const partes = ['body', '.cabecalho', '.livro', '.livro .prosa p', '.livro .bloco', '[data-controles]', '.livro h1'];
  const t0 = performance.now();
  const passo = () => {
    w.__tema.push({
      t: performance.now() - t0,
      cores: partes.map((sel) => {
        const el = document.querySelector(sel);
        if (!el) return '';
        const cs = getComputedStyle(el);
        return `${cs.backgroundColor}|${cs.color}`;
      }),
    });
    if (performance.now() - t0 < 4000) requestAnimationFrame(passo);
  };
  requestAnimationFrame(passo);
}

/** Quadros misturados numa troca de tema: partes já no tema novo e outras ainda no antigo (ou no meio). */
function resumirTema(q) {
  if (!q.length) return { quadros: 0 };
  const n = q[0].cores.length;
  const misturados = [];
  // as trocas: o primeiro quadro diferente do anterior até o quadro em que tudo parou de mudar
  for (let i = 1; i < q.length; i++) {
    const antes = q[i - 1].cores;
    const agora = q[i].cores;
    if (antes.every((c, k) => c === agora[k])) continue;
    // nesta mudança, quem mudou e quem ainda vai mudar depois (até o fim desta troca, 1,5 s)
    const fim = q.findIndex((x, j) => j > i && x.t - q[i].t > 1200) ;
    const ultimo = q[(fim < 0 ? q.length : fim) - 1].cores;
    const mudouAgora = [...Array(n).keys()].filter((k) => agora[k] !== antes[k]);
    const aindaVai = [...Array(n).keys()].filter((k) => agora[k] !== ultimo[k]);
    if (mudouAgora.length && aindaVai.length) misturados.push({ t: Math.round(q[i].t), mudou: mudouAgora.length, faltam: aindaVai.length });
  }
  const intervalos = q.slice(1).map((a, i) => a.t - q[i].t);
  return { quadros: q.length, misturados, piorIntervaloMs: Math.round(Math.max(0, ...intervalos)) };
}

/** Resumo das medidas de uma animação. */
function resumir(m) {
  const q = m.quadros;
  if (!q.length) return { quadros: 0 };
  const t0 = q[0].t;
  const t1 = q.at(-1).t;
  const fora = [];
  const saltos = [];
  const vazios = [];
  let maiorAltura = 0;
  for (let i = 0; i < q.length; i++) {
    const a = q[i];
    if (!a.u) {
      vazios.push(Math.round(a.t - t0));
      continue;
    }
    if (!a.zoom && (a.u.x < -1 || a.u.y < -1 || a.u.r > a.vw + 1 || a.u.b > a.vh + 1)) fora.push(Math.round(a.t - t0));
    maiorAltura = Math.max(maiorAltura, (a.u.b - a.u.y) / a.vh);
    const b = q[i - 1];
    if (b?.u) {
      // o salto é medido no que aparece: a caixa do livro recortada pela tela
      const corte = (c) => ({ x: Math.max(0, c.x), y: Math.max(0, c.y), r: Math.min(a.vw, c.r), b: Math.min(a.vh, c.b) });
      const A = corte(a.u);
      const B = corte(b.u);
      const dx = Math.abs(A.x - B.x) / a.vw;
      const dy = Math.abs(A.y - B.y) / a.vh;
      const dw = Math.abs(A.r - A.x - (B.r - B.x)) / a.vw;
      const dh = Math.abs(A.b - A.y - (B.b - B.y)) / a.vh;
      const maior = Math.max(dx, dy, dw, dh);
      // a variação também é medida por quadro de 16,7 ms (60 q/s): num quadro perdido pelo
      // ambiente (mais longo), o livro anda mais sem que a animação tenha um salto
      const por16ms = (maior * 16.7) / Math.max(16.7, a.t - b.t);
      if (maior > 0.08) saltos.push({ t: Math.round(a.t - t0), maior: +maior.toFixed(3), intervaloMs: Math.round(a.t - b.t), por16ms: +por16ms.toFixed(3) });
    }
  }
  const intervalos = q.slice(1).map((a, i) => a.t - q[i].t);
  const longas = m.longas.filter((l) => l.t + l.d >= t0 && l.t <= t1);
  // fim do zoom (celular): quadros em que a página que cresce está sem texto nenhum
  const zoomVazio = q.filter((a) => a.zoom && a.textoNaPagina === 0).map((a) => Math.round(a.t - t0));
  return {
    zoomVazio,
    quadros: q.length,
    duracaoMs: Math.round(t1 - t0),
    fps: +(((q.length - 1) * 1000) / Math.max(1, t1 - t0)).toFixed(1),
    piorIntervaloMs: Math.round(Math.max(0, ...intervalos)),
    tarefasLongas: longas.map((l) => Math.round(l.d)),
    foraDaTela: fora,
    saltos,
    saltosA60qps: saltos.filter((x) => x.por16ms > 0.08).length,
    vazios,
    maiorAlturaDoLivro: +maiorAltura.toFixed(2),
  };
}

const casos = {
  'computador-abrir': ['computador', async (p) => {
    await p.goto(BASE); await p.waitForLoadState('networkidle'); await p.waitForTimeout(800);
    await p.evaluate(sonda);
    await p.locator('.capa__frente').click(); await pronto(p);
  }],
  'computador-fechar': ['computador', async (p) => {
    await p.goto(BASE + 'manual/parte-3/3-5-representacao-e-abreviacao-de-enderecos/'); await pronto(p); await p.waitForTimeout(1500);
    await p.evaluate(sonda);
    await p.locator('.cabecalho .marca').first().click(); await naCapa(p);
  }],
  'celular-abrir': ['celular', async (p) => {
    await p.goto(BASE); await p.waitForLoadState('networkidle'); await p.waitForTimeout(800);
    await p.evaluate(sonda);
    await p.locator('.capa__frente').click(); await pronto(p);
  }],
  // "Continuar de onde parei": a seção rolada até um bloco que surge com fade; a capa abre no mesmo ponto
  'celular-continuar': ['celular', async (p) => {
    await p.goto(BASE + 'manual/parte-1/1-1-o-que-e-uma-rede/'); await pronto(p); await p.waitForTimeout(800);
    await p.evaluate(() => window.scrollTo(0, 1650)); await p.waitForTimeout(1200);
    await p.locator('.cabecalho .marca').first().click(); await naCapa(p); await p.waitForTimeout(1000);
    await p.evaluate(sonda);
    await p.locator('.capa__frente').click(); await pronto(p);
  }],
  // troca de tema no leitor do celular (ida e volta)
  'celular-tema': ['celular', async (p) => {
    await p.goto(BASE + 'manual/parte-1/1-1-o-que-e-uma-rede/'); await pronto(p); await p.waitForTimeout(800);
    await p.evaluate(sondaTema);
    await p.locator('[data-tema]').first().click(); await p.waitForTimeout(1500);
    await p.locator('[data-tema]').first().click(); await p.waitForTimeout(1500);
  }],
  'celular-fechar': ['celular', async (p) => {
    await p.goto(BASE + 'manual/parte-2/2-2-por-que-o-ipv6-surgiu/'); await pronto(p); await p.waitForTimeout(1500);
    await p.evaluate(sonda);
    await p.locator('.cabecalho .marca').first().click(); await naCapa(p);
  }],
};

/** Vídeo: clarão (fração de pixels quase brancos) e o maior salto entre quadros seguidos no fim. */
function analisarVideo(pastaQuadros, escuro) {
  const py = `
import glob, json, sys
from PIL import Image, ImageChops
fs = sorted(glob.glob(sys.argv[1] + '/*.png'))
brancos = []
difs = []
ant = None
for f in fs:
    im = Image.open(f).convert('L').resize((160, 280))
    h = im.histogram()
    brancos.append(sum(h[235:]) / (160 * 280))
    if ant is not None:
        difs.append(sum(ImageChops.difference(ant, im).histogram()[24:]) / (160 * 280))
    ant = im
print(json.dumps({'brancoMax': round(max(brancos), 3), 'difs': [round(d, 3) for d in difs]}))
`;
  const r = JSON.parse(execFileSync('python3', ['-c', py, pastaQuadros]).toString());
  return { claraoBranco: escuro ? r.brancoMax : undefined, diferencasEntreQuadros: r.difs };
}

const executablePath = process.env.PW_CHROMIUM;
const b = await chromium.launch(executablePath ? { executablePath } : {});
// celular: WebKit (o motor do Safari), se estiver instalado; senão, o Chromium simulando o iPhone
let bCelular = b;
let motorCelular = 'chromium';
try {
  bCelular = await webkit.launch();
  motorCelular = 'webkit';
} catch {}
console.log(`celular: ${motorCelular}`);
const resultado = {};
const escolhidos = lista ? lista.split(',') : Object.keys(casos);
for (const tema of ['claro', 'escuro']) {
  for (const nome of escolhidos) {
    const [aparelho, roteiro] = casos[nome];
    const tam = aparelho === 'computador' ? { width: 1366, height: 768 } : { width: 390, height: 664 };
    const opcoes = aparelho === 'computador' ? { viewport: tam } : { ...devices['iPhone 13'], deviceScaleFactor: 1 };
    const tmp = `${dir}/tmp-${nome}-${tema}`;
    // CPU 4x mais lenta: sem gravar vídeo (a gravação pesa e distorceria a medida de fluidez)
    const navegador = aparelho === 'celular' ? bCelular : b;
    const ctx = await navegador.newContext({ ...opcoes, colorScheme: tema === 'claro' ? 'light' : 'dark', ...(LENTO ? {} : { recordVideo: { dir: tmp, size: tam } }) });
    const p = await ctx.newPage();
    const erros = [];
    p.on('pageerror', (e) => erros.push(String(e)));
    p.on('console', (m) => m.type() === 'error' && erros.push(m.text()));
    if (LENTO && navegador === b) {
      const cdp = await ctx.newCDPSession(p);
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    }
    // a sonda sobrevive à troca de página (o roteador troca só o <body>)
    await roteiro(p);
    const medidas = await p.evaluate(() => window.__medidas ?? { quadros: [], longas: [] });
    const trocaDeTema = nome === 'celular-tema' ? resumirTema(await p.evaluate(() => window.__tema ?? [])) : null;
    await p.waitForTimeout(700);
    await ctx.close();
    if (LENTO) {
      resultado[`${nome}-${tema}`] = { ...resumir(medidas), erros };
      const r = resultado[`${nome}-${tema}`];
      console.log(`${nome}-${tema} (CPU 4x): ${r.quadros} quadros, ${r.duracaoMs} ms, ${r.fps} q/s, pior intervalo ${r.piorIntervaloMs} ms, longas [${r.tarefasLongas}], fora da tela ${r.foraDaTela?.length ?? 0}, saltos ${r.saltos?.length ?? 0} (a 60 q/s: ${r.saltosA60qps ?? 0}), erros ${erros.length}`);
      continue;
    }
    const [arq] = readdirSync(tmp);
    const video = `${dir}/${nome}-${tema}.webm`;
    renameSync(`${tmp}/${arq}`, video);
    rmSync(tmp, { recursive: true, force: true });
    const quadros = `${dir}/quadros-${nome}-${tema}`;
    rmSync(quadros, { recursive: true, force: true });
    mkdirSync(quadros, { recursive: true });
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-i', video, '-vf', 'fps=24', `${quadros}/%03d.png`]);
    resultado[`${nome}-${tema}`] = { ...resumir(medidas), ...(trocaDeTema ? { trocaDeTema } : {}), motor: navegador === b ? 'chromium' : motorCelular, video: analisarVideo(quadros, tema === 'escuro'), erros };
    const r = resultado[`${nome}-${tema}`];
    console.log(`${nome}-${tema}: ${r.quadros} quadros, ${r.duracaoMs} ms, ${r.fps} q/s, fora da tela ${r.foraDaTela?.length ?? 0}, saltos ${r.saltos?.length ?? 0} (a 60 q/s: ${r.saltosA60qps ?? 0}), vazios ${r.vazios?.length ?? 0}, altura máx ${r.maiorAlturaDoLivro}, longas [${r.tarefasLongas}], branco ${r.video.claraoBranco ?? '-'}, zoom vazio ${r.zoomVazio?.length ?? 0}${r.trocaDeTema ? `, troca de tema: ${r.trocaDeTema.misturados.length} misturados, pior intervalo ${r.trocaDeTema.piorIntervaloMs} ms` : ''}, ${r.motor}, erros ${erros.length}`);
  }
}
await b.close();
if (bCelular !== b) await bCelular.close();
writeFileSync(`${dir}/medidas.json`, JSON.stringify(resultado, null, 2));
