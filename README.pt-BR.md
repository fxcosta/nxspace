# NXSpace

[English](README.md) · **Português**

**Será que seus jogos cabem?** Monte sua lista de jogos do Nintendo Switch ou Switch 2 e descubra se tudo cabe na memória interna ou qual cartão microSD comprar.

🔗 **https://nxspace.netlify.app**

## Funcionalidades

- Busca de jogos direto no catálogo da eShop brasileira, com lançamentos.
- Tamanho de cada jogo obtido automaticamente, inclusive de pacotes.
- Indica como você tem cada jogo: **digital**, **cartucho**, **Game-Key Card** ou **cartucho + download extra** (ex.: pacote de tradução). Só o que é instalado conta.
- Separa o que você **tem** do que você **quer**, e os jogos que você já tem ocupam espaço primeiro.
- Leva em conta que cada jogo precisa caber inteiro num único lugar (memória interna ou cartão).
- Sugere o menor cartão microSD que resolve, com margem para atualizações.
- Em português e inglês (detecta o idioma do navegador), funciona no celular e tem tema claro e escuro. A lista fica salva só no seu navegador.

## Como funciona

A busca e os tamanhos vêm das páginas públicas da eShop brasileira. Cada jogo é consultado só quando alguém o adiciona, e o resultado fica em cache por 7 dias, para manter o acesso à loja no mínimo. Nenhum dado pessoal é coletado ou enviado a servidores.

## Rodar localmente

Requer Node 20+. Não há dependências para instalar: o CLI da Netlify roda via `npx`, com versão fixada.

```sh
npm run dev    # http://localhost:8888 (site + função /api/size)
npm test
```

## Publicar

O site é hospedado na Netlify. Os testes rodam antes de cada deploy e no GitHub Actions a cada push.

```sh
npx netlify-cli@27.20.1 login   # uma vez
npm run deploy
```

## Estrutura

```
public/                      site estático (HTML, CSS e JS sem build; textos em i18n.js)
netlify/functions/size.mjs   endpoint /api/size
lib/eshop.mjs                leitura do tamanho do jogo
tests/                       testes (node:test)
```

## Aviso legal

NXSpace é um projeto independente e sem fins comerciais, sem vínculo, patrocínio ou aprovação da Nintendo. Nintendo, Nintendo Switch, Nintendo Switch 2 e nomes, imagens e marcas de jogos pertencem aos seus respectivos donos e aparecem só para identificar os produtos. Os tamanhos são informativos e podem mudar com atualizações.

Se você representa algum detentor de direitos e quer que algo seja removido, abra uma [issue](https://github.com/fxcosta/nxspace/issues).

## Licença

O código está sob a licença [MIT](LICENSE). Ela não se aplica a marcas, nomes, imagens ou outros conteúdos de terceiros exibidos pelo site.

## Autor

Feito por [@fxcosta](https://github.com/fxcosta).
