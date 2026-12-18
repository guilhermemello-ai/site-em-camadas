/* Motor das camadas em 3D (WebGL2, sem biblioteca). Não editar por site: a cena se descreve no HTML, e o visual do texto, no estilo.css.

   <section class="cena" data-camera="entra .3" data-cor="#0a6f92">
     <i data-foto="img/capa-0.webp"></i>                                        fundo: enche a tela
     <h1 class="gigante" data-z="-1" data-y="30">Nome</h1>                      título no meio das camadas
     <i data-foto="img/capa-1.webp" data-em="20 30 40" data-z="-.2"></i>         recorte: x, y e largura em % da foto (o "exportar" já entrega pronto)
     <div class="sobre">textos parados</div>
   </section>

   data-z: 0 é o plano do assunto, negativo é mais longe, 1 é a lente. A lista completa dos atributos está no SKILL.md. */
(() => {
  const FORMATO = 16 / 9, FOLGA = 1.07, raiz = document.documentElement;
  const foto = /[?&]foto\b/.test(location.search), disco = location.protocol === "file:";
  const ent = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t;
  const rampa = (v, a, b) => { const t = ent((v - a) / (b - a)); return t * t * (3 - 2 * t); };
  const nums = (t) => t?.trim().split(/\s+/).map(Number), hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255);
  // câmera: quanto anda em x, y, z e quanto gira, do começo ao fim da cena
  const CAMERAS = { entra: [0, 0, 1, 0], sobe: [0, 1, .3, 0], desce: [0, -1, .3, 0], direita: [1, 0, .25, -.35], esquerda: [-1, 0, .25, .35], sai: [0, 0, -1, 0], parada: [0, 0, 0, 0] };
  const VIDAS = ["parado", "asas", "cauda-direita", "cauda-esquerda", "algas", "cobra", "polvo", "medusa", "cardume", "agua", "barco", "flutua"];
  const FORCA = [0, .16, .07, .07, .035, .09, .07, .07, .014, .01, 0, 0];

  const tela = document.createElement("canvas"); tela.className = "camadas-tela"; tela.setAttribute("aria-hidden", "true"); document.body.prepend(tela);
  const gl = tela.getContext("webgl2", { alpha: false, antialias: true, powerPreference: "high-performance" });
  const plano = gl ? null : tela.getContext("2d"); // sem placa de vídeo, as mesmas camadas são desenhadas paradas
  const parado = !gl || matchMedia("(prefers-reduced-motion: reduce)").matches;

  const cenas = [...document.querySelectorAll(".cena")].map((el, i) => {
    const d = el.dataset, [cam = "entra", forca = .3] = (d.camera || "entra").split(/\s+/);
    const camadas = [...el.querySelectorAll("[data-foto],.gigante")].map((e, n) => {
      const s = e.dataset, titulo = e.classList.contains("gigante"), fundo = !titulo && !s.em, vida = Math.max(0, VIDAS.indexOf(s.vida || (d.mar === undefined || fundo ? "parado" : titulo ? "agua" : "flutua")));
      return {
        e, titulo, fundo, vida, n, nome: s.nome || (fundo ? "fundo" : titulo ? "título" : ""), z: +(s.z ?? (fundo ? -2.4 : titulo ? -1 : 0)), em: nums(s.em), pe: nums(s.emPe), anda: nums(s.anda), borda: (s.borda || "").split(" ").filter(Boolean), presa: /baixo/.test(s.borda) && !s.anda,
        forca: +(s.forca ?? FORCA[vida]), vel: +(s.vel ?? 1), aparece: nums(s.aparece), some: nums(s.some), reflexo: 0, y: +(s.y ?? 40), agua: fundo ? +(d.agua || 0) / 100 : 0,
      };
    }).sort((a, b) => a.z - b.z || a.n - b.n);
    return { el, i, camadas, cam: CAMERAS[cam] || CAMERAS.entra, forca: +forca, ar: d.mar === undefined, // fora d'água
       cor: hex(d.cor || "#0b3a4d"), foco: +(d.foco ?? 50) / 100, luz: +(d.luz ?? (d.mar === undefined ? 0 : .5)), bolhas: +(d.bolhas ?? (d.mar === undefined ? 0 : .35)), poeira: +(d.poeira ?? (d.mar === undefined ? 0 : 1)), brilho: +(d.brilho ?? 0), lanterna: d.lanterna !== undefined, sobre: el.querySelector(".sobre"), tempos: [...el.querySelectorAll(".sobre [data-aparece],.sobre [data-some]")].map((e) => ({ e, a: nums(e.dataset.aparece), s: nums(e.dataset.some) })) };
  });
  const vizinha = (c) => { const n = c.el.nextElementSibling; return n?.classList.contains("cena") ? cenas[c.i + 1] : null; };
  for (const c of cenas) { c.prox = vizinha(c); if (c.prox) c.prox.ant = c; }
  const ABERTA = { y: 0, z: -2.3, rx: -.2, ry: .72 }; // a pilha de camadas, quando aberta; cada moldura tem o formato da foto (no celular, o da tela)
  const linhaDagua = (a, b) => a && b && a.ar !== b.ar; // entre o ar e a água, a passagem é a linha d'água
  const momentos = () => cenas.flatMap((c) => [["chegando", c.ant ? mix(c.ant.b, c.a, .55) : c.a - vh * .4], ["começo", mix(c.a, c.b, .06)], ["meio", mix(c.a, c.b, .5)], ["fim", mix(c.a, c.b, .97)]].map(([f, y]) => [c.el.id || "cena", f, Math.max(0, y)]));

  let vw = 0, vh = 0, caixa = 0, emPe = false, nitidez = Math.min(devicePixelRatio || 1, 1.75);
  let rol = scrollY, mx = 0, my = 0, alvoX = 0, alvoY = 0, aberto = 0, querAberto = false, giroX = 0, giroY = 0, viagem = 0, t0 = performance.now(), carregando = 0, ultimo = 0;
  const luz = { x: .5, y: .45, ax: .5, ay: .45, mexeu: false };

  if (!gl) { nitidez = 1; raiz.classList.add("sem-3d"); }

  /* ---------- placa de vídeo ---------- */
  const ONDA = `float linha(float x,float n,float t){return n+.016*sin(x*6.+t*1.5)+.009*sin(x*13.-t*2.1)+.005*sin(x*27.+t*2.9);}`;
  const VERT = `#version 300 es
  in vec2 a;uniform vec4 uRect,uVida;uniform vec3 uCam;uniform vec4 uEsc;uniform vec2 uRot;uniform float uZ,uFator,uGiro,uPiv,uEspelho;out vec2 v;out float vD;
  mat2 R(float g){float c=cos(g),s=sin(g);return mat2(c,s,-s,c);}
  void main(){v=a;vec2 l=a-.5;float F=uVida.y,T=uVida.z,s;int k=int(uVida.x+.5);
    if(k==1){s=abs(a.x-.5)*2.;l.y+=F*pow(s,1.7)*sin(T*1.5-s*1.3);l.x*=1.-.06*sin(T*1.5-1.3)*step(.0,F);}
    else if(k==2||k==3){s=k==2?a.x:1.-a.x;l.y+=F*s*s*sin(T*1.6-s*3.);l.y+=F*.12*sin(T*1.6);}
    else if(k==4){s=1.-a.y;l.x+=F*pow(s,1.4)*(sin(T*.9+a.x*4.)+.4*sin(T*1.7+a.x*9.));}
    else if(k==5){l.y+=F*(.25+a.x)*sin(a.x*7.-T*2.2);}
    else if(k==6){s=length(l)*2.;l*=1.+F*s*sin(T*1.2-s*3.);l=R(F*1.6*s*s*sin(T*.8+s*3.))*l;}
    else if(k==7){l.x*=1.+F*1.6*sin(T*2.-a.y*3.)*(.4+a.y);l.y*=1.+F*cos(T*2.);}
    else if(k==8){l+=F*vec2(sin(a.y*9.+T*1.1)+sin(a.x*13.-T*1.7),cos(a.x*8.+T*1.2)+sin(a.y*11.+T*.9));}
    else if(k==9){l.y+=F*(sin(a.x*7.+T*1.1)+.5*sin(a.x*15.-T*1.6));l.x+=F*.35*sin(a.y*6.+T*1.3);}
    vec2 P=uRect.xy+R(uGiro)*(l*uRect.zw*vec2(1.,uEspelho>.5?1.:-1.));P*=uFator;
    vec3 C=vec3(P-uCam.xy,uZ+uCam.z-uPiv);C.xz=R(uRot.y)*C.xz;C.yz=R(uRot.x)*C.yz;C.z+=uPiv;vD=1.-C.z;
    gl_Position=vec4(C.xy*uEsc.xy*2.+uEsc.zw*vD,0.,vD);}`;
  const FRAG = `#version 300 es
  precision highp float;in vec2 v;in float vD;uniform sampler2D uTex;uniform vec4 uLuz,uFoto;uniform vec3 uCor,uCorte;uniform vec2 uRes,uRecorte;uniform float uOp,uT,uCasa,uBrilho,uAgua,uBorda,uEspelho,uAberto;out vec4 o;
  ${ONDA}
  float caus(vec2 p){p=mod(p*6.2832,6.2832)-250.;vec2 i=p;float c=1.;for(int n=0;n<4;n++){float t=uT*.55*(1.-3.5/float(n+1));i=p+vec2(cos(t-i.x)+sin(t+i.y),sin(t-i.y)+cos(t+i.x));c+=1./length(vec2(p.x/(sin(i.x+t)/.005),p.y/(cos(i.y+t)/.005)));}c=1.17-pow(c/4.,1.4);return pow(abs(c),8.);}
  void main(){vec2 s=gl_FragCoord.xy/uRes,u=vec2(uRecorte.x+v.x*uRecorte.y,v.y);float corte=1.;
    if(uCorte.x>.5){float d=(s.y-linha(s.x*uRes.x/uRes.y,uCorte.z,uT))*uRes.y;corte=clamp(uCorte.y>0.?d+.5:.5-d,0.,1.);if(corte<=0.)discard;}
    if(uBorda>.5){vec2 q=min(v,1.-v)*uFoto.xy,f=fwidth(v*uFoto.xy);float l=1.-smoothstep(1.2,2.2,min(q.x/f.x,q.y/f.y));o=vec4(vec3(1.),1.)*(l*.75+.014)*uOp;return;}
    if(uAgua>0.&&v.y>uAgua){float d=(v.y-uAgua)/(1.-uAgua),k=1./(.06+d);u.x+=sin(k*9.+uT*1.6+v.x*22.*(1.-d))*.0035*d+sin(k*17.-uT*2.2+v.x*9.)*.002*d;u.y+=sin(k*13.-uT*1.9+v.x*14.)*.004*d;}
    if(uEspelho>.5){u.x+=sin(v.y*58.-uT*2.4)*.02*(1.25-v.y)+sin(v.y*23.+uT*1.5)*.016*(1.25-v.y);}
    float lod=clamp((.5-vD)*7.,0.,3.2)*(1.-uAberto);vec4 c;
    if(lod>.2){vec2 e=exp2(lod)*1.1/uFoto.zw;c=(textureLod(uTex,u+e*vec2(.4,.9),lod)+textureLod(uTex,u+e*vec2(-.9,.4),lod)+textureLod(uTex,u+e*vec2(-.4,-.9),lod)+textureLod(uTex,u+e*vec2(.9,-.4),lod))*.25;}else c=texture(uTex,u);
    float op=uOp*corte*mix(smoothstep(.1,.36,vD),1.,uAberto);
    if(uEspelho>.5)op*=smoothstep(.1,.95,v.y);
    if(uBrilho>0.){float lum=dot(c.rgb,vec3(.3,.6,.1));c.rgb+=c.rgb*(.25+lum)*caus(vec2(s.x*uRes.x/uRes.y,s.y)*(.55+.45*vD)+uCorte.zz*0.)*uBrilho;}
    c.rgb=mix(c.rgb,uCor*c.a,smoothstep(.05,1.75,vD-uCasa)*(1.-uAberto));
    if(uLuz.w>0.){vec2 q=(s-uLuz.xy)*vec2(uRes.x/uRes.y,1.);float r=uLuz.z*(.8+.35/max(vD,.5)),f=exp(-dot(q,q)/(r*r)*1.6);f=mix(f,1.,uAberto);float l=dot(c.rgb,vec3(.22,.6,.18));vec3 n=l*vec3(.05,.23,.36)*.95;c.rgb=mix(c.rgb,mix(n,c.rgb*(1.08+.35*f),f),uLuz.w);}
    o=c*op;}`;
  const VERT_P = `#version 300 es
  in vec4 a;uniform vec2 uRes;uniform vec4 uP;uniform float uT,uPx;out float vA,vTipo;
  void main(){float z=fract(a.z+uP.x*.5),d=mix(2.6,.1,z);vTipo=step(.62,a.w);float sobe=vTipo>.5?(.05+.1*fract(a.w*7.))*uT:-.006*uT;
    vec2 p=vec2(a.x*3.4-1.7,fract(a.y+sobe/1.6+uP.y)*2.4-1.2);p.x+=.02*sin(uT*(1.+a.w*2.)+a.y*40.)*(vTipo*1.5+.5);p*=d*.9;
    vA=smoothstep(0.,.25,z)*(1.-smoothstep(.86,1.,z));vA*=vTipo>.5?step(fract(a.w*13.),uP.z):uP.w*.55;
    gl_Position=vec4(p.x/d*uRes.y/uRes.x,p.y/d,0.,1.);gl_PointSize=clamp(uPx*(vTipo>.5?mix(5.,22.,fract(a.w*31.)):mix(1.3,3.4,fract(a.w*31.)))/d,1.,uPx*90.);}`;
  const FRAG_P = `#version 300 es
  precision highp float;in float vA,vTipo;uniform vec3 uCorte;uniform vec2 uRes;uniform vec4 uLuz;uniform float uT;out vec4 o;${ONDA}
  void main(){vec2 q=gl_PointCoord*2.-1.,s=gl_FragCoord.xy/uRes;float r=length(q);if(r>1.||vA<=0.)discard;
    if(uCorte.x>.5&&s.y>linha(s.x*uRes.x/uRes.y,uCorte.z,uT))discard;
    float f;if(vTipo>.5){float aro=smoothstep(.62,.95,r)*(1.-smoothstep(.95,1.,r)),brilho=smoothstep(.42,0.,length(q-vec2(-.35,-.4)));f=aro*.55+brilho*.85+.06;}else f=(1.-r)*(1.-r)*.8;
    if(uLuz.w>0.){vec2 k=(s-uLuz.xy)*vec2(uRes.x/uRes.y,1.);f*=mix(1.,.12+1.6*exp(-dot(k,k)/(uLuz.z*uLuz.z)*1.3),uLuz.w);}
    o=vec4(vec3(.8,.95,1.)*f,f*.25)*vA;}`;
  const FRAG_A = `#version 300 es
  precision highp float;uniform vec2 uRes;uniform vec3 uCorte;uniform vec4 uLuz;uniform float uT,uRaio,uVin;out vec4 o;${ONDA}
  void main(){vec2 s=gl_FragCoord.xy/uRes;float asp=uRes.x/uRes.y,x=s.x*asp,dentro=1.,L=9.;vec4 c=vec4(0.);
    if(uCorte.x>.5){L=linha(x,uCorte.z,uT);dentro=step(s.y,L);}
    float g=atan(x-asp*.56,1.5-s.y),r=pow(.5+.5*sin(g*19.+uT*.31+2.*sin(g*7.-uT*.19)),3.)*.55+pow(.5+.5*sin(g*43.-uT*.27+sin(g*13.)),5.)*.4;
    c.rgb+=vec3(.5,.88,1.)*r*uRaio*smoothstep(-.15,1.15,s.y)*dentro*.6;
    if(uCorte.x>.5){float d=s.y-L;c.rgb+=vec3(.82,.97,1.)*(exp(-abs(d)*uRes.y/2.2)*(.55+.4*sin(x*31.+uT*2.3)*sin(x*17.-uT*1.4))+step(d,0.)*exp(min(d,0.)*26.)*.34);c.a+=step(0.,d)*exp(-max(d,0.)*uRes.y/7.)*.35+step(d,0.)*exp(min(d,0.)*150.)*.25;}
    if(uLuz.w>0.){vec2 k=(s-uLuz.xy)*vec2(asp,1.);c.rgb+=vec3(.75,.92,1.)*exp(-dot(k,k)/(uLuz.z*uLuz.z)*1.5)*.06*uLuz.w;}
    c.a+=uVin*smoothstep(.5,1.2,length((s-.5)*vec2(1.25,1.05)))*(1.-c.a);o=c;}`;
  let P, PP, PA, malha, pontos, cheio, TRI = 0, branco;
  function programa(v, f) {
    const p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const h = gl.createShader(t); gl.shaderSource(h, s); gl.compileShader(h); if (!gl.getShaderParameter(h, gl.COMPILE_STATUS)) throw new Error("camadas.js: " + gl.getShaderInfoLog(h)); gl.attachShader(p, h); }
    gl.bindAttribLocation(p, 0, "a"); gl.linkProgram(p); const u = {};
    for (let i = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS) - 1; i >= 0; i--) { const n = gl.getActiveUniform(p, i).name; u[n] = gl.getUniformLocation(p, n); }
    return { p, u };
  }
  function lista(dados, n) { const a = gl.createVertexArray(); gl.bindVertexArray(a); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, dados, gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, n, gl.FLOAT, false, 0, 0); return a; }
  const N_PONTOS = 520;
  function montar() {
    P = programa(VERT, FRAG); PP = programa(VERT_P, FRAG_P); PA = programa("#version 300 es\nin vec2 a;void main(){gl_Position=vec4(a,0.,1.);}", FRAG_A);
    const n = 28, g = []; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 0], [1, 1], [0, 1]]) g.push((x + i) / n, (y + j) / n);
    TRI = n * n * 6; malha = lista(new Float32Array(g), 2); cheio = lista(new Float32Array([-1, -1, 3, -1, -1, 3]), 2);
    let sem = 7; const acaso = () => (sem = (sem * 16807) % 2147483647) / 2147483647; pontos = lista(Float32Array.from({ length: N_PONTOS * 4 }, acaso), 4);
    branco = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, branco); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255]));
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }
  function textura(img) {
    if (!gl) return img;
    const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, !(img instanceof ImageBitmap));
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }

  /* ---------- fotos ---------- */
  let doDisco; // aberto com dois cliques, o navegador não deixa ler as fotos: elas vêm do fotos-local.js, que o "exportar" cria
  const local = () => doDisco ??= new Promise((ok) => { const s = document.createElement("script"); s.src = "fotos-local.js"; s.onload = () => ok(window.FOTOS || {}); s.onerror = () => ok({}); document.head.append(s); });
  async function baixar(k) {
    if (k.pedida) return; k.pedida = true; carregando++;
    const src = k.e.dataset.foto, menor = Math.min(vw, vh) < 600 && k.e.dataset.semP === undefined ? src.replace(/\.webp$/, "-p.webp") : src;
    for (const s of new Set([menor, src])) try {
      const end = disco ? (await local())[s] : s; if (!end) continue;
      const r = await fetch(end); if (!r.ok) continue;
      const b = await createImageBitmap(await r.blob(), { premultiplyAlpha: "premultiply" });
      await new Promise((ok) => fila.push(() => { k.lw = b.width; k.lh = b.height; k.tex = textura(b); k.nasceu = performance.now(); if (gl) b.close(); ok(); })); break;
    } catch (e) { console.error("camadas.js: não consegui abrir " + s, e); }
    carregando--; medir();
  }
  const fila = []; // uma foto por quadro vai para a placa, para a rolagem não engasgar
  function pedirFotos(c) { for (const k of c?.camadas ?? []) if (!k.titulo) baixar(k); }
  function escrever(k) { // o título vira imagem, com a letra e a cor do estilo.css
    const s = getComputedStyle(k.e), texto = (k.e.dataset.texto || k.e.textContent).trim(), linhas = (emPe && k.e.dataset.textoPe ? k.e.dataset.textoPe : texto).split("|").map((x) => s.textTransform === "uppercase" ? x.trim().toUpperCase() : x.trim());
    const chave = [linhas, s.color, s.fontFamily, s.fontWeight, s.fontStretch].join(); if (k.chave === chave) return; k.chave = chave;
    const q = document.createElement("canvas"), x = q.getContext("2d"), L = emPe ? 1400 : 2400, largura = { "62.5%": "extra-condensed", "75%": "condensed", "87.5%": "semi-condensed", "112.5%": "semi-expanded", "125%": "expanded", "50%": "ultra-condensed", "150%": "extra-expanded" }[s.fontStretch] || "normal";
    const fonte = (px) => `${largura} ${s.fontWeight} ${px}px ${s.fontFamily}`, espaco = (px) => { if ("letterSpacing" in x) x.letterSpacing = `${(parseFloat(s.letterSpacing) || 0) / parseFloat(s.fontSize) * px}px`; };
    x.font = fonte(200); espaco(200); const m = linhas.map((l) => x.measureText(l)), w = Math.max(...m.map((r) => r.actualBoundingBoxLeft + r.actualBoundingBoxRight)), sobe = Math.max(...m.map((r) => r.actualBoundingBoxAscent)), desce = Math.max(...m.map((r) => r.actualBoundingBoxDescent)), px = 200 * L / w, e = px / 200, passo = (sobe + desce) * e * 1.06;
    q.width = L; q.height = Math.ceil(passo * linhas.length - (sobe + desce) * e * .06) + 4; x.font = fonte(px); espaco(px); x.fillStyle = s.color; x.textBaseline = "alphabetic";
    linhas.forEach((l, i) => { const r = x.measureText(l), lw = r.actualBoundingBoxLeft + r.actualBoundingBoxRight; x.fillText(l, (L - lw) / 2 + r.actualBoundingBoxLeft, 2 + sobe * e + passo * i); });
    if (k.tex && gl) gl.deleteTexture(k.tex); k.lw = q.width; k.lh = q.height; k.tex = textura(q); k.nasceu ??= performance.now();
  }

  /* ---------- medidas ---------- */
  function medir() {
    pintado = "";
    vw = innerWidth; vh = tela.clientHeight || innerHeight; emPe = vw / vh < 1; caixa = Math.max(vh, vw / FORMATO) * FOLGA; Object.assign(ABERTA, emPe ? { fundo: 2.1, w: vw / caixa, h: vh / caixa } : { fundo: 2.7, w: FORMATO, h: 1 }); // altura da foto na tela, em px
    const W = Math.round(vw * nitidez), H = Math.round(vh * nitidez); if (tela.width !== W || tela.height !== H) { tela.width = W; tela.height = H; }
    for (const c of cenas) {
      c.topo = c.el.offsetTop; c.alt = c.el.offsetHeight; c.ox = emPe ? ent((.5 - c.foco) * FORMATO, -(FORMATO - vw / caixa) / 2, (FORMATO - vw / caixa) / 2) : 0;
      for (const k of c.camadas) {
        if (k.titulo) escrever(k);
        const prop = k.lw ? k.lh / k.lw : 1;
        k.casa = k.fundo ? [c.ox, 0, FORMATO, 1] : k.titulo ? null : [(k.em[0] + k.em[2] / 2) / 100 * FORMATO - FORMATO / 2 + c.ox, .5 - k.em[1] / 100 - k.em[2] / 200 * FORMATO * prop, k.em[2] / 100 * FORMATO, k.em[2] / 100 * FORMATO * prop];
        const naTela = (x, y, l) => { const w = l / 100 * (k.titulo ? vw : Math.min(vw, vh * .58)) / caixa; return [(x / 100 - .5) * vw / caixa, (.5 - y / 100) * vh / caixa, w, w * prop]; };
        if (k.titulo) { const s = k.e.dataset, alvo = +((emPe && s.larguraPe) || s.largura || 92), alto = +((emPe && s.alturaPe) || s.altura || 70); k.casa = naTela(50, emPe ? +(s.yPe ?? k.y) : k.y, Math.min(alvo, alto / 100 * vh / prop / vw * 100)); }
        k.rect = emPe && k.pe ? naTela(...k.pe) : k.casa; if (k.rect && k.presa) k.rect[1] = Math.min(k.rect[1], k.rect[3] / 2 - vh / caixa / 2);
        k.reflexo = +((emPe && k.e.dataset.reflexoPe) || k.e.dataset.reflexo || 0);
      }
    }
    for (const c of cenas) { c.a = c.ant ? c.topo + vh * .1 : c.topo; c.b = c.prox ? c.prox.topo - vh * 1.05 : c.topo + c.alt - vh; c.b = Math.max(c.b, c.a + 1); }
  }

  /* ---------- desenho ---------- */
  const entra = (c) => Math.max(0, ...c.camadas.map((k) => k.tex ? 0 : 1)) === 0;
  function camera(c, p, chega, parte) { // onde está a câmera desta cena
    const [x, y, z, g] = c.cam, f = c.forca * p, T = tempo();
    const cam = { x: x * f + mx * .07 + Math.sin(T * .31) * .006, y: y * f - my * .04 + Math.sin(T * .43) * .005, z: z * f, rx: my * .03, ry: g * f + mx * .05 };
    if (parado) return { x: 0, y: 0, z: 0, rx: 0, ry: 0 };
    if (!c.i && !foto) { const q = 1 - rampa(performance.now() - (c.camadas.every((k) => k.tex) ? c.chegou ??= performance.now() : performance.now()), 0, 2600); cam.z -= .75 * q * q; cam.y -= .06 * q; }
    if (chega < 1) { if (linhaDagua(c.ant, c)) cam.y += (c.ar ? .3 : -.42) * (1 - chega) * -1; else cam.z -= 1.7 * Math.pow(1 - chega, 1.3); }
    if (parte > 0) { if (linhaDagua(c, c.prox)) cam.y += (c.ar ? -.38 : .3) * parte; else cam.z += 1.9 * Math.pow(parte, 1.7); }
    return cam;
  }
  const tempo = () => parado || foto ? 4.2 : (performance.now() - t0) / 1000;
  let semTitulo = false; // só a conferência liga
  const medida = (c) => nums(c?.el.dataset.medida);
  function desenharCena(c, p, chega, parte, corte, op) {
    const T = tempo(), u = P.u, N = c.camadas.length, o = aberto, cam = camera(c, p, chega, parte), agua = linhaDagua(c.ant, c), W = tela.width, H = tela.height;
    gl.useProgram(P.p); gl.bindVertexArray(malha);
    const z3 = mix(cam.z, 0, o), [enc, ox, oy] = encaixar(c, cam, N, z3);
    gl.uniform4f(u.uEsc, caixa / vw * enc, caixa / vh * enc, ox * 2 / vw, -oy * 2 / vh); gl.uniform3f(u.uCam, mix(cam.x, 0, o), mix(cam.y, ABERTA.y, o), z3); gl.uniform2f(u.uRot, mix(cam.rx, ABERTA.rx + giroX, o), mix(cam.ry, ABERTA.ry + giroY, o)); gl.uniform1f(u.uPiv, mix(-.4, ABERTA.z, o));
    gl.uniform3f(u.uCorte, corte ? 1 : 0, corte?.[0] ?? 0, corte?.[1] ?? 0); gl.uniform2f(u.uRes, W, H); gl.uniform3fv(u.uCor, c.cor); gl.uniform1f(u.uT, T % 600); gl.uniform1f(u.uAberto, o); gl.uniform4f(u.uLuz, luz.x, 1 - luz.y, emPe ? .27 : .4, c.lanterna ? op * (1 - rampa(1 - chega, .3, 1)) : 0);
    const nomes = [];
    c.camadas.forEach((k, i) => {
      if (!k.tex || !k.rect || k.titulo && semTitulo) return;
      let [x, y, w, h] = k.rect; const recorta = o > .01 && emPe && k.fundo; if (recorta) [x, y, w, h] = [0, 0, ABERTA.w, ABERTA.h];
      let z = k.z, op2 = op * (parado || foto ? 1 : rampa(performance.now() - k.nasceu, 0, 700)), giro = 0, dx = 0, dy = 0;
      if (k.aparece) op2 *= rampa(p, ...k.aparece); if (k.some) op2 *= 1 - rampa(p, ...k.some);
      const livre = 1 - o;
      if (k.anda && !parado) { const [ax = 0, ay = 0, az = 0, pivo = .5, ag = 0] = k.anda, q = p - pivo + (parte - (1 - chega)) * .25; dx = ax / 100 * FORMATO * q * livre; dy = -ay / 100 * q * livre; z += az * q * livre; giro += ag / 57.3 * q * livre; }
      if (!parado && k.vida && !k.titulo && !k.borda.length) { const f = k.n * 1.7; if (VIDAS[k.vida] === "barco") { giro += .013 * Math.sin(T * .9 + f); dy += .0035 * Math.sin(T * 1.1 + f); } else { dx += .006 * Math.sin(T * .47 + f); dy += .008 * Math.sin(T * .7 + f * 2); giro += .02 * Math.sin(T * .38 + f); } }
      if (k.borda.length && chega < 1 && !agua && !parado) { // recorte que encosta na beirada da foto chega de fora da tela, senão aparece o corte
        const q = 1 - chega, todos = k.borda.length > 2; z -= 0; if (todos) { w *= 1 + q * 1.1; h *= 1 + q * 1.1; } else { if (k.borda.includes("baixo")) dy -= q * .75; if (k.borda.includes("cima")) dy += q * .75; if (k.borda.includes("esquerda")) dx -= q * .5; if (k.borda.includes("direita")) dx += q * .5; }
        op2 *= rampa(chega, .25, .7);
      }
      if (k.presa && !parado && livre > 0) { // a câmera desceu: o recorte preso embaixo não sobe da beirada, senão aparece o corte
        const f = 1 - z, base = (d) => projeta((x + dx) * f, (y + dy - h / 2 + d) * f, z, [1, 0, 0], cam.rx, cam.ry, cam.x, cam.y, Math.max(cam.z, 0))[1], falta = vh - base(0), passo = base(-.1) - base(0);
        if (falta > 0 && passo > 0) dy -= falta / passo * .1 * livre * (linhaDagua(c, c.prox) ? 1 - parte : 1);
      }
      if (!k.fundo && parte > 0 && !c.ar) op2 *= k.titulo ? 1 - rampa(parte, .08, .5) : linhaDagua(c, c.prox) ? 1 : 1 - rampa(parte, .55, .95);
      if (k.titulo && chega < 1 && !agua) op2 *= rampa(chega, .45, .95);
      if (k.fundo && parte > 0 && !linhaDagua(c, c.prox)) op2 *= 1 - rampa(parte, .12, .72);
      if (op2 <= .003) return;
      const casa = 1 - z, zA = planoAberto(i, N), zz = mix(z, zA, o), fator = mix(casa * (k.fundo ? 1.06 : 1), 1, o), fixo = k.borda.length || k.fundo;
      // fundo e recortes de beirada não recuam com a câmera na chegada
      if (o < .01 && fixo) gl.uniform3f(u.uCam, cam.x * (k.fundo ? .6 : 1), cam.y, Math.max(cam.z, k.fundo ? 0 : cam.z < 0 ? 0 : cam.z) * (k.fundo ? .8 : 1));
      else gl.uniform3f(u.uCam, mix(cam.x, 0, o), mix(cam.y, ABERTA.y, o), z3);
      const quadro = (espelho) => { gl.uniform4f(u.uRect, x + dx, espelho ? y + dy - h * .74 : y + dy, w, espelho ? h * .62 : h); gl.uniform1f(u.uEspelho, espelho ? 1 : 0); gl.uniform1f(u.uOp, op2 * (espelho ? k.reflexo : 1)); gl.drawArrays(gl.TRIANGLES, 0, TRI); };
      if (o > .01) { // a moldura mostra o tamanho inteiro da camada
        gl.uniform1f(u.uBorda, 1); gl.uniform4f(u.uRect, 0, 0, ABERTA.w, ABERTA.h); gl.uniform4f(u.uVida, 0, 0, 0, 0); gl.uniform1f(u.uGiro, 0); gl.uniform1f(u.uZ, zz); gl.uniform1f(u.uFator, fator); gl.uniform1f(u.uEspelho, 0); gl.uniform4f(u.uFoto, ABERTA.w, ABERTA.h, 1, 1); gl.uniform2f(u.uRecorte, 0, 1); gl.uniform1f(u.uOp, o * op); gl.bindTexture(gl.TEXTURE_2D, branco); gl.drawArrays(gl.TRIANGLES, 0, TRI);
        nomes.push([k.nome, projeta(-ABERTA.w / 2 * fator, ABERTA.h / 2 * fator, zz, [enc, ox, oy], mix(cam.rx, ABERTA.rx + giroX, o), mix(cam.ry, ABERTA.ry + giroY, o), mix(cam.x, 0, o), mix(cam.y, ABERTA.y, o), z3)]);
      }
      gl.uniform1f(u.uBorda, 0); gl.uniform2f(u.uRecorte, recorta ? .5 - (c.ox + ABERTA.w / 2) / FORMATO : 0, recorta ? ABERTA.w / FORMATO : 1); gl.bindTexture(gl.TEXTURE_2D, k.tex); gl.uniform4f(u.uFoto, 1, 1, k.lw, k.lh); gl.uniform4f(u.uVida, k.vida, parado ? 0 : k.forca, (T * k.vel + k.n * 2.1) % 5000, 0); gl.uniform1f(u.uGiro, giro); gl.uniform1f(u.uZ, zz); gl.uniform1f(u.uFator, fator); gl.uniform1f(u.uCasa, casa); gl.uniform1f(u.uAgua, parado ? 0 : k.agua); gl.uniform1f(u.uBrilho, k.titulo ? c.brilho * .35 : c.brilho);
      if (k.reflexo && o < .5) quadro(true); quadro(false);
      if (o < .01 && fixo) gl.uniform3f(u.uCam, cam.x, cam.y, z3);
    });
    return nomes;
  }
  const planoAberto = (i, N) => N > 1 ? ABERTA.z + (i / (N - 1) - .5) * ABERTA.fundo * Math.min(1, .45 + N / 14) : ABERTA.z;
  function encaixar(c, cam, N, z3) {
    if (aberto < .002) return [1, 0, 0];
    const p = []; for (const i of [0, N - 1]) for (const x of [-.5, .5]) for (const y of [-.5, .5]) p.push(projeta(x * ABERTA.w, y * ABERTA.h, planoAberto(i, N), [1, 0, 0], ABERTA.rx + giroX, ABERTA.ry + giroY, 0, 0, 0, 1));
    const xs = p.map((q) => q[0] - vw / 2), ys = p.map((q) => q[1] - vh / 2), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    const k = Math.min(vw * .9 / (x1 - x0), vh * .74 / (y1 - y0)); return [mix(1, k, aberto), -(x0 + x1) / 2 * k * aberto, (-(y0 + y1) / 2 * k + vh * .01) * aberto];
  }
  function projeta(x, y, z, [enc, ox, oy], rx, ry, cx, cy, cz, o = aberto) {
    const piv = mix(-.4, ABERTA.z, o); let X = x - cx, Y = y - cy, Z = z + cz - piv, c = Math.cos(ry), s = Math.sin(ry);[X, Z] = [c * X - s * Z, s * X + c * Z]; c = Math.cos(rx); s = Math.sin(rx);[Y, Z] = [c * Y - s * Z, s * Y + c * Z]; const d = 1 - (Z + piv);
    return [vw / 2 + X * caixa * enc / d + ox, vh / 2 - Y * caixa * enc / d + oy];
  }
  function pontinhos(c, corte, dens, op) {
    const po = c.poeira; if (!dens && !po || parado) return; const u = PP.u; gl.useProgram(PP.p); gl.bindVertexArray(pontos); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.uniform2f(u.uRes, tela.width, tela.height); gl.uniform4f(u.uP, viagem, rol / vh * .1, dens, po * op); gl.uniform1f(u.uT, tempo() % 3000); gl.uniform1f(u.uPx, nitidez * Math.min(1.1, vh / 900)); gl.uniform3f(u.uCorte, corte ? 1 : 0, -1, corte?.[1] ?? 0); gl.uniform4f(u.uLuz, luz.x, 1 - luz.y, emPe ? .27 : .4, c.lanterna ? op : 0);
    gl.drawArrays(gl.POINTS, 0, N_PONTOS);
  }
  function acabamento(raio, corte, c, forcaLuz) {
    const u = PA.u; gl.useProgram(PA.p); gl.bindVertexArray(cheio); gl.uniform2f(u.uRes, tela.width, tela.height); gl.uniform3f(u.uCorte, corte ? 1 : 0, 0, corte?.[1] ?? 0); gl.uniform1f(u.uT, tempo() % 600); gl.uniform1f(u.uRaio, raio * (1 - aberto)); gl.uniform1f(u.uVin, .42 * (1 - aberto)); gl.uniform4f(u.uLuz, luz.x, 1 - luz.y, emPe ? .27 : .4, forcaLuz * (1 - aberto)); gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  let etiquetas = [], lentos = 0, medidos = 0;
  const painel = document.createElement("div"); painel.className = "camadas-nomes"; painel.setAttribute("aria-hidden", "true"); document.body.append(painel);
  function quadro(agora) {
    requestAnimationFrame(quadro);
    if (document.hidden) return;
    const dt = Math.min(.05, (agora - ultimo) / 1000 || .016); ultimo = agora;
    if (dt > .024 && !foto && !fila.length && !carregando) lentos++; if (++medidos === 90) { if (lentos > 55 && nitidez > 1) { nitidez = Math.max(1, nitidez - .25); medir(); } medidos = lentos = 0; } // aparelho lento: menos nitidez
    const passo = foto || parado ? 1 : 1 - Math.pow(.0015, dt), antes = rol;
    rol += (scrollY - rol) * passo; if (Math.abs(scrollY - rol) < .05) rol = scrollY; mx += (alvoX - mx) * .05; my += (alvoY - my) * .05; viagem += (rol - antes) / vh * .42;
    aberto += ((querAberto ? 1 : 0) - aberto) * (foto || parado ? 1 : 1 - Math.pow(.006, dt)); if (aberto < .002 && !querAberto) { aberto = 0; giroX = giroY = 0; } if (aberto > .999) aberto = 1;
    if (!luz.mexeu && !foto) { const T = tempo(); luz.ax = .5 + .3 * Math.sin(T * .42); luz.ay = .46 + .2 * Math.sin(T * .63 + 1); } luz.x += (luz.ax - luz.x) * .09; luz.y += (luz.ay - luz.y) * .09;
    fila.shift()?.();
    // quais cenas aparecem agora
    let A = null, B = null, u = 0, sobra = -Infinity;
    for (const c of cenas) if (c.prox && rol > c.b && rol < c.prox.a) { A = c; B = c.prox; u = ent((rol - c.b) / (c.prox.a - c.b)); }
    if (!A) for (const c of cenas) { const v = Math.min(rol + vh, c.topo + c.alt) - Math.max(rol, c.topo); if (v > sobra) { sobra = v; A = c; } }
    if (!A) return;
    const naTela = B || sobra > 0, perto = naTela || sobra > -vh,  dona = B && u > .5 ? B : A, p = ent((rol - A.a) / (A.b - A.a));
    pedirFotos(dona); pedirFotos(A); for (const n of [1, 2]) if (!carregando) pedirFotos(cenas[A.i + n]);
    textos();
    const fim = raiz.scrollHeight - innerHeight, pp = dona === B ? 0 : p;
    const ma = medida(A), mb = medida(B), med = !naTela || !ma ? null : B ? mix(ma[1], mb?.[0] ?? ma[1], u) : mix(ma[0], ma[1], p);
    dispatchEvent(new CustomEvent("camadas", { detail: { medida: med, total: fim > 0 ? ent(rol / fim) : 0, cena: naTela ? dona.el : null, anda: pp, passa: B ? u : 0, proxima: B?.el, visivel: B ? 1 : ent(sobra / vh), noTopo: rol + 1 >= cenas[0].topo && cenas.some((c) => rol + 40 >= c.topo && rol + 40 < c.topo + c.alt) ? dona.el : null } }));
    if (!gl) return naTela && pintar(A, B, u, p);
    if (!naTela && (querAberto || aberto)) { abrir(false); aberto = 0; }
    if (!perto) { if (etiquetas.length) etiquetar([]); return; }
    if (querAberto && Math.abs(scrollY - rolAoAbrir) > 60) abrir(false);
    gl.viewport(0, 0, tela.width, tela.height); const molhada = [A, B].find((c) => c && !c.ar), base = B && A.ar !== B.ar ? molhada.cor : A.ar && linhaDagua(A.ant, A) ? A.ant.cor : mix3(A.cor, B ? B.cor : A.cor, u), e = 1 - aberto; gl.clearColor(mix(.012, base[0], e), mix(.03, base[1], e), mix(.045, base[2], e), 1); gl.clear(gl.COLOR_BUFFER_BIT);
    let nomes = [];
    if (aberto > .01) { nomes = desenharCena(dona, dona === B ? 0 : p, 1, 0, null, 1); }
    else {
      // quem está no ar e quem está na água, quando a linha d'água aparece
      const ar = A.ar ? A : B?.ar ? B : null, dagua = ar ? (ar.prox && linhaDagua(ar, ar.prox) ? ar.prox : ar.ant && linhaDagua(ar.ant, ar) ? ar.ant : null) : null;
      if (ar && dagua && !parado) {
        if (dagua === ar.prox) pedirFotos(dagua);
        const descendo = dagua === ar.prox, q = B ? u : 0, pronto = entra(dagua) ? 1 : 0; dagua.nivel = mix(dagua.nivel ?? 0, pronto, foto ? 1 : .03);
        const n = descendo ? (B ? mix(.17, 1.12, rampa(q, 0, 1)) : mix(.07, .17, p)) : B ? mix(1.12, .1, rampa(q, 0, 1)) : mix(.1, .06, p), nivel = mix(-.08, n, dagua.nivel);
        if (descendo) { desenharCena(ar, B ? 1 : p, 1, q, [1, nivel], 1); desenharCena(dagua, 0, B ? mix(.12, 1, rampa(q, 0, 1)) : .12 * p, 0, [-1, nivel], 1); }
        else { desenharCena(ar, B ? 0 : p, B ? q : 1, 0, [1, nivel], 1); desenharCena(dagua, 1, 1, B ? q : 1, [-1, nivel], 1); }
        const c = [0, nivel]; pontinhos(dagua, c, ent(dagua.bolhas + (B ? Math.sin(q * Math.PI) * .65 : 0)), 1); acabamento(dagua.luz, c, dagua, 0);
      } else if (B) {
        if (parado) { desenharCena(B, 0, 1, 0, null, 1); desenharCena(A, 1, 1, 0, null, 1 - u); }
        else { desenharCena(B, 0, rampa(u, .2, 1.04), 0, null, 1); desenharCena(A, 1, 1, u, null, 1); }
        pontinhos(dona, null, A.ar && B.ar ? 0 : ent(mix(A.bolhas, B.bolhas, u) + Math.sin(u * Math.PI) * .25), 1); acabamento(mix(A.luz, B.luz, u), null, dona, (A.lanterna ? 1 - u : 0) + (B.lanterna ? rampa(u, .5, 1) : 0));
      } else { desenharCena(A, p, 1, 0, null, 1); pontinhos(A, null, A.bolhas, 1); acabamento(A.luz, null, A, A.lanterna ? 1 : 0); }
    }
    etiquetar(nomes);
  }
  let pintado = "";
  function pintar(A, B, u, p) {
    const chave = [A.i, B?.i, u.toFixed(2), p.toFixed(2)].join(); if (chave === pintado) return; pintado = chave;
    plano.globalAlpha = 1; plano.fillStyle = `rgb(${(B || A).cor.map((v) => v * 255)})`; plano.fillRect(0, 0, tela.width, tela.height);
    for (const [c, q, op] of B ? [[B, 0, 1], [A, 1, 1 - u]] : [[A, p, 1]]) for (const k of c.camadas) {
      if (!k.tex) continue; const [x, y, w, h] = k.rect.map((v) => v * caixa);
      plano.globalAlpha = op * (k.aparece ? rampa(q, ...k.aparece) : 1) * (k.some ? 1 - rampa(q, ...k.some) : 1); plano.drawImage(k.tex, vw / 2 + x - w / 2, vh / 2 - y - h / 2, w, h);
    }
  }
  const mix3 = (a, b, t) => a.map((v, i) => mix(v, b[i], t));
  function textos() {
    for (const c of cenas) {
      if (!c.sobre) continue; const ini = c.ant ? c.topo - vh * .02 : -1e9, o = (c.ant ? rampa(rol, ini, c.a + vh * .1) : 1) * (c.prox ? 1 - rampa(rol, c.b - vh * .02, c.b + vh * .18) : 1) * (1 - rampa(aberto, 0, .4)), p = ent((rol - c.a) / (c.b - c.a));
      c.sobre.style.opacity = o.toFixed(3); c.sobre.style.visibility = o < .02 ? "hidden" : "";
      for (const { e, a, s } of c.tempos) { const q = (a ? rampa(p, ...a) : 1) * (s ? 1 - rampa(p, ...s) : 1); e.style.opacity = q.toFixed(3); e.style.visibility = q < .02 ? "hidden" : ""; }
    }
  }
  function etiquetar(nomes) {
    while (etiquetas.length < nomes.length) { const e = document.createElement("span"); painel.append(e); etiquetas.push(e); }
    etiquetas.forEach((e, i) => { const n = nomes[i]; e.style.opacity = n?.[0] ? rampa(aberto, .7, 1) : 0; if (n) { e.textContent = n[0]; e.style.transform = `translate(${n[1][0].toFixed(1)}px,${n[1][1].toFixed(1)}px)`; } });
  }

  /* ---------- ver as camadas: botão com data-ver-camadas, ou a tecla C ---------- */
  function abrir(v = !querAberto) {
    if (!gl) return;
    querAberto = v; rolAoAbrir = scrollY; raiz.classList.toggle("camadas-abertas", v); document.querySelectorAll("[data-ver-camadas]").forEach((b) => b.setAttribute("aria-pressed", v));
  }
  document.addEventListener("click", (e) => { if (e.target.closest("[data-ver-camadas]")) abrir(); });
  addEventListener("keydown", (e) => { if (e.target.closest?.("input,textarea,select,dialog")) return; if (e.key === "c" || e.key === "C") abrir(); if (e.key === "Escape" && querAberto) abrir(false); });
  let puxa = null, rolAoAbrir = 0;
  addEventListener("pointerdown", (e) => { if (querAberto && !e.target.closest("button,a")) puxa = [e.clientX, e.clientY, giroX, giroY]; });
  addEventListener("pointerup", () => puxa = null); addEventListener("pointercancel", () => puxa = null);
  addEventListener("pointermove", (e) => {
    if (puxa) { giroY = ent(puxa[3] + (e.clientX - puxa[0]) / vw * 1.6, -1.5, .5); giroX = ent(puxa[2] + (e.clientY - puxa[1]) / vh * .9, -.4, .5); }
    if (e.pointerType === "mouse" && !parado) { alvoX = e.clientX / vw - .5; alvoY = e.clientY / vh - .5; }
    luz.mexeu = true; luz.ax = e.clientX / vw; luz.ay = e.clientY / vh;
  });
  addEventListener("touchmove", (e) => { const t = e.touches[0]; luz.mexeu = true; luz.ax = t.clientX / vw; luz.ay = t.clientY / vh - .08; }, { passive: true });

  if (gl) {
    montar();
    tela.addEventListener("webglcontextlost", (e) => e.preventDefault());
    tela.addEventListener("webglcontextrestored", () => { montar(); for (const c of cenas) for (const k of c.camadas) { k.tex = null; k.pedida = false; k.chave = ""; } medir(); });
  }
  {
    let largura = innerWidth; addEventListener("resize", () => { if (innerWidth !== largura || matchMedia("(pointer: fine)").matches) { largura = innerWidth; medir(); } });
    medir(); document.fonts?.ready.then(() => { for (const c of cenas) for (const k of c.camadas) k.chave = ""; medir(); }); addEventListener("load", medir); requestAnimationFrame(quadro);
  }
  // para a conferência: em que ponto da rolagem cada cena chega, começa, anda e termina; e se as fotos já chegaram
  // e onde está o título de uma cena parada, em px: [x, y, largura, altura]
  const titulos = (id) => (cenas.find((c) => c.el.id === id)?.camadas ?? []).filter((k) => k.titulo && k.casa).map((k) => [vw / 2 + (k.casa[0] - k.casa[2] / 2) * caixa, vh / 2 - (k.casa[1] + k.casa[3] / 2) * caixa, k.casa[2] * caixa, k.casa[3] * caixa]);
  window.camadas = { momentos, abrir, carregando: () => carregando + fila.length, luz, titulos, esconderTitulo: (x) => { semTitulo = x; } };
})();
