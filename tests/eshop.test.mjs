import test from 'node:test';
import assert from 'node:assert/strict';
import { parseProduct, sumBundleSizes, lookupSize, NotFoundError, PRODUCT_PATH_RE } from '../lib/eshop.mjs';

function pageWith(state) {
  const data = { props: { pageProps: { initialApolloState: state } } };
  return `<html><script id="__NEXT_DATA__" type="application/json">${JSON.stringify(data)}</script></html>`;
}

const gamePage = (sku, romSizes, extra = {}) => pageWith({
  ROOT_QUERY: { 'product({"input":{"urlKey":"x"}})': { __ref: `Product:${sku}` } },
  [`Product:${sku}`]: { sku, softwareDetails: { romSizes }, ...extra },
});

test('lê o tamanho total por plataforma do produto da página, não dos relacionados', () => {
  const html = pageWith({
    ROOT_QUERY: { 'product({"input":{"urlKey":"jogo"}})': { __ref: 'Product:{"sku":"1"}' } },
    'Product:{"sku":"1"}': { sku: '1', softwareDetails: { romSizes: [
      { platform: 'HAC', totalRomSize: '100', estimatedRomSize: '999' },
      { platform: 'BEE', totalRomSize: '200', estimatedRomSize: null },
    ] } },
    'Product:{"sku":"2"}': { sku: '2', softwareDetails: { romSizes: [{ platform: 'BEE', totalRomSize: '5' }] } },
  });
  assert.deepEqual(parseProduct(html), { sku: '1', sizes: { switch1: 100, switch2: 200 }, contents: [] });
});

test('ignora plataformas sem tamanho', () => {
  assert.deepEqual(parseProduct(gamePage('1', [{ platform: 'HAC', totalRomSize: null }])).sizes, {});
});

test('página sem __NEXT_DATA__ é erro', () => {
  assert.throws(() => parseProduct('<html></html>'));
});

test('soma de pacote usa o tamanho de Switch 1 para itens sem versão de Switch 2', () => {
  assert.deepEqual(sumBundleSizes([{ switch1: 10, switch2: 20 }, { switch1: 3 }]), { switch1: 13, switch2: 23 });
  assert.deepEqual(sumBundleSizes([{ switch2: 5 }, { switch1: 1 }]), { switch2: 6 });
});

// Bug: pacotes (ex.: Just Dance 2026 Edition) apareciam como "Sem versão para este console".
test('pacote sem tamanho próprio soma os produtos incluídos', async () => {
  const pages = {
    '/pt-br/store/products/just-dance-2026-edition-switch/': pageWith({
      ROOT_QUERY: { 'product(x)': { __ref: 'B' } },
      B: { sku: '77', softwareDetails: { romSizes: null }, softwareContents: [{ __ref: 'G' }, { __ref: 'D' }] },
      G: { sku: '71', urlKey: 'just-dance-free-experience-switch' },
      D: { sku: '75', urlKey: 'just-dance-2026-edition-70050000058674-switch' },
    }),
    '/pt-br/store/products/just-dance-free-experience-switch/': gamePage('71', [
      { platform: 'HAC', totalRomSize: '1368391680' }, { platform: 'BEE', totalRomSize: '2478833664' },
    ]),
    '/pt-br/store/products/just-dance-2026-edition-70050000058674-switch/': gamePage('75', [
      { platform: 'HAC', totalRomSize: '3145728' }, { platform: 'BEE', totalRomSize: '3145728' },
    ]),
  };
  const fakeFetch = async (url) => {
    const html = pages[new URL(url).pathname];
    return { ok: Boolean(html), status: html ? 200 : 404, text: async () => html };
  };
  const result = await lookupSize('/pt-br/store/products/just-dance-2026-edition-switch/', fakeFetch);
  assert.deepEqual(result, { sku: '77', sizes: { switch1: 1371537408, switch2: 2481979392 } });
});

test('produto inexistente vira NotFoundError', async () => {
  const fakeFetch = async () => ({ ok: false, status: 404, text: async () => '' });
  await assert.rejects(lookupSize('/pt-br/store/products/nao-existe/', fakeFetch), NotFoundError);
});

test('aceita só caminhos de produto da loja brasileira', () => {
  for (const path of ['/pt-br/store/products/mario-kart-world-switch-2/', '/pt-br/store/products/abc']) {
    assert.ok(PRODUCT_PATH_RE.test(path), path);
  }
  for (const path of ['https://evil.com/', '/pt-br/store/products/../x', '//evil.com/pt-br/store/products/a/', '/en-us/store/products/a/']) {
    assert.ok(!PRODUCT_PATH_RE.test(path), path);
  }
});
