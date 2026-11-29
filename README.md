# NXSpace

**English** · [Português](README.pt-BR.md)

**Will your games fit?** Build your Nintendo Switch or Switch 2 game list and find out whether everything fits in internal storage or which microSD card to buy.

🔗 **https://nxspace.netlify.app**

## Features

- Search games straight from the eShop catalog, including new releases.
- Game sizes are fetched automatically, bundles included.
- Tell it how you own each game: **digital**, **cartridge**, **Game-Key Card** or **cartridge + extra download** (e.g. a language pack). Only what gets installed counts.
- Separates the games you **own** from the ones you **want**, and owned games take space first.
- Accounts for the fact that each game must fit entirely in one place (internal storage or a card).
- Suggests the smallest microSD card that solves it, with headroom for updates.
- Available in English and Portuguese (follows the browser language), works on mobile, light and dark themes. Your list is stored only in your browser.

## How it works

Search and sizes come from the public pages of the Brazilian eShop (sizes are practically the same across regions). Each game is only looked up when someone adds it, and the result is cached for 7 days to keep requests to the store to a minimum. No personal data is collected or sent to any server.

## Running locally

Requires Node 20+. There are no dependencies to install: the Netlify CLI runs through `npx`, pinned to a version.

```sh
npm run dev    # http://localhost:8888 (site + /api/size function)
npm test
```

## Deploying

The site is hosted on Netlify. Tests run before every deploy and on GitHub Actions on every push.

```sh
npx netlify-cli@27.20.1 login   # once
npm run deploy
```

## Structure

```
public/                      static site (HTML, CSS and JS, no build step; strings in i18n.js)
netlify/functions/size.mjs   /api/size endpoint
lib/eshop.mjs                reads the game size
tests/                       tests (node:test)
```

## Legal notice

NXSpace is an independent, non-commercial project, not affiliated with, sponsored or endorsed by Nintendo. Nintendo, Nintendo Switch, Nintendo Switch 2, and game names, images and trademarks belong to their respective owners and are shown only to identify the products. Sizes are informational and may change with updates.

If you represent a rights holder and want something removed, please open an [issue](https://github.com/fxcosta/nxspace/issues).

## License

The code is licensed under [MIT](LICENSE). The license does not cover trademarks, names, images or other third-party content shown by the site.

## Author

Made by [@fxcosta](https://github.com/fxcosta).
