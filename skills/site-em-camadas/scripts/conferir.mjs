#!/usr/bin/env node
// Fotografa o site em cinco telas e aponta o que está errado. Rodar na pasta do projeto: node conferir.mjs [--so celular]
// Telas: monitor, computador, notebook, tablet, celular. Com várias cenas leva uns minutos.
// Sai em conferencia/: uma folha por tela (cada linha é uma cena: chegando, começo, meio, fim) e a lista de problemas no terminal.
import { createServer } from "node:http";
import { createReadStream, existsSync, mkdirSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { extname, join, normalize, resolve } from "node:path";

const req = createRequire(resolve("package.json"));
let sharp, chromium;
try { sharp = req("sharp"); ({ chromium } = req("playwright-core")); }
catch { console.error("Falta instalar as peças do projeto. Rode nesta pasta: npm install -D sharp playwright-core"); process.exit(1); }
const SITE = resolve("site"), SAIDA = resolve("conferencia"), so = process.argv.includes("--so") ? process.argv[process.argv.indexOf("--so") + 1] : null;
if (!existsSync(join(SITE, "index.html"))) { console.error("Não achei site/index.html nesta pasta."); process.exit(1); }
const MIME = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".webp": "image/webp", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
const servidor = createServer((q, r) => {
  let a = normalize(join(SITE, decodeURIComponent(new URL(q.url, "http://x").pathname)));
  if (!a.startsWith(SITE)) return r.writeHead(403).end();
  if (existsSync(a) && statSync(a).isDirectory()) a = join(a, "index.html");
  if (!existsSync(a)) return r.writeHead(404).end();
  r.writeHead(200, { "Content-Type": MIME[extname(a)] ?? "application/octet-stream", "Content-Length": statSync(a).size }); createReadStream(a).pipe(r);
});
await new Promise((ok) => servidor.listen(0, "127.0.0.1", ok));
const url = `http://127.0.0.1:${servidor.address().port}/?foto`;

let nav;
for (const channel of ["chrome", "msedge", undefined]) { try { nav = await chromium.launch({ channel, headless: true, args: ["--enable-gpu", "--ignore-gpu-blocklist"] }); break; } catch {} }
if (!nav) { console.error("Não achei Chrome nem Edge neste computador."); process.exit(1); }
mkdirSync(SAIDA, { recursive: true });

const lum = (r, g, b) => { const f = (v) => ((v /= 255) <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * f(r) + .7152 * f(g) + .0722 * f(b); };
const razao = (a, b) => (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
const problemas = new Map();
const nota = (chave, texto) => problemas.has(chave) || problemas.set(chave, texto);

async function conferirTela([tela, w, h]) {
  const p = await nav.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1, hasTouch: w < 900, isMobile: w < 900 });
  p.on("pageerror", (e) => nota(String(e), `erro de código: ${e.message}`));
  p.on("console", (m) => m.type() === "error" && m.text().includes("camadas.js") && nota(m.text(), m.text()));
  p.on("response", (r) => r.status() >= 400 && !r.url().endsWith("favicon.ico") && nota(r.url(), `arquivo faltando: ${new URL(r.url()).pathname}`));
  await p.goto(url, { waitUntil: "load" });
  await p.evaluate(() => document.fonts.ready);
  const pontos = await p.evaluate(() => window.camadas?.momentos() ?? []);
  if (!pontos.length) nota("motor", "nenhuma cena encontrada: falta o camadas.js na página, ou as seções não têm class=\"cena\"");
  const fotos = [];
  const fotografar = async (cena, fase, y) => {
    await p.evaluate((y) => scrollTo(0, y), y);
    await p.waitForTimeout(160);
    await p.evaluate(() => Promise.all([...document.images].filter((i) => i.getBoundingClientRect().bottom > 0 && i.getBoundingClientRect().top < innerHeight).map((i) => i.complete || new Promise((ok) => { i.onload = i.onerror = ok; setTimeout(ok, 4000); }))));
    for (let i = 0; i < 100 && await p.evaluate(() => window.camadas?.carregando()); i++) await p.waitForTimeout(100); // as fotos das camadas
    await p.waitForTimeout(200);
    // animação do site parada sempre no mesmo ponto, para o resultado não mudar de uma rodada para a outra
    await p.evaluate(() => document.getAnimations().forEach((a) => { const t = a.effect?.getComputedTiming(); if (!t) return; if (t.iterations === Infinity) { a.pause(); a.currentTime = (t.delay || 0) + t.duration * .4; } else a.finish(); }));
    const foto = await p.screenshot(); fotos.push(foto);
    if (fase === "chegando") return;
    // contraste: cada texto contra o que está de fato atrás dele
    const textos = await p.evaluate(() => {
      const fora = (e) => { for (let n = e, o = 1; n; n = n.parentElement) { const s = getComputedStyle(n); o *= +s.opacity; if (s.visibility === "hidden" || o < .9) return true; } return false; };
      // na parte comum da página, o texto passa por baixo do topo fixo enquanto rola: ali não é para ler
      const barras = [...document.querySelectorAll("body *")].filter((e) => getComputedStyle(e).position === "fixed" && e.offsetHeight < innerHeight * .25);
      const tapado = (e, b) => !e.closest(".sobre") && barras.some((f) => { if (f.contains(e)) return false; const r = f.getBoundingClientRect(), y = b.top + b.height / 2; return r.top < innerHeight / 2 ? y < r.bottom + r.height * .7 : y > r.top - r.height * .7; });
      return [...document.querySelectorAll("h1,h2,h3,p,a,button,li,b,span,label")].filter((e) => [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && !fora(e) && !e.closest("dialog:not([open])") && !e.closest(".gigante,.camadas-nomes")).map((e) => {
        const r = document.createRange(); r.selectNodeContents(e); const b = r.getBoundingClientRect(), s = getComputedStyle(e);
        return { t: e.textContent.trim().slice(0, 40), cor: s.color.match(/[\d.]+/g).map(Number), px: parseFloat(s.fontSize), peso: +s.fontWeight, cena: e.closest(".sobre")?.closest(".cena")?.id, caixa: ((c) => /, 0\)$|transparent/.test(s.backgroundColor) ? null : [c.left - 12, c.top - 12, c.width + 24, c.height + 24])(e.getBoundingClientRect()), x: b.left, y: b.top, w: b.width, h: b.height, tapado: tapado(e, b) };
      }).filter((b) => !b.tapado && b.w > 2 && b.y + b.h > 0 && b.y < innerHeight);
    });
    for (const t of textos) if ((t.x < -1 || t.x + t.w > w + 1)) nota(`corta ${tela} ${t.t}`, `${tela}, ${cena}: "${t.t}" passa da borda da tela`);
    // título gigante: nenhum texto da cena pode cair em cima das letras
    if (fase === "começo") for (const [tx, ty, tw, th] of await p.evaluate((c) => window.camadas?.titulos?.(c) ?? [], cena)) for (const t of textos.filter((t) => t.cena === cena)) {
      const [x, y, l, a] = t.caixa ?? [t.x, t.y, t.w, t.h], lx = Math.min(x + l, tx + tw) - Math.max(x, tx), ly = Math.min(y + a, ty + th) - Math.max(y, ty);
      if (lx > 4 && ly > Math.min(a, th) * .12) nota(`titulo ${tela} ${t.t}`, `${tela}, ${cena}: "${t.t}" cai em cima do título gigante; mude um dos dois de lugar`);
    }
    // e ele próprio precisa aparecer: comparo a foto com e sem o título, só onde a letra está
    if (fase === "começo" && await p.evaluate((c) => window.camadas?.esconderTitulo && window.camadas.titulos(c).length > 0, cena)) {
      await p.evaluate(() => window.camadas.esconderTitulo(true)); await p.waitForTimeout(200); const sem = await p.screenshot(); await p.evaluate(() => window.camadas.esconderTitulo(false)); await p.waitForTimeout(120);
      const [a, b] = await Promise.all([foto, sem].map((f) => sharp(f).removeAlpha().raw().toBuffer())), v = [];
      for (let i = 0; i < a.length; i += 9) if (Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]) > 6) v.push(razao(lum(a[i], a[i + 1], a[i + 2]), lum(b[i], b[i + 1], b[i + 2])));
      v.sort((x, y) => x - y); const r = v[v.length >> 1];
      if (v.length > 300 && r < 1.5) nota(`some ${tela} ${cena}`, `${tela}, ${cena}: o título gigante quase some no fundo, contraste ${r.toFixed(1)}; troque a cor dele ou a altura`);
      if (process.env.VER) console.log(tela, cena, "título", r?.toFixed(2), v.length);
    }
    // clique: o que está por cima do meio de cada botão e link é ele mesmo?
    for (const x of await p.evaluate(() => [...document.querySelectorAll("a[href],button,input,select,textarea")].filter((e) => !e.disabled && !e.closest("dialog:not([open])")).flatMap((e) => {
      const b = e.getClientRects()[0] ?? e.getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2; // link em duas linhas: vale a primeira
      if (b.width < 2 || b.top < 0 || b.bottom > innerHeight || x < 0 || x > innerWidth) return [];
      for (let n = e, o = 1; n; n = n.parentElement) { const s = getComputedStyle(n); o *= +s.opacity; if (s.visibility === "hidden" || o < .9) return []; }
      const q = document.elementFromPoint(x, y); if (!q || e.contains(q) || q.contains(e) && q.tagName === "LABEL" || [...(e.labels ?? [])].some((l) => l.contains(q))) return [];
      if (q.closest("header,nav") && !e.closest("header,nav")) return []; // só passando por baixo do topo
      return [{ t: (e.textContent.trim() || e.getAttribute("aria-label") || e.name || e.tagName).slice(0, 40), q: q.id ? `#${q.id}` : q.className?.toString().split(" ")[0] ? `.${q.className.toString().split(" ")[0]}` : q.tagName.toLowerCase() }];
    }))) nota(`clique ${tela} ${x.t}`, `${tela}, ${cena} (${fase}): "${x.t}" não recebe o clique, porque ${x.q} está na frente`);
    const tag = await p.addStyleTag({ content: "*{color:transparent!important;text-shadow:none!important;transition:none!important}" });
    const { data, info } = await sharp(await p.screenshot()).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    await tag.evaluate((e) => e.remove());
    for (const t of textos) {
      const x0 = Math.max(0, Math.floor(t.x)), x1 = Math.min(info.width, Math.ceil(t.x + t.w)), y0 = Math.max(0, Math.floor(t.y)), y1 = Math.min(info.height, Math.ceil(t.y + t.h));
      const c = lum(...t.cor), v = [];
      for (let y = y0; y < y1; y += 3) for (let x = x0; x < x1; x += 3) { const i = (y * info.width + x) * 3; v.push(razao(c, lum(data[i], data[i + 1], data[i + 2]))); }
      if (v.length < 20) continue;
      v.sort((a, b) => a - b);
      const r = v[Math.floor(v.length * (.12))], min = t.px >= 24 || (t.px >= 18.6 && t.peso >= 700) ? 3 : 4.5;
      if (r < min) nota(`contraste ${tela} ${t.t}`, `${tela}, ${cena} (${fase}): "${t.t}" está difícil de ler, contraste ${r.toFixed(1)} e o mínimo é ${min}`);
    }
  };
  for (const x of pontos) await fotografar(...x);
  // a visão aberta, na cena com mais camadas
  const cheia = await p.evaluate(() => [...document.querySelectorAll(".cena")].sort((a, b) => b.querySelectorAll("[data-foto]").length - a.querySelectorAll("[data-foto]").length)[0]?.id);
  const meio = pontos.find((x) => x[0] === cheia && x[1] === "meio");
  if (meio && await p.$("[data-ver-camadas]")) { await p.evaluate((y) => scrollTo(0, y), meio[2]); await p.waitForTimeout(300); await p.evaluate(() => window.camadas.abrir(true)); await p.waitForTimeout(700); fotos.push(await p.screenshot()); await p.evaluate(() => window.camadas.abrir(false)); await p.waitForTimeout(300); }
  const peso = await p.evaluate(() => performance.getEntries().reduce((s, e) => s + (e.encodedBodySize || 0), 0));
  const L = await p.evaluate(() => [document.documentElement.scrollWidth, innerWidth]);
  if (L[0] > L[1] + 1) nota(`lado ${tela}`, `${tela}: a página rola para o lado (${L[0]} px numa tela de ${L[1]})`);
  const inteira = await p.evaluate(() => [...document.querySelectorAll("main>section:not(.cena),body>footer")].flatMap((e) => {
    // seção comprida: uma foto por tela, até oito
    const b = e.getBoundingClientRect(), n = Math.min(8, Math.max(1, Math.ceil((b.height - innerHeight * .15) / (innerHeight * .85))));
    return Array.from({ length: n }, (_, i) => [e.id || e.tagName.toLowerCase(), b.top + scrollY + i * innerHeight * .85]);
  }));
  for (const [id, y] of inteira) await fotografar(id, "seção", y);
  const W = tela === "celular" ? 240 : tela === "tablet" ? 320 : 470, Hf = Math.round((W * h) / w), lin = Math.ceil(fotos.length / 4);
  await sharp({ create: { width: 4 * (W + 8), height: lin * (Hf + 8), channels: 3, background: "#777" } })
    .composite(await Promise.all(fotos.map(async (f, i) => ({ input: await sharp(f).resize(W, Hf).toBuffer(), left: (i % 4) * (W + 8), top: Math.floor(i / 4) * (Hf + 8) })))).jpeg({ quality: 86 }).toFile(join(SAIDA, `${tela}.jpg`));
  console.log(`${tela}: ${fotos.length} fotos em conferencia/${tela}.jpg, página com ${(peso / 1048576).toFixed(1)} MB`);
  if (peso > 6 * 1048576) nota(`peso ${tela}`, `${tela}: a página baixa ${(peso / 1048576).toFixed(1)} MB; tente ficar abaixo de 6`);
  await p.close();
}
const telas = [["monitor", 1920, 950], ["celular", 390, 760], ["computador", 1440, 900], ["tablet", 820, 1180], ["notebook", 1366, 650]].filter((x) => !so || so === x[0]);
for (const x of telas) await conferirTela(x); // uma tela por vez: em paralelo, site pesado trava a placa de vídeo
await nav.close(); servidor.close();
console.log(problemas.size ? `\n${problemas.size} problema(s):\n` + [...problemas.values()].map((x) => "- " + x).join("\n") : "\nNenhum problema encontrado pela máquina. Agora olhe as folhas.");
process.exitCode = problemas.size ? 2 : 0;
