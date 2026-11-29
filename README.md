# NXSpace

**Será que seus jogos cabem?** Planejador de armazenamento para Nintendo Switch e Switch 2: escolha o console, adicione cartões microSD, monte a lista de jogos (tenho / quero) e veja se cabe tudo ou qual cartão comprar.

- Para cada jogo você indica como tem: **digital**, **cartucho** (só updates/DLC ocupam espaço), **Game-Key Card** (baixa o jogo inteiro) ou **cartucho + download** (ex.: pacote de tradução).
- Cada jogo precisa caber inteiro num único lugar (memória interna ou cartão). Os jogos que você já tem entram antes dos da lista de desejos.
- A lista fica salva no navegador (localStorage). Nada é guardado no servidor.

Projeto pessoal e não oficial, sem vínculo com a Nintendo.

## Rodar localmente

```sh
npm run dev      # netlify dev → http://localhost:8888 (site + função /api/size)
npm test
```

Precisa de Node 20+. Não há dependências instaladas: o CLI da Netlify roda via `npx`, com versão fixada no `package.json`.

## Publicar

```sh
npx netlify-cli@27.20.1 login   # uma vez
npm run deploy
```

## Estrutura

```
public/                  site estático (index.html, app.js, calc.js, style.css)
netlify/functions/size.mjs   GET /api/size?path=/pt-br/store/products/<slug>/
lib/eshop.mjs            leitura do tamanho na página da eShop (sem dependências)
tests/                   regra de cálculo e leitura da eShop (node:test)
```

## Como os dados são obtidos

- **Busca:** o navegador consulta direto a busca pública da eShop brasileira (Algolia, a mesma usada pelo nintendo.com). Sempre atual, inclui lançamentos.
- **Tamanho:** ao adicionar um jogo, a página chama `/api/size`. A função abre a página do produto na eShop e lê o "Tamanho do arquivo do jogo" (`softwareDetails.romSizes` no `__NEXT_DATA__`). A resposta fica 7 dias no CDN da Netlify, então cada jogo é consultado na Nintendo no máximo uma vez por semana, não importa quantas pessoas usem.
- **Pacotes** (ex.: *Just Dance 2026 Edition*, que junta o jogo base e o conteúdo da edição) não têm tamanho próprio na eShop. A função soma o tamanho dos produtos incluídos. Edições Deluxe, passes e DLCs sem tamanho informado pedem o valor manualmente.
- O navegador não lê a página da eShop diretamente porque ela não libera CORS. Por isso existe a função.
- Se a eShop mudar o formato da página, é no `parseProduct` de `lib/eshop.mjs` que vai quebrar. Até corrigir, dá para informar o tamanho manualmente.
