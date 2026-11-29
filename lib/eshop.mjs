// Leitura do tamanho de jogos nas páginas de produto da eShop brasileira.
// Sem dependências: usado pela Netlify Function e pelos testes.

export const STORE_BASE = 'https://www.nintendo.com';
const USER_AGENT = 'Mozilla/5.0 (compatible; NXSpace/1.0)';

// Só aceita páginas de produto da loja brasileira: o host é fixo e o caminho é validado (evita SSRF).
export const PRODUCT_PATH_RE = /^\/pt-br\/store\/products\/[a-z0-9][a-z0-9-]{0,150}\/?$/;
const NEXT_DATA_RE = /<script id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/;
const ROM_PLATFORMS = { HAC: 'switch1', BEE: 'switch2' };

export class NotFoundError extends Error {}

export function productPath(slug) {
  return `/pt-br/store/products/${slug}/`;
}

/** sku, tamanhos por plataforma (bytes) e, para pacotes, os slugs dos produtos incluídos. */
export function parseProduct(html) {
  const match = NEXT_DATA_RE.exec(html);
  if (!match) throw new Error('__NEXT_DATA__ não encontrado');
  const state = JSON.parse(match[1]).props.pageProps.initialApolloState;
  const rootKey = Object.keys(state.ROOT_QUERY || {}).find((k) => k.startsWith('product('));
  const product = rootKey ? state[state.ROOT_QUERY[rootKey].__ref] : null;
  if (!product) throw new Error('produto não encontrado no estado da página');

  const sizes = {};
  for (const rom of product.softwareDetails?.romSizes || []) {
    const key = ROM_PLATFORMS[rom.platform];
    // totalRomSize é o valor exibido em "Tamanho do arquivo do jogo"
    if (key && rom.totalRomSize) sizes[key] = Number(rom.totalRomSize);
  }

  const contents = [];
  for (const ref of product.softwareContents || []) {
    const slug = state[ref.__ref]?.urlKey;
    if (slug && PRODUCT_PATH_RE.test(productPath(slug))) contents.push(slug);
  }
  return { sku: product.sku ?? null, sizes, contents };
}

/** Soma os itens de um pacote. No Switch 2, item sem versão própria conta pelo tamanho de Switch 1. */
export function sumBundleSizes(parts) {
  if (!parts.length) return {};
  const total = {};
  if (parts.every((p) => 'switch1' in p)) {
    total.switch1 = parts.reduce((a, p) => a + p.switch1, 0);
  }
  if (parts.some((p) => 'switch2' in p) && parts.every((p) => 'switch2' in p || 'switch1' in p)) {
    total.switch2 = parts.reduce((a, p) => a + (p.switch2 ?? p.switch1), 0);
  }
  return total;
}

async function fetchProduct(path, fetchImpl) {
  const res = await fetchImpl(STORE_BASE + path, { headers: { 'User-Agent': USER_AGENT } });
  if (res.status === 404) throw new NotFoundError(path);
  if (!res.ok) throw new Error(`eShop respondeu ${res.status} para ${path}`);
  return parseProduct(await res.text());
}

/**
 * Tamanho do produto. Pacotes (ROM Bundle) não têm tamanho próprio: busca os itens
 * incluídos, um de cada vez, e soma.
 */
export async function lookupSize(path, fetchImpl = fetch) {
  const product = await fetchProduct(path, fetchImpl);
  let { sizes } = product;
  if (!Object.keys(sizes).length && product.contents.length) {
    const parts = [];
    for (const slug of product.contents) {
      parts.push((await fetchProduct(productPath(slug), fetchImpl)).sizes);
    }
    sizes = sumBundleSizes(parts);
  }
  return { sku: product.sku, sizes };
}
