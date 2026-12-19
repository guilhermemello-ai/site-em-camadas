#!/usr/bin/env node
// Gera a cena, separa em camadas e exporta para o site. Rodar na pasta do projeto.
//
//   node camadas.mjs comecar
//   node camadas.mjs gerar "descrição da cena" --nome capa [--formato 16:9] [--resolucao 2K] [--ref bruto/outra.png]
//   node camadas.mjs separar "o mais longe | o do meio | o da frente" --nome capa
//   node camadas.mjs separar "objeto" --nome capa --so 3 [--de bruto/outra.png]
//   node camadas.mjs ver --nome capa
//   node camadas.mjs encaixe --nome capa [--de bruto/outra.png]
//   node camadas.mjs exportar --nome capa [--sem 4]
//   node camadas.mjs custo
//
// comecar   prepara a pasta do projeto: cria bruto/ e site/, põe lá o motor e a estrutura da página, o .gitignore e o .env para colar a chave
//           rodar de novo só atualiza o motor: a página, o .env e as fotos não são tocados
// gerar     cria bruto/capa.png (com --ref, edita ou segue a imagem de referência)
// separar   cria bruto/capa-0.png (o fundo, sem os objetos) e bruto/capa-1.png, capa-2.png... (um PNG transparente por objeto, até 12)
//           --so N: refaz ou acrescenta só a camada N (0 é o fundo). --de: tira essa camada de outra imagem com o mesmo enquadramento
// encaixe   confere se cada recorte está no tamanho e no lugar da foto; o separar já faz isso sozinho
// ver       cria bruto/capa-ver.jpg: as camadas lado a lado sobre rosa, para achar falha no recorte
// exportar  cria site/img/capa-0.webp... e a versão leve para celular (capa-0-p.webp), e mostra as linhas prontas para colar na cena
//           cria também site/fotos-local.js, para o site abrir com dois cliques. --sem: camadas que ficam de fora (4 ou 2,4)
// --refazer em gerar/separar: paga de novo e substitui (a anterior fica em bruto/antigas)
//
// Chave: KIE_API_KEY no ambiente ou no arquivo .env da pasta do projeto. Sem chave, só "ver" e "exportar" funcionam:
// basta salvar em bruto/ as camadas baixadas do app do Gemini, com os nomes acima.
import { appendFileSync, copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, statSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { basename, dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const API = "https://api.kie.ai/api/v1";
const LIMITE = 200, POR_PEDIDO = 6; // o recorte aceita 200 letras por objeto e 6 objetos por pedido
const CREDITO = 0.005; // US$ por crédito do Kie
const BRUTO = resolve("bruto"), IMG = resolve("site", "img"), CUSTOS = join(BRUTO, "custos.jsonl");
const MIME = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg" };

const pos = [], op = {};
let gasto = 0;
for (let a = process.argv.slice(2), i = 0; i < a.length; i++) {
  if (!a[i].startsWith("--")) pos.push(a[i]);
  else if (a[i] === "--refazer") op.refazer = true;
  else op[a[i].slice(2)] = a[++i];
}
const [acao, texto] = pos;
const falha = (m) => { throw new Error(m); };

function chave() {
  const env = existsSync(".env") ? readFileSync(".env", "utf8").match(/^\s*KIE_API_KEY\s*=\s*"?([^"\s#]+)/m)?.[1] : null;
  return process.env.KIE_API_KEY || env || falha("Falta a KIE_API_KEY. Crie o arquivo .env na pasta do projeto com a linha KIE_API_KEY=sua-chave (a chave sai em kie.ai/api-key).");
}
function sharpDoProjeto() {
  try { return createRequire(resolve("package.json"))("sharp"); }
  catch { falha("Falta instalar as peças do projeto. Rode nesta pasta: npm init -y && npm install -D sharp playwright-core"); }
}
async function kie(caminho, corpo) {
  const r = await fetch(API + caminho, {
    method: corpo ? "POST" : "GET", headers: { Authorization: `Bearer ${chave()}`, "Content-Type": "application/json" },
    ...(corpo ? { body: JSON.stringify(corpo) } : {}),
  });
  const j = await r.json().catch(() => ({}));
  if (j.code !== 200) falha(`O Kie recusou o pedido (${j.code ?? r.status}): ${j.msg ?? "sem detalhe"}`);
  return j.data;
}
// o Kie apaga o arquivo enviado em 24 h
async function enviar(arq) {
  const tipo = MIME[extname(arq).toLowerCase()] ?? falha(`Use PNG ou JPG como referência: ${arq}`);
  const r = await fetch("https://kieai.redpandaai.co/api/file-base64-upload", {
    method: "POST", headers: { Authorization: `Bearer ${chave()}`, "Content-Type": "application/json" },
    body: JSON.stringify({ base64Data: `data:${tipo};base64,${readFileSync(arq).toString("base64")}`, uploadPath: "site-em-camadas", fileName: basename(arq) }),
  });
  return (await r.json()).data?.downloadUrl ?? falha(`Não consegui enviar ${arq}`);
}
async function tarefa(model, input, nome) {
  const { taskId } = await kie("/jobs/createTask", { model, input });
  for (const fim = Date.now() + 15 * 60e3; Date.now() < fim; ) {
    const d = await kie(`/jobs/recordInfo?taskId=${taskId}`);
    if (d.state === "fail") falha(`A geração falhou (${d.failMsg || "sem detalhe"}). O Kie não cobra tarefa que falha.`);
    if (d.state === "success") {
      gasto += d.creditsConsumed ?? 0;
      appendFileSync(CUSTOS, JSON.stringify({ data: new Date().toISOString(), nome, model, creditos: d.creditsConsumed ?? 0, taskId }) + "\n");
      const urls = JSON.parse(d.resultJson || "{}").resultUrls ?? [];
      return Promise.all(urls.map(async (u) => Buffer.from(await (await fetch(u)).arrayBuffer())));
    }
    await new Promise((ok) => setTimeout(ok, 4000));
  }
  falha(`Passou de 15 minutos. A tarefa ${taskId} pode ter terminado: veja em kie.ai/logs antes de pagar de novo.`);
}
function aposentar(arq) {
  if (!existsSync(arq)) return;
  mkdirSync(join(BRUTO, "antigas"), { recursive: true });
  renameSync(arq, join(BRUTO, "antigas", `${Date.now()}-${basename(arq)}`));
}
// aberto com dois cliques, o navegador não deixa a placa de vídeo ler as fotos da pasta. Esta cópia em texto resolve, e não é publicada
function paraOsDoisCliques() {
  const fotos = Object.fromEntries(readdirSync(IMG).filter((f) => f.endsWith(".webp") && !f.endsWith("-p.webp")).map((f) => [`img/${f}`, `data:image/webp;base64,${readFileSync(join(IMG, f)).toString("base64")}`]));
  writeFileSync(resolve("site", "fotos-local.js"), `window.FOTOS=${JSON.stringify(fotos)}`);
  writeFileSync(resolve("site", ".assetsignore"), "fotos-local.js\n");
}
const camadasDe = (nome) => readdirSync(BRUTO).filter((f) => new RegExp(`^${nome}-\\d+\\.png$`).test(f)).sort((a, b) => a.match(/(\d+)\.png/)[1] - b.match(/(\d+)\.png/)[1]);
// a IA às vezes devolve o recorte redesenhado maior ou em outro lugar, e o objeto aparece fora do lugar no site.
// Compara o miolo do recorte com a foto de origem; redesenhado no mesmo lugar dá até uns 40, fora do lugar passa de 55
async function encaixe(origem, lista) {
  let sharp; try { sharp = sharpDoProjeto(); } catch { return; }
  const { data: O, info } = await sharp(origem).resize(480).removeAlpha().raw().toBuffer({ resolveWithObject: true }), W = info.width, H = info.height;
  for (const [i, objeto] of lista) {
    const { data: C } = await sharp(join(BRUTO, `${op.nome}-${i}.png`)).resize(W, H, { fit: "fill" }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const a = (x, y) => C[(y * W + x) * 4 + 3], pts = []; let x0 = W, x1 = -1, y0 = H, y1 = -1;
    for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) if (a(x, y) > 250 && a(x - 1, y) > 250 && a(x + 1, y) > 250 && a(x, y - 1) > 250 && a(x, y + 1) > 250) {
      const k = (y * W + x) * 4; pts.push([x, y, C[k], C[k + 1], C[k + 2]]); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
    }
    if (pts.length < 30) continue;
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, passo = Math.max(1, Math.round(pts.length / 3000));
    const dif = (s, dx, dy) => { let soma = 0, n = 0; for (let j = 0; j < pts.length; j += passo, n++) { const [x, y, r, g, b] = pts[j], X = Math.round(cx + (x - cx) * s + dx), Y = Math.round(cy + (y - cy) * s + dy); if (X < 0 || Y < 0 || X >= W || Y >= H) { soma += 120; continue; } const k = (Y * W + X) * 3; soma += (Math.abs(O[k] - r) + Math.abs(O[k + 1] - g) + Math.abs(O[k + 2] - b)) / 3; } return soma / n; };
    const aqui = dif(1, 0, 0); if (aqui <= 55) continue;
    let m = [aqui, 1, 0, 0];
    for (let s = .5; s <= 1.5; s += .05) for (let dy = -H * .35; dy <= H * .35; dy += 4) for (let dx = -W * .35; dx <= W * .35; dx += 4) { const c = dif(s, dx, dy); if (c < m[0]) m = [c, s, dx, dy]; }
    const [, s0, dx0, dy0] = m; for (let s = s0 - .05; s <= s0 + .05; s += .01) for (let dy = dy0 - 4; dy <= dy0 + 4; dy++) for (let dx = dx0 - 4; dx <= dx0 + 4; dx++) { const c = dif(s, dx, dy); if (c < m[0]) m = [c, s, dx, dy]; }
    const pct = (v, t) => +(v / t * 100).toFixed(1), lw = (x1 - x0) * m[1], lh = (y1 - y0) * m[1], nx = cx + m[2] - lw / 2, ny = cy + m[3] - lh / 2;
    console.log(`aviso: o recorte ${op.nome}-${i}${objeto ? ` (${objeto})` : ""} não bate com a foto: a IA o redesenhou em outro tamanho ou lugar, e ele vai aparecer fora do lugar no site. Olhe na folha do ver.`
      + (m[0] < aqui * .6 ? ` O encaixe mais provável é com ${Math.round(m[1] * 100)}% do tamanho: depois do exportar, use data-em="${pct(nx, W)} ${pct(ny, H)} ${pct(lw, W)}" nessa camada e confira na tela.` : "")
      + ` Ou peça de novo: separar "${objeto ?? "descrição do objeto"}" --nome ${op.nome} --so ${i}${op.de ? ` --de ${op.de}` : ""}`);
  }
}
const total = () => (existsSync(CUSTOS) ? readFileSync(CUSTOS, "utf8").trim().split("\n").map((l) => JSON.parse(l)) : []);
const dolar = (c) => `${c} créditos (US$ ${(c * CREDITO).toFixed(2)})`;

async function principal() {
  if (!["comecar", "gerar", "separar", "encaixe", "ver", "exportar", "custo"].includes(acao)) falha('Use: camadas.mjs comecar | gerar "descrição" --nome capa | separar "objeto | objeto" --nome capa | ver --nome capa | exportar --nome capa | custo');
  if (acao === "comecar") {
    const modelo = resolve(dirname(fileURLToPath(import.meta.url)), "..", "modelo"), site = resolve("site"), novo = (arq, texto) => { if (existsSync(arq)) return; writeFileSync(arq, texto); console.log(`${arq} criado`); };
    mkdirSync(BRUTO, { recursive: true }); mkdirSync(IMG, { recursive: true });
    for (const f of ["camadas.css", "camadas.js"]) writeFileSync(join(site, f), readFileSync(join(modelo, f)));
    console.log("motor em site/camadas.css e site/camadas.js");
    novo(join("site", "index.html"), readFileSync(join(modelo, "index.html"))); novo(".gitignore", "node_modules/\n.env\nbruto/antigas/\nconferencia/\n");
    if (!process.env.KIE_API_KEY) novo(".env", "# cole a chave depois do sinal de igual (ela sai em kie.ai/api-key) e salve o arquivo\nKIE_API_KEY=\n");
    return console.log(existsSync("node_modules/sharp") ? "pasta pronta" : "falta só: npm init -y && npm install -D sharp playwright-core");
  }
  if (acao === "custo") {
    const t = total(), por = {};
    for (const x of t) por[x.nome] = (por[x.nome] ?? 0) + x.creditos;
    for (const [n, c] of Object.entries(por)) console.log(`${n}: ${dolar(c)}`);
    return console.log(`total: ${dolar(t.reduce((s, x) => s + x.creditos, 0))} em ${t.length} pedidos`);
  }
  if (!/^[a-z0-9-]+$/.test(op.nome ?? "")) falha("Dê um nome à cena com --nome, só com letras minúsculas, números e hífen. Exemplo: --nome capa");
  mkdirSync(BRUTO, { recursive: true });
  const cena = join(BRUTO, `${op.nome}.png`), resolution = op.resolucao ?? "2K";

  if (acao === "gerar") {
    if (!texto) falha("Falta a descrição da cena.");
    if (existsSync(cena) && !op.refazer) falha(`${op.nome}.png já existe. Para pagar e gerar outra, use --refazer.`);
    const image_input = op.ref ? [await enviar(op.ref)] : [];
    const [img] = await tarefa("nano-banana-3", { prompt: texto, image_input, aspect_ratio: op.formato ?? "16:9", resolution, output_format: "png" }, op.nome);
    if (!img) falha("O Kie não devolveu imagem.");
    aposentar(cena); writeFileSync(cena, img);
    console.log(`bruto/${op.nome}.png pronta`);
  }

  if (acao === "separar") {
    const objetos = (texto ?? "").split("|").map((x) => x.trim()).filter(Boolean), so = op.so === undefined ? null : Number(op.so);
    if (!objetos.length || objetos.length > 12) falha('Diga de 1 a 12 objetos, do mais longe ao mais perto: separar "a onça com o tronco | as folhas da frente"');
    if (so > 0 && objetos.length > 1) falha("Com --so, descreva um objeto só.");
    const longo = objetos.find((o) => o.length > LIMITE);
    if (longo && so !== 0) falha(`Descrição longa demais (${longo.length} letras, o limite é ${LIMITE}). Encurte: "${longo.slice(0, 60)}..."`);
    const origem = op.de ?? cena;
    if (!existsSync(origem)) falha(`Não achei ${op.de ?? `bruto/${op.nome}.png`}. Gere a cena primeiro ou salve a imagem com esse nome.`);
    const ja = camadasDe(op.nome), arq = (i) => join(BRUTO, `${op.nome}-${i}.png`);
    if (so === null && existsSync(arq(0)) && ja.length > 1 && !op.refazer) falha(`As camadas de ${op.nome} já existem. Para pagar e separar de novo, use --refazer; para uma camada só, --so e o número dela.`);
    const temFundo = ja.includes(`${op.nome}-0.png`), temRecorte = ja.some((f) => !f.endsWith("-0.png"));
    const querFundo = so === 0 || (so === null && (op.refazer || !temFundo)), querRecorte = so > 0 || (so === null && (op.refazer || !temRecorte)), url = await enviar(origem);
    const guardar = (i, b, nome) => { aposentar(arq(i)); writeFileSync(arq(i), b); console.log(`bruto/${op.nome}-${i}.png (${nome})`); };
    if (so === null && op.refazer) ja.forEach((f) => aposentar(join(BRUTO, f)));
    if (so === null && !(querFundo && querRecorte)) console.log(`parte das camadas já existe: peço só ${querFundo ? "o fundo" : "os recortes"}`);
    // cada parte é gravada assim que chega: se uma falhar, a outra não se perde
    const partes = await Promise.allSettled([
      querFundo && tarefa("nano-banana-3", {
        prompt: `Edit this exact image. Remove completely, including their shadows and reflections: ${objetos.join("; ")}. Rebuild the scenery that was hidden behind them so it looks natural and empty. Keep everything else identical: same camera, framing, light, colors and positions. Add nothing new.`,
        image_input: [url], aspect_ratio: "auto", resolution, output_format: "png",
      }, op.nome).then(([b]) => (b ? guardar(0, b, "fundo") : falha("O Kie não devolveu o fundo."))),
      querRecorte && Promise.all(Array.from({ length: Math.ceil(objetos.length / POR_PEDIDO) }, (_, k) => tarefa("nano-banana-3-segment", { image_url: url, objects: objetos.slice(k * POR_PEDIDO, (k + 1) * POR_PEDIDO), placement: "original", resolution }, op.nome))).then(async (rs) => {
        const r = rs.flat();
        if (r.length !== objetos.length) console.log(`aviso: pedi ${objetos.length} recortes e vieram ${r.length}. Confira na folha qual faltou`);
        if (!r.length) falha("O Kie não devolveu os recortes.");
        r.forEach((b, i) => guardar(so ?? i + 1, b, objetos[i] ?? "a mais"));
        await encaixe(origem, r.map((_, i) => [so ?? i + 1, objetos[i] ?? "a mais"]));
      }),
    ]);
    const erros = partes.filter((p) => p.status === "rejected").map((p) => p.reason.message);
    if (erros.length) { if (gasto) console.log(`custou ${dolar(gasto)}`); falha(`${erros.join("\n")}\nO que chegou foi guardado. Rode o mesmo comando de novo, sem --refazer, para pedir só o que faltou.`); }
  }

  if (acao === "encaixe") {
    const origem = op.de ?? cena; if (!existsSync(origem)) falha(`Não achei ${op.de ?? `bruto/${op.nome}.png`}.`);
    const ids = camadasDe(op.nome).map((f) => +f.match(/(\d+)\.png$/)[1]).filter((i) => i > 0);
    await encaixe(origem, ids.map((i) => [i, null]));
    console.log(`conferi ${ids.length} recorte${ids.length === 1 ? "" : "s"} de ${op.nome}`);
  }

  if (acao === "ver") {
    const sharp = sharpDoProjeto(), arqs = camadasDe(op.nome), L = 760;
    if (!arqs.length) falha(`Não achei camadas de ${op.nome} em bruto/.`);
    const { width, height } = await sharp(join(BRUTO, arqs[0])).metadata(), H = Math.round(L * height / width), todas = [...(existsSync(cena) ? [cena] : []), ...arqs.map((f) => join(BRUTO, f))], lin = Math.ceil(todas.length / 2);
    await sharp({ create: { width: L * 2 + 8, height: lin * (H + 8), channels: 3, background: "#e0208a" } })
      .composite(await Promise.all(todas.map(async (f, i) => ({ input: await sharp(f).resize(L, H, { fit: "fill" }).png().toBuffer(), left: (i % 2) * (L + 8), top: Math.floor(i / 2) * (H + 8) })))).jpeg({ quality: 88 }).toFile(join(BRUTO, `${op.nome}-ver.jpg`));
    console.log(`bruto/${op.nome}-ver.jpg: a cena original e as camadas, do fundo para a frente`);
  }

  if (acao === "exportar") {
    const sharp = sharpDoProjeto();
    if (!camadasDe(op.nome).length && existsSync(cena)) { copyFileSync(cena, join(BRUTO, `${op.nome}-0.png`)); console.log("sem camadas separadas: exporto a foto inteira como fundo"); }
    const arqs = camadasDe(op.nome).filter((f) => !(op.sem ?? "").split(",").includes(f.match(/(\d+)\.png$/)[1]));
    if (!arqs.length) falha(`Não achei camadas em bruto/ (esperava ${op.nome}-0.png, ${op.nome}-1.png...).`);
    mkdirSync(IMG, { recursive: true });
    const linhas = [], avisos = [], kb = (x) => Math.round(statSync(x).size / 1024); let peso = 0, pesoP = 0;
    for (const [i, f] of arqs.entries()) {
      const arq = join(BRUTO, f), n = f.replace(".png", ""), { width: W, height: H } = await sharp(arq).metadata(), d = join(IMG, `${n}.webp`), dp = join(IMG, `${n}-p.webp`);
      const gravar = async (img, larg, q) => { await img().resize({ width: larg, withoutEnlargement: true }).webp({ quality: q, alphaQuality: 88 }).toFile(d); await img().resize({ width: Math.round(larg * (i ? .55 : .67)), withoutEnlargement: true }).webp({ quality: q - 4, alphaQuality: 84 }).toFile(dp); peso += kb(d); pesoP += kb(dp); };
      if (f.endsWith("-0.png")) {
        if (Math.abs(W / H / (16 / 9) - 1) > .02) avisos.push(`${f}: o fundo precisa ser 16:9, senão os recortes desalinham`);
        await gravar(() => sharp(arq), 2400, 80); linhas.push(`<i data-foto="img/${n}.webp"></i>`); continue;
      }
      // apara a sobra transparente: o arquivo fica leve, e a posição vai para o HTML
      const { data, info } = await sharp(arq).ensureAlpha().extractChannel(3).resize(800).raw().toBuffer({ resolveWithObject: true }), w = info.width, h = info.height;
      let x0 = w, x1 = -1, y0 = h, y1 = -1, cheio = 0; const beira = { cima: 0, baixo: 0, esquerda: 0, direita: 0 };
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const a = data[y * w + x]; if (a > 128) cheio++; if (a < 14) continue; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (a > 128) { if (y < 2) beira.cima++; if (y > h - 3) beira.baixo++; if (x < 2) beira.esquerda++; if (x > w - 3) beira.direita++; } }
      if (x1 < 0 || cheio < 12) { avisos.push(`${f}: veio vazia`); continue; }
      if (cheio / data.length > .97) avisos.push(`${f}: veio sem transparência`);
      const e = W / w, left = Math.max(0, Math.floor((x0 - 2) * e)), top = Math.max(0, Math.floor((y0 - 2) * e)), width = Math.min(W - left, Math.ceil((x1 - x0 + 5) * e)), height = Math.min(H - top, Math.ceil((y1 - y0 + 5) * e));
      await gravar(() => sharp(arq).extract({ left, top, width, height }), Math.min(width, 2000), 84);
      const borda = Object.entries(beira).filter(([k, v]) => v > (k === "cima" || k === "baixo" ? w : h) * .05).map(([k]) => k), pct = (v, t) => +(v / t * 100).toFixed(1), z = arqs.length > 2 ? +(-.85 + 1.2 * (i - 1) / (arqs.length - 2)).toFixed(2) : -.2;
      linhas.push(`<i data-foto="img/${n}.webp" data-em="${pct(left, W)} ${pct(top, H)} ${pct(width, W)}" data-z="${z}"${borda.length ? ` data-borda="${borda.join(" ")}"` : ""}></i>`);
    }
    console.log(`${linhas.length} camadas em site/img: ${peso} KB no computador, ${pesoP} KB no celular. Cole na cena e ajuste o data-z:\n\n${linhas.join("\n")}`);
    if (avisos.length) console.log("\naviso: " + avisos.join("\naviso: "));
    paraOsDoisCliques();
  }
  if (gasto) console.log(`custou ${dolar(gasto)}; projeto até agora: ${dolar(total().reduce((s, x) => s + x.creditos, 0))}`);
}
principal().catch((e) => { console.error(e.message); process.exitCode = 1; });
