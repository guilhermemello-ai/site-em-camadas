# Site em camadas

Uma skill para o Claude Code que cria sites em 3D a partir de fotos. O Nano Banana 3 separa a foto em objetos, cada um ganha uma distância e um movimento, e a câmera anda entre eles quando a pessoa rola a página. Um botão abre a cena e mostra as camadas uma a uma.

Você descreve o site em português; o Claude planeja as cenas, gera as imagens, separa em camadas, monta a página, confere no computador e no celular e ajuda a publicar.

## Instalar

No Claude Code, digite:

```
/plugin marketplace add guilhermemello-ai/site-em-camadas
/plugin install site-em-camadas@guilhermemello-ai
```

Você também precisa do [Node.js](https://nodejs.org) 20 ou mais novo e do Chrome ou Edge.

## Usar

Abra uma pasta vazia no Claude Code e peça do seu jeito:

> Faz um site em camadas para a minha cafeteria. Tenho fotos do balcão e do cardápio. No fim, a pessoa chama no WhatsApp.

Ele pergunta o que faltar, mostra o plano das cenas e o custo, e só começa depois do seu OK.

## Quanto custa

| O quê | Quanto |
|---|---|
| A skill | nada |
| Claude Code | a sua assinatura do Claude |
| Imagens | de US$ 0,15 a 0,30 por cena e de US$ 1 a 1,50 por site, pelo [Kie](https://kie.ai). Com fotos suas, sai menos. Dá para fazer pelo app do Gemini, sem chave |
| Hospedagem | nada, no Cloudflare |
| Domínio | opcional |

## O que vem dentro

- `SKILL.md`: o passo a passo que o Claude segue.
- `scripts/camadas.mjs`: gera a cena, separa, mostra e exporta as camadas, e soma o custo.
- `scripts/conferir.mjs`: fotografa o site em cinco telas e aponta texto difícil de ler, botão que não recebe o clique, corte, erro e peso.
- `modelo/`: o motor 3D (um arquivo de estilo e um de código, sem biblioteca) e a estrutura da página.

## Quem fez

Guilherme Mello. Eu testo IA na prática no [YouTube](https://www.youtube.com/@guilhermemello_ai) e no [Instagram](https://www.instagram.com/guilhermemello.ai).

Licença MIT: pode usar, inclusive em site de cliente.
