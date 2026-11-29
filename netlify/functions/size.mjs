import { lookupSize, NotFoundError, PRODUCT_PATH_RE } from '../../lib/eshop.mjs';

const WEEK_S = 7 * 24 * 60 * 60;

function json(status, payload, headers = {}) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', ...headers },
  });
}

// Erros não entram no cache do CDN; só respostas de sucesso.
const NO_STORE = { 'Cache-Control': 'no-store' };

export default async (req) => {
  const path = new URL(req.url).searchParams.get('path') || '';
  if (!PRODUCT_PATH_RE.test(path)) {
    return json(400, { error: 'caminho de produto inválido' }, NO_STORE);
  }
  try {
    const result = await lookupSize(path.endsWith('/') ? path : `${path}/`);
    return json(200, { ...result, fetchedAt: new Date().toISOString() }, {
      // o navegador sempre revalida; o CDN da Netlify guarda por 7 dias (tamanhos mudam com updates)
      'Cache-Control': 'public, max-age=0, must-revalidate',
      'Netlify-CDN-Cache-Control': `public, durable, s-maxage=${WEEK_S}, stale-while-revalidate=86400`,
      'Netlify-Vary': 'query=path',
    });
  } catch (err) {
    if (err instanceof NotFoundError) {
      return json(404, { error: 'produto não encontrado na eShop' }, NO_STORE);
    }
    console.error('falha ao obter tamanho', path, err);
    return json(502, { error: 'não foi possível ler a página da eShop' }, NO_STORE);
  }
};

export const config = { path: '/api/size' };
