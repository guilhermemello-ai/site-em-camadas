---
name: site-em-camadas
description: Cria um site de uma página em 3D a partir de fotos separadas em camadas. A câmera anda por dentro da foto conforme a pessoa rola, o título gigante fica no meio das camadas, os objetos têm movimento próprio e um botão abre a cena e mostra cada camada. Gera as imagens com o Nano Banana 3 ou usa as fotos da pessoa, separa em camadas, monta a página, confere em computador e celular e publica. Usar quando pedirem "site em camadas", "site 3D", "site com profundidade", "site animado na rolagem", "parallax" ou uma página de impacto para um negócio, produto, lugar ou evento.
license: MIT
---

# Site em camadas

Cada cena é uma foto separada em objetos. O motor põe cada objeto numa distância de verdade e move uma câmera entre eles conforme a pessoa rola. O 3D é da placa de vídeo, mas o material são imagens comuns: não precisa modelar nada, e o site abre no celular.

Fale com a pessoa na língua dela, sem jargão. Ela pode nunca ter feito um site.

`{skill}` é a pasta deste arquivo. Todos os comandos rodam na pasta do projeto.

## 1. Entender

Pergunte só o que falta, de uma vez e no máximo quatro coisas: o que é e para quem; o que a pessoa que visita deve fazer no fim (reservar, chamar no WhatsApp, comprar); se tem logo e fotos próprias; se já tem cor ou estilo. Se disserem "me surpreenda", decida e siga.

**Negócio de verdade:** produto, fachada, prato e gente saem das fotos da pessoa, nunca inventados. Preço, endereço, depoimento, número de clientes e prêmio só entram se ela informou. O que faltar vira pergunta, não texto de enfeite. Se o negócio for inventado, diga isso no rodapé.

## 2. Preparar

```bash
node -v                       # precisa do 20 ou mais novo; se faltar, a pessoa instala em nodejs.org
node "{skill}/scripts/camadas.mjs" comecar      # cria as pastas, o motor, a estrutura da página, o .gitignore e o .env
npm init -y && npm install -D sharp playwright-core
```

Os arquivos da skill são protegidos: não copie nem edite nada dentro dela, o `comecar` já traz tudo.

De onde vêm as imagens (explique e deixe a pessoa escolher):

| Caminho | Como | Custo |
|---|---|---|
| Kie | ela cria a chave em kie.ai/api-key e cola no arquivo `.env`, depois de `KIE_API_KEY=` | US$ 0,06 por cena, mais US$ 0,03 por objeto separado. Uma cena de cinco objetos sai por US$ 0,21; um site inteiro, de US$ 1 a 1,50 |
| App do Gemini | você escreve os pedidos; ela gera, pede "separe esta imagem em camadas: fundo, ..., ..." e salva os PNG em `bruto/` como `capa-0.png` (fundo), `capa-1.png`... | não usa chave; tem limite de uso |
| Fotos próprias | salvar em `bruto/capa.png`, deitada em 16:9, e ir direto para "separar" | só a separação |

Nunca peça a chave na conversa nem a mostre na tela: quem cola no `.env` é a pessoa. Se a `KIE_API_KEY` já estiver no ambiente, o `.env` não é criado.

## 3. Planejar as cenas antes de gastar

Escreva `cenas.md` com 4 a 7 cenas. Para cada uma: os objetos, do mais longe ao mais perto; onde cada um fica no quadro; que área fica vazia para o texto; o movimento da câmera; a frase. Mostre o plano e o custo estimado, e espere o OK antes da primeira geração.

**O que faz o 3D aparecer é a cena ter coisas em muitas distâncias.** Este é o ponto que mais separa um site impressionante de uma foto com zoom:
- **de 4 a 8 objetos por cena**, espalhados do fundo até quase encostar na lente;
- **objetos soltos no ar ou na água** (pássaro, folha, fruta, gota, peixe, fumaça, peça de um produto desmontado) separam muito melhor do que os que pisam no chão, porque nada denuncia a distância entre eles e o piso;
- **pelo menos um bem perto**, grande e cortado pela borda da tela;
- **pelo menos um que se sobreponha** a outro e ao título. Sem sobreposição, o olho não lê distância.

Se o tema só tem gente e coisa no chão, pense na versão dele que se desmonta no ar: o hambúrguer em camadas, o tênis aberto em peças, os ingredientes caindo na panela.

Uma boa sequência:
- **conta uma coisa só**, que avança: uma descida ao fundo do mar, uma receita que se monta, um dia que passa, um caminho da porta até a mesa;
- **abre com o assunto mais forte**, grande, com o nome atrás dele;
- **varia**: aberto, fechado, claro, escuro. Duas cenas seguidas não têm a mesma composição nem a mesma câmera;
- **tem um respiro**: uma cena só com título e fundo liso, sem foto nenhuma, antes ou depois da mais cheia;
- **tem um pico**, quase no fim: a cena mais cheia, ou a mesma cena da capa em outra hora (seção 8);
- **termina no pedido** (o botão), depois de uma parte prática e sem efeito: o que está incluso, preço, quando, onde.

## 4. Gerar

```bash
node "{skill}/scripts/camadas.mjs" gerar "descrição" --nome capa
```

Descreva em inglês, em frases. Monte o pedido nesta ordem:
1. **o estilo, igual em todas as cenas** (ex.: "35mm documentary photograph, natural light, humid haze, rich greens, fine film grain"). É o que faz o site parecer um ensaio só;
2. **longe**: o cenário e a luz;
3. **os objetos**, um por um: o que é, onde está no quadro, inteiro e nítido, com espaço em volta;
4. **perto da lente**: algo que pertence ao lugar, num canto ou dos dois lados;
5. **a área vazia** onde o texto vai morar ("the lower left corner is calm and empty");
6. "Everything in sharp focus, objects clearly separated from each other. No text."

A foto é sempre 16:9. Peça tudo em foco: o desfoque de perto quem faz é o motor, e objeto que já nasce borrado recorta mal.

Cada pedido leva de um a cinco minutos. Rode em segundo plano ou com limite de dez minutos, e não mande mais de dois ou três por comando.

**Abra cada imagem e olhe** antes de separar: assunto cortado, bicho ou mão com defeito, dois iguais como se fossem colados, objetos grudados um no outro. Refazer agora custa US$ 0,03 (`--refazer`).

## 5. Separar e exportar

```bash
node "{skill}/scripts/camadas.mjs" separar "o mais longe | ... | o mais perto" --nome capa
node "{skill}/scripts/camadas.mjs" ver --nome capa        # folha com as camadas sobre rosa: abra e olhe
node "{skill}/scripts/camadas.mjs" exportar --nome capa   # imprime as linhas prontas para colar na cena
```

- **O que se toca vai junto**: a onça com o tronco, a xícara com o pires. Separados, um desliza sobre o outro.
- Até 12 objetos, do mais longe ao mais perto. Cada descrição tem até 200 letras e diz onde o objeto está ("the striped fish on the upper right").
- **Grupo pequeno** (cardume, revoada) é um objeto só. Dois bichos grandes são dois.
- **Objeto cortado pela borda da foto**: escreva "exactly as cropped by the picture edges" e nunca "whole", senão ele inventa o resto.
- **Quando o da frente cobre o do meio**, o do meio pode vir com um furo. Gere a foto sem o da frente (`gerar "Remove the basket, keep everything else identical" --nome capa-sem --ref bruto/capa.png`) e tire dela só essa camada: `separar "the table" --nome capa --so 1 --de bruto/capa-sem.png`.
- `--so N` refaz uma camada, ou acrescenta uma nova (0 é o fundo). Para tirar do fundo algo que ficou nele, peça os dois: o objeto com um número novo e o fundo com `--so 0`.
- **Se o separar avisar que um recorte não bate com a foto**, a IA o redesenhou maior ou em outro lugar. Depois do exportar, troque o `data-em` dessa camada pelo que o aviso sugere e confira na tela, ou peça a camada de novo com `--so N`. Para conferir de novo: `encaixe --nome capa`.
- Na folha rosa, procure: pedaço faltando, contorno claro em volta, e resto do objeto no fundo. Se o fundo ficou com fantasma, refaça com uma descrição melhor (`--so 0`).

## 6. Montar a página

O `site/index.html` já traz a estrutura comentada: troque o conteúdo dele, e escreva `site/estilo.css` do zero. **Não edite `camadas.css` nem `camadas.js`.** Cole as linhas do `exportar` dentro da cena e ajuste três coisas em cada uma: a distância, o movimento próprio e a posição no celular.

```html
<section class="cena" id="capa" data-camera="entra .35" data-cor="#cdb89a" data-foco="55" style="--duracao:3">
  <i data-foto="img/capa-0.webp"></i>
  <h1 class="gigante" data-z="-1.1" data-y="35">Nome</h1>
  <i data-nome="gaivotas" data-foto="img/capa-1.webp" data-em="7 15 23" data-z="-.7" data-vida="flutua" data-anda="14 -7" data-em-pe="30 17 46"></i>
  <i data-nome="barco" data-foto="img/capa-2.webp" data-em="43 31 36" data-z="-.4" data-em-pe="66 54 92"></i>
  <div class="sobre"><p class="chamada">A frase.</p></div>
</section>
```

**Na cena**

| Atributo | O que faz |
|---|---|
| `data-camera="entra .35"` | o movimento e a força: `entra`, `sai`, `sobe`, `desce`, `direita`, `esquerda`, `parada`. Entre .1 (discreto) e .5 (forte) |
| `data-cor="#cdb89a"` | a cor do ar: o que está longe puxa para ela, e ela aparece enquanto carrega. Tire do horizonte da foto |
| `data-foco="55"` | onde está o assunto do fundo, de 0 a 100 na horizontal: a tela em pé recorta o fundo em volta desse ponto |
| `style="--duracao:3"` | quanto a cena dura, em telas de rolagem. De 2,3 a 4 |
| `data-poeira=".6"` | poeira no ar, de 0 a 1 |
| `data-agua="63"` | a água do fundo ondula abaixo desse ponto, em % da altura |
| `data-mar` | a cena é debaixo d'água: ligam luz, bolhas, partículas e o balanço dos objetos. Regule com `data-luz`, `data-bolhas`, `data-brilho` (o desenho da luz no fundo), de 0 a 1 |
| `data-lanterna` | a cena fica apagada, e o mouse ou o dedo vira a lanterna. Serve para uma só cena |

**Na camada**

| Atributo | O que faz |
|---|---|
| `data-em="x y largura"` | o lugar na foto, em %. Vem pronto, e pode mudar: aumentar a largura e deslocar é o jeito de trazer um objeto para perto sem gerar de novo |
| `data-z` | a distância. 0 é o plano do assunto, negativo é mais longe, 1 é a lente. Fundo fica em -2.4 sozinho; título, -1 a -1.4; assunto, -.5 a 0; perto, .2 a .45. Na cena parada nada muda de lugar, só quando a câmera anda |
| `data-vida` | movimento próprio: `flutua`, `asas`, `cauda-direita` e `cauda-esquerda` (a ponta que balança), `algas` (planta presa embaixo), `cardume`, `medusa`, `polvo`, `cobra`, `barco`, `agua`, `parado`. Força em `data-forca` (de .01 a .2) e ritmo em `data-vel` |
| `data-anda="x y z"` | quanto o objeto anda durante a cena: x para a direita e y para baixo, em % da foto, e z para perto da lente. É o que faz a baleia atravessar a tela. Ele passa pelo lugar do `data-em` no meio da cena; um quarto número muda esse momento (0 é o começo), e um quinto gira o objeto, em graus |
| `data-borda` | vem pronto: os lados em que o recorte toca a beirada da foto. Camada com `data-borda` não leva `data-anda` para longe dessa beirada, senão aparece o corte |
| `data-em-pe="x y largura"` | o lugar no **celular**: o centro do objeto e a largura, em % da tela. Quase toda camada solta precisa. Passar de 100 de largura é bom para o assunto |
| `data-reflexo=".4"` | espelha o objeto embaixo dele, para o que está sobre a água. `data-reflexo-pe` muda no celular |
| `data-aparece=".2 .5"` `data-some=".6 .62"` | o momento da cena em que surge e em que sai, de 0 a 1. Vale também nos textos dentro de `.sobre` |
| `data-nome` | o nome que aparece quando a cena se abre |

**Título** (`class="gigante"`): vive no meio das camadas e se ajusta à tela. A letra e a cor vêm do `estilo.css`. `data-y` é a altura do centro, em %; `data-largura` e `data-altura`, o máximo que ocupa, em %; no celular, `data-y-pe`, `data-largura-pe`, `data-altura-pe`, e `data-texto-pe="Sobe|devagar"` quebra em linhas.

**Passagem entre cenas:** é automática. Duas cenas seguidas se emendam com a câmera atravessando os objetos da primeira e saindo na segunda; entre uma cena de fora e uma com `data-mar`, sobe a linha d'água. Por isso, uma camada perto da lente no fim da cena deixa a passagem melhor.

**Ver as camadas:** qualquer botão com `data-ver-camadas` abre a cena em que a pessoa está e mostra cada camada separada, com o nome. Também pela tecla C. Deixe o botão à vista num canto: é a parte que as pessoas mostram umas às outras. Com a visão aberta, o `html` ganha a classe `camadas-abertas`.

### Design

- **O título gigante tem 1 ou 2 palavras** e os objetos cobrem um pedaço de uma ou duas letras, nunca a palavra inteira. Se não dá para ler em um segundo, tire o objeto da frente.
- **Uma família de letra**, com personalidade que combine com o assunto, de preferência com variação de largura. Para ter o arquivo: `npm install -D @fontsource-variable/nome-da-fonte` e copie de `node_modules/@fontsource-variable/nome-da-fonte/files/` o `...-latin-standard-normal.woff2` (peso e largura) ou o `...-latin-wght-normal.woff2` (só peso) para `site/fontes/`.
- **As cores saem das fotos**: uma clara para o texto, uma escura, uma de destaque só para o botão.
- **Uma frase por cena**, com fato concreto ("Até aqui você chega no primeiro dia, com um instrutor só seu"), não adjetivo. Se ela não se lê sobre a foto, ponha uma sombra suave só atrás dela; faixa escura na tela toda mata as cores. A frase fica na área vazia e **nunca encosta nas letras do título gigante**, no computador e no celular.
- **O que fica fixo na tela** (nome, botões) precisa ser lido em todas as cenas: dê um fundo próprio a ele.
- **Um detalhe que só este site tem**, ligado à história: a profundidade em metros, um relógio que anda com a rolagem, a temperatura do forno. O evento `camadas` entrega em `detail`: `cena`, `anda` (0 a 1 dentro dela), `proxima` e `passa` (na passagem), `visivel` e `total`. `cena` vem vazia na parte prática. Para um medidor (profundidade, hora, temperatura), ponha em cada cena a faixa dela, emendando na anterior (`data-medida="3 10"`, depois `data-medida="10 12"`), e mostre o `medida` que vem no mesmo evento: ele já anda sem voltar nas passagens.
- **O site abre com dois cliques**, direto do disco: nada de `fetch`, `type="module"` nem `preload` de fonte, que só funcionam publicados. As fotos, nesse caso, vêm do `fotos-local.js` que o `exportar` refaz sozinho; mudou uma foto, rode o `exportar`.
- **Fique longe da cara de IA**: três cartões iguais com ícone, 01/02/03, "role para descobrir", degradê roxo, texto em degradê, etiqueta pequena em maiúsculas acima de cada título, travessão, palavras como "experiência única", "imersivo" e "desvende".

## 7. Física: o que denuncia a colagem

Olhe cada cena por este lado antes de seguir, no computador e no celular:
- barco, boia e gente na água ficam com a base **abaixo** do horizonte. No celular o horizonte muda de altura, e o barco sai voando;
- bicho anda para o lado em que olha, e a cauda que balança é a de trás;
- o que está perto é maior e cobre o que está longe, nunca o contrário;
- a luz do objeto bate com a do fundo. Se não bate, gere a cena inteira e separe, em vez de juntar imagens diferentes.

## 8. A mesma cena em outra hora

```bash
node "{skill}/scripts/camadas.mjs" gerar "Turn this exact photograph into a deep night scene, same camera, same framing, same subject in the same pose, every object in exactly the same position. ..." --nome noite --ref bruto/capa.png
```

Pode ser uma cena só dela, perto do fim, que fecha a história onde começou. Ou a mudança acontece na frente da pessoa: separe com os **mesmos objetos** da capa e empilhe as duas versões de cada plano na mesma cena, com a mesma `data-em` e a mesma `data-z`. A de noite leva `data-aparece=".2 .6"`; os recortes de dia, `data-some=".6 .62"`; o fundo de dia fica como está. Serve também para vazio e cheio, cru e assado, antes e depois.

## 9. Conferir

```bash
node "{skill}/scripts/conferir.mjs"
```

Ele fotografa o site em cinco telas (leva uns minutos; enquanto ajusta, `--so celular` ou `--so computador` roda uma só; deixe as cinco para o fim), mede o contraste de cada texto contra o que está de fato atrás dele, testa se os botões recebem o clique, abre as camadas e aponta corte, erro e peso. **Corrija e rode de novo até zerar. Depois abra as cinco folhas de `conferencia/` e olhe de verdade**, com a lista da seção 7 na mão: a máquina não vê barco voando, título tapado nem duas cenas iguais. O celular é onde mais coisa dá errado.

Se a página tem pedido, formulário ou conta, faça você mesmo o caminho inteiro, no computador e no celular, antes de dizer que funciona.

O motor já cuida de quem pediu menos movimento no aparelho e de quem não tem placa de vídeo: nos dois casos as mesmas cenas aparecem paradas.

Mostre à pessoa: ela abre `site/index.html` com dois cliques.

## 10. Publicar (só quando a pessoa pedir)

A pasta `site/` é o site inteiro. No Cloudflare, arquivo parado é gratuito e uso comercial é permitido. Crie `wrangler.jsonc`:

```json
{ "name": "nome-do-site", "compatibility_date": "AAAA-MM-DD", "assets": { "directory": "./site" } }
```

```bash
npx wrangler login     # abre o navegador; a pessoa cria a conta ou entra
npx wrangler deploy    # devolve o endereço nome-do-site.<conta>.workers.dev
```

O `.assetsignore` que o `exportar` cria deixa o `fotos-local.js` de fora: ele é pesado e só serve para abrir do disco. Em outra hospedagem, não suba esse arquivo.

Domínio próprio: ela registra (o `.com.br`, no registro.br) e liga no painel do Cloudflare. No fim, conte quanto o site custou: `node "{skill}/scripts/camadas.mjs" custo`.

## Quando algo dá errado

| Sintoma | Conserto |
|---|---|
| parece foto com zoom | faltam objetos, ou os `data-z` estão próximos demais: espalhe de -1 a .45 e ponha algo perto da lente |
| um objeto escorrega no chão | separe junto com o que ele toca, ou aproxime o `data-z` dele do fundo |
| aparece a borda cortada de uma camada | tire o `data-anda`, diminua a força da câmera ou ponha o `data-borda` que falta |
| um objeto some ou borra antes da hora | está perto demais da lente: baixe o `data-z` ou a força da câmera |
| no celular o assunto sai cortado ou some | falta o `data-em-pe` |
| parece adesivo colado | `data-cor` errada, ou luz diferente da do fundo |
| aberto com dois cliques, as fotos não aparecem | falta o `fotos-local.js`: rode o `exportar` de qualquer cena |
| um pedido falhou no meio | rode o mesmo comando de novo, sem `--refazer`: só o que faltou é pedido |
| pesado ou lento | menos cenas, ou menos camadas que enchem a tela inteira |
