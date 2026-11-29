'use strict';

const { GIB, OWNERSHIP } = window.Calc;
const STRINGS = window.I18N_STRINGS;
const STORAGE_KEY = 'switch-storage-planner:v1'; // chave antiga mantida para não perder listas salvas
const LANG_KEY = 'nxspace:lang';

const CONSOLES = {
  switch2: { label: 'Switch 2', platform: 'switch2', internalGB: 256, reservedGB: 10 },
  oled: { label: 'Switch OLED', platform: 'switch1', internalGB: 64, reservedGB: 6 },
  switch1: { label: 'Switch', platform: 'switch1', internalGB: 32, reservedGB: 6 },
  lite: { label: 'Switch Lite', platform: 'switch1', internalGB: 32, reservedGB: 6 },
};

const CARD_SIZES_GB = [64, 128, 256, 512, 1000, 1500, 2000];

// Busca pública da eShop (mesma chave de leitura que o site nintendo.com usa no navegador).
const ALGOLIA = {
  url: 'https://U3B6GR4UA3-dsn.algolia.net/1/indexes/store_game_pt_br/query',
  appId: 'U3B6GR4UA3',
  apiKey: 'a29c6927638bfd8cee23993e51e721c9',
};
const STORE_BASE = 'https://www.nintendo.com';
const THUMB_TRANSFORM = 'c_fill,w_96,h_96/f_auto/q_auto';
const WIDE_TRANSFORM = 'c_fill,w_480,h_270/f_auto/q_auto';
const SEARCH_DEBOUNCE_MS = 250;
const SIZE_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
const TIGHT_FREE_RATIO = 0.05; // abaixo de 5% livre, avisa que está no limite

const ICONS = {
  check: '<path d="M4 12.5 9.5 18 20 6.5"/>',
  heart: '<path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  alert: '<path d="M12 8v5M12 16.5v.5"/><circle cx="12" cy="12" r="9"/>',
  info: '<path d="M12 11v6M12 7.5v.5"/><circle cx="12" cy="12" r="9"/>',
};

const state = loadState();
let lang = detectLang();

// ---------- idioma ----------

/**
 * Idioma inicial: escolha salva ou, sem ela, o primeiro idioma suportado entre as preferências
 * do navegador (navigator.languages). Não usa geolocalização.
 */
function detectLang() {
  try {
    const saved = localStorage.getItem(LANG_KEY);
    if (saved && STRINGS[saved]) return saved;
  } catch (err) {
    console.warn('Não foi possível ler o idioma salvo', err);
  }
  const prefs = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || ''];
  for (const pref of prefs) {
    const code = pref.toLowerCase().split('-')[0];
    if (STRINGS[code]) return code;
  }
  return 'en';
}

function t(key, ...args) {
  const value = STRINGS[lang][key] ?? STRINGS.en[key] ?? key;
  return typeof value === 'function' ? value(...args) : value;
}

function locale() {
  return lang === 'pt' ? 'pt-BR' : 'en-US';
}

function setLang(next) {
  if (!STRINGS[next] || next === lang) return;
  lang = next;
  try {
    localStorage.setItem(LANG_KEY, next);
  } catch (err) {
    console.warn('Não foi possível salvar o idioma', err);
  }
  renderAll();
}

/** Textos fixos do HTML: data-i18n (conteúdo) e data-i18n-attr="atributo:chave;..." */
function applyStaticText() {
  document.documentElement.lang = locale();
  document.title = t('meta.title');
  for (const node of document.querySelectorAll('[data-i18n]')) node.textContent = t(node.dataset.i18n);
  for (const node of document.querySelectorAll('[data-i18n-attr]')) {
    for (const pair of node.dataset.i18nAttr.split(';')) {
      const [attr, key] = pair.split(':');
      node.setAttribute(attr, t(key));
    }
  }
  for (const button of document.querySelectorAll('#lang-switch [data-lang]')) {
    button.setAttribute('aria-pressed', String(button.dataset.lang === lang));
  }
}

// ---------- utilidades ----------

function newId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

function formatGB(bytes) {
  const gb = bytes / GIB;
  const digits = gb >= 100 || gb === 0 ? 0 : 1;
  return `${gb.toLocaleString(locale(), { minimumFractionDigits: digits, maximumFractionDigits: digits })} GB`;
}

function formatCard(gb) {
  return Calc.formatCard(gb, locale());
}

function el(tag, props = {}, children = []) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (key === 'class') node.className = value;
    else if (key === 'text') node.textContent = value;
    else if (key === 'dataset') Object.assign(node.dataset, value);
    else if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else if (key in node && key !== 'list') node[key] = value;
    else node.setAttribute(key, value);
  }
  for (const child of [].concat(children)) {
    if (child !== null && child !== undefined && child !== false) {
      node.append(child instanceof Node ? child : document.createTextNode(String(child)));
    }
  }
  return node;
}

/** Ícones são constantes do próprio código, nunca dados externos. */
function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = ICONS[name];
  return svg;
}

const $ = (id) => document.getElementById(id);

// ---------- estado ----------

function defaultState() {
  const c = CONSOLES.switch2;
  return {
    console: 'switch2',
    internalGB: c.internalGB,
    reservedGB: c.reservedGB,
    marginPct: 15,
    includeWish: true,
    filter: 'all',
    cards: [],
    games: [],
  };
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return { ...defaultState(), ...JSON.parse(raw) };
  } catch (err) {
    console.warn('Não foi possível ler o estado salvo', err);
  }
  return defaultState();
}

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (err) {
    console.warn('Não foi possível salvar o estado', err);
  }
}

// ---------- regra de cálculo ----------

function platform() {
  return CONSOLES[state.console].platform;
}

function hasNoStoreSize(game) {
  return game.manualBytes == null && game.sizeStatus === 'ok' && (!game.sizes || !Object.keys(game.sizes).length);
}

/** Tamanho do jogo instalado no console escolhido (bytes), ou null se não houver. */
function baseBytes(game) {
  if (game.manualBytes != null) return game.manualBytes;
  return Calc.sizeForPlatform(game.sizes, platform());
}

function requiredBytes(game) {
  return Calc.requiredBytes({
    baseBytes: baseBytes(game), ownership: game.ownership, extraGB: game.extraGB, marginPct: state.marginPct,
  });
}

function isCounted(game) {
  return game.status === 'owned' || state.includeWish;
}

function computePlan() {
  const devices = Calc.buildDevices(state).map((d, i) => ({
    ...d, label: i === 0 ? t('device.internal') : `microSD ${state.cards.length > 1 ? `${i} ` : ''}· ${formatCard(state.cards[i - 1].gb)}`,
  }));
  const items = state.games.filter(isCounted).map((g) => ({ game: g, bytes: requiredBytes(g), priority: g.status === 'owned' ? 1 : 0 }));
  const { free, placement, overflow } = Calc.allocate(items, devices);
  const deviceOf = new Map();
  for (const [deviceId, placed] of placement) for (const item of placed) deviceOf.set(item.game.id, deviceId);
  return { devices, items, free, placement, overflow, deviceOf };
}

// ---------- renderização: console ----------

function renderConsole() {
  $('model-picker').replaceChildren(...Object.entries(CONSOLES).map(([key, c]) => el('button', {
    type: 'button', class: 'model', role: 'radio', 'aria-checked': String(state.console === key),
    onclick: () => selectConsole(key),
  }, [
    el('span', { class: 'model-name', text: c.label }),
    el('span', { class: 'model-cap', text: t('setup.internal', c.internalGB) }),
    el('span', { class: 'model-check' }, icon('check')),
  ])));
  $('internal-gb').value = state.internalGB;
  $('reserved-gb').value = state.reservedGB;
  $('margin-pct').value = state.marginPct;
  $('include-wish').checked = state.includeWish;
  $('console-hint').textContent = t(`hint.${platform()}`);
  renderCards();
}

function selectConsole(key) {
  const c = CONSOLES[key];
  Object.assign(state, { console: key, internalGB: c.internalGB, reservedGB: c.reservedGB });
  renderConsole();
  commit({ games: true });
}

function renderCards() {
  const cardType = t(platform() === 'switch2' ? 'cards.express' : 'cards.regular');
  $('card-hint').textContent = state.cards.length > 1 ? `${cardType} · ${t('cards.singleSlot')}` : cardType;
  $('card-list').replaceChildren(
    ...state.cards.map((card, i) => el('li', { class: 'chip' }, [
      `microSD${state.cards.length > 1 ? ` ${i + 1}` : ''}`,
      el('select', {
        'aria-label': t('cards.capacity', i + 1),
        onchange: (e) => { card.gb = Number(e.target.value); commit({ cards: true }); },
      }, CARD_SIZES_GB.map((gb) => el('option', { value: gb, text: formatCard(gb), selected: gb === card.gb }))),
      el('button', {
        class: 'icon-btn', type: 'button', title: t('cards.remove'), 'aria-label': t('cards.removeN', i + 1),
        onclick: () => { state.cards = state.cards.filter((c) => c !== card); commit({ cards: true }); },
      }, icon('x')),
    ])),
    el('li', {}, el('button', {
      type: 'button', class: 'chip-add', text: t(state.cards.length ? 'cards.addMore' : 'cards.addFirst'),
      onclick: () => { state.cards.push({ id: newId(), gb: 256 }); commit({ cards: true }); },
    })),
  );
}

// ---------- renderização: jogos ----------

const tileRefs = new Map();

function renderTabs() {
  const counts = {
    all: state.games.length,
    owned: state.games.filter((g) => g.status === 'owned').length,
    wish: state.games.filter((g) => g.status === 'wish').length,
  };
  $('tabs').replaceChildren(...['all', 'owned', 'wish'].map((key) => el('button', {
    type: 'button', class: 'tab', role: 'tab', 'aria-selected': String(state.filter === key),
    onclick: () => { state.filter = key; commit({ games: true }); },
  }, [t(`tab.${key}`), el('span', { class: 'count', text: counts[key] })])));
}

function renderGames() {
  tileRefs.clear();
  renderTabs();
  const visible = state.games.filter((g) => state.filter === 'all' || g.status === state.filter);
  $('game-grid').replaceChildren(...visible.map(renderTile));
  const empty = $('empty');
  empty.hidden = visible.length > 0;
  empty.querySelector('p').replaceChildren(
    el('strong', { text: t(state.games.length ? 'empty.tabTitle' : 'empty.noneTitle') }),
    t(state.games.length ? 'empty.tabText' : 'empty.noneText'),
  );
}

function renderTile(game) {
  const image = game.imageWide || game.image;
  const media = el('div', { class: 'tile-media' }, [
    image ? el('img', { src: image, alt: '', loading: 'lazy' }) : el('div', { class: 'tile-ph', text: game.title.slice(0, 1).toUpperCase() }),
    el('div', { class: 'tile-badges' }, [
      game.platform ? el('span', { class: `pill ${game.platform === 'switch2' ? 'pill-s2' : ''}`, text: game.platform === 'switch2' ? 'Switch 2' : 'Switch' }) : el('span', { class: 'pill', text: t('tile.manual') }),
      game.kind === 'upgrade' ? el('span', { class: 'pill', text: t('tile.upgrade') }) : null,
    ]),
    el('button', {
      class: 'icon-btn tile-remove', type: 'button', title: t('tile.remove'), 'aria-label': t('tile.removeGame', game.title),
      onclick: () => { state.games = state.games.filter((g) => g !== game); commit({ games: true }); },
    }, icon('x')),
  ]);

  const toggle = el('div', { class: 'toggle', role: 'group', 'aria-label': t('tile.status') },
    [['owned', 'check'], ['wish', 'heart']].map(([value, ic]) => el('button', {
      type: 'button', 'aria-pressed': String(game.status === value), dataset: { v: value },
      onclick: () => { game.status = value; commit({ games: true }); },
    }, [icon(ic), t(`tab.${value}`)])));

  const extraText = () => t(`extra.${OWNERSHIP[game.ownership].extra}`);
  const extraLabel = el('span', { text: extraText() });
  const fields = el('div', { class: 'tile-fields' }, [
    el('label', { class: 'mini' }, [
      t('tile.format'),
      el('select', {
        onchange: (e) => { game.ownership = e.target.value; extraLabel.textContent = extraText(); commit(); },
      }, Object.keys(OWNERSHIP).map((key) => el('option', { value: key, text: t(`own.${key}`), selected: key === game.ownership }))),
    ]),
    el('label', { class: 'mini' }, [
      extraLabel,
      el('span', { class: 'input-unit' }, [
        el('input', {
          type: 'number', min: '0', step: '0.1', inputmode: 'decimal', value: game.extraGB || '', placeholder: '0',
          oninput: (e) => { game.extraGB = Number(e.target.value) || 0; commit(); },
        }),
        el('em', { text: 'GB' }),
      ]),
    ]),
  ]);

  // quando a eShop não informa o tamanho, a pessoa digita
  const manualSize = el('label', { class: 'mini', hidden: true }, [
    t('tile.manualSize'),
    el('span', { class: 'input-unit' }, [
      el('input', {
        type: 'number', min: '0', step: '0.1', inputmode: 'decimal', placeholder: '0',
        value: game.manualBytes != null ? +(game.manualBytes / GIB).toFixed(1) : '',
        oninput: (e) => { game.manualBytes = e.target.value === '' ? null : Math.round(Number(e.target.value) * GIB); commit(); },
      }),
      el('em', { text: 'GB' }),
    ]),
  ]);

  const meta = el('div', { class: 'meta' });
  const where = el('span', { class: 'where' });
  const use = el('span', { class: 'use' });

  const tile = el('article', { class: 'tile' }, [
    media,
    el('div', { class: 'tile-body' }, [
      el('h3', { class: 'tile-title' }, game.url
        ? el('a', { href: game.url, target: '_blank', rel: 'noopener', text: game.title, title: t('tile.open') })
        : game.title),
      meta, toggle, fields, manualSize,
    ]),
    el('div', { class: 'tile-foot' }, [where, use]),
  ]);
  tileRefs.set(game.id, { tile, meta, where, use, manualSize });
  return tile;
}

// ---------- renderização: resumo ----------

function renderComputed() {
  const plan = computePlan();
  const { devices, items, free, placement, overflow, deviceOf } = plan;
  const deviceById = new Map(devices.map((d) => [d.id, d]));

  for (const game of state.games) {
    const refs = tileRefs.get(game.id);
    if (!refs) continue;
    const base = baseBytes(game);
    const bytes = requiredBytes(game);
    const counted = isCounted(game);
    const unknown = game.sizeStatus === 'error' || hasNoStoreSize(game);
    refs.tile.classList.toggle('is-wish', game.status === 'wish');
    refs.manualSize.hidden = !unknown;

    refs.meta.className = 'meta';
    if (game.sizeStatus === 'loading') {
      refs.meta.replaceChildren(el('span', { class: 'loading-dots', text: t('meta.loading') }));
    } else if (game.sizeStatus === 'error' && game.manualBytes == null) {
      refs.meta.classList.add('is-error');
      // listas salvas por versões antigas guardavam a mensagem pronta em vez do código
      const code = STRINGS.en[`err.${game.sizeError}`] ? game.sizeError : 'unknown';
      refs.meta.textContent = t('meta.error', t(`err.${code}`));
    } else if (hasNoStoreSize(game)) {
      refs.meta.classList.add('is-error');
      refs.meta.textContent = t('meta.noStoreSize');
    } else if (base == null) {
      refs.meta.classList.add('is-error');
      refs.meta.textContent = t('meta.noVersion');
    } else {
      refs.meta.textContent = t('meta.game', formatGB(base));
    }

    refs.use.textContent = formatGB(bytes);
    if (!counted) {
      refs.where.className = 'where is-off';
      refs.where.replaceChildren(el('span', { text: t('where.off') }));
    } else if (bytes === 0) {
      refs.where.className = 'where is-off';
      refs.where.replaceChildren(el('span', { text: t(game.sizeStatus === 'loading' ? 'where.calculating' : 'where.noSpace') }));
    } else if (deviceOf.has(game.id)) {
      refs.where.className = 'where';
      refs.where.replaceChildren(
        el('i', { class: 'dot', style: `background:var(--series-${game.status === 'owned' ? 'owned' : 'wish'})` }),
        el('span', { text: deviceById.get(deviceOf.get(game.id)).label }),
      );
    } else {
      refs.where.className = 'where is-over';
      refs.where.replaceChildren(icon('alert'), el('span', { text: t('where.over') }));
    }
  }

  renderVerdict(plan);
  renderRecommendation(plan);
  renderMeters(devices, placement, free);
  renderMobileBar(plan);
}

function renderVerdict({ items, free, overflow }) {
  const verdict = $('verdict');
  const totalFree = [...free.values()].reduce((a, b) => a + b, 0);
  const totalUsed = items.reduce((a, i) => a + i.bytes, 0);
  const margin = Number(state.marginPct) || 0;

  if (!items.length) {
    verdict.className = 'verdict idle';
    verdict.replaceChildren(
      el('span', { class: 'verdict-badge' }, [icon('info'), t('verdict.idle')]),
      el('div', { class: 'hero-num' }, [formatGB(totalFree), el('small', { text: t('verdict.free') })]),
      el('div', { class: 'verdict-sub', text: t('verdict.idleText') }),
    );
  } else if (!overflow.length) {
    const capacity = totalFree + totalUsed;
    const tight = totalFree < capacity * TIGHT_FREE_RATIO;
    verdict.className = `verdict ${tight ? 'tight' : 'ok'}`;
    verdict.replaceChildren(
      el('span', { class: 'verdict-badge' }, tight ? [icon('alert'), t('verdict.tight')] : [icon('check'), t('verdict.ok')]),
      el('div', { class: 'hero-num' }, [formatGB(totalFree), el('small', { text: t('verdict.spare') })]),
      el('div', { class: 'verdict-sub', text: t('verdict.okText', items.length, formatGB(totalUsed), margin) }),
    );
  } else {
    const missing = overflow.reduce((a, i) => a + i.bytes, 0);
    verdict.className = 'verdict bad';
    verdict.replaceChildren(
      el('span', { class: 'verdict-badge' }, [icon('alert'), t('verdict.bad')]),
      el('div', { class: 'hero-num' }, [formatGB(missing), el('small', { text: t('verdict.noRoom') })]),
      el('div', { class: 'verdict-sub', text: t('verdict.badText', overflow.length) }),
    );
  }
}

function renderRecommendation({ items, overflow }) {
  const box = $('recommend');
  if (!overflow.length) { box.replaceChildren(); return; }
  const rec = Calc.recommendCard(items, state);
  const type = platform() === 'switch2' ? 'microSD Express' : 'microSD';
  const list = el('ul', {}, overflow.slice(0, 4).map((i) => el('li', { text: `${i.game.title} · ${formatGB(i.bytes)}` })));
  if (overflow.length > 4) list.append(el('li', { text: t('rec.more', overflow.length - 4) }));

  if (!rec) {
    box.replaceChildren(el('div', { class: 'rec' }, [
      el('div', { class: 'rec-title', text: t('rec.none') }),
      list,
    ]));
    return;
  }
  const replacing = state.cards.length > 0;
  box.replaceChildren(el('div', { class: 'rec' }, [
    el('div', { class: 'rec-title' }, [
      t(replacing ? 'rec.replace' : 'rec.solve'),
      el('strong', { text: t('rec.card', type, formatCard(rec)) }),
    ]),
    list,
    el('button', {
      type: 'button', class: 'btn btn-primary', text: t(replacing ? 'rec.btnReplace' : 'rec.btnAdd'),
      // o console tem um só slot: a sugestão é sempre um cartão único
      onclick: () => { state.cards = [{ id: newId(), gb: rec }]; commit({ cards: true }); },
    }),
  ]));
}

function renderMeters(devices, placement, free) {
  $('meters').replaceChildren(...devices.map((d) => {
    const placed = placement.get(d.id);
    const pct = (bytes) => `${Math.max(0, (bytes / d.total) * 100)}%`;
    const owned = placed.filter((i) => i.game.status === 'owned').reduce((a, i) => a + i.bytes, 0);
    const wish = placed.filter((i) => i.game.status !== 'owned').reduce((a, i) => a + i.bytes, 0);
    // jogos que tenho primeiro, depois os desejados; cada segmento é um jogo
    const ordered = [...placed].sort((a, b) => (a.game.status === 'owned' ? 0 : 1) - (b.game.status === 'owned' ? 0 : 1) || b.bytes - a.bytes);
    return el('div', { class: 'meter' }, [
      el('div', { class: 'meter-head' }, [
        el('span', { class: 'meter-name', text: d.label }),
        el('span', { class: 'meter-free' }, [el('b', { text: formatGB(free.get(d.id)) }), t('meter.freeOf', formatGB(d.capacity))]),
      ]),
      el('div', { class: 'bar', role: 'img', 'aria-label': t('meter.aria', d.label, formatGB(owned), formatGB(wish), formatGB(free.get(d.id))) }, [
        d.reserved ? el('span', { class: 'seg-reserved', style: `width:${pct(d.reserved)}`, dataset: { tip: `${t('meter.reserved')}|${formatGB(d.reserved)}` } }) : null,
        ...ordered.map((item) => el('span', {
          class: item.game.status === 'owned' ? 'seg-owned' : 'seg-wish',
          style: `width:${pct(item.bytes)}`,
          dataset: { tip: `${item.game.title}|${formatGB(item.bytes)}` },
        })),
      ]),
      el('div', { class: 'meter-cap' }, [
        el('span', {}, [el('i', { class: 'sw sw-owned' }), t('meter.owned', formatGB(owned))]),
        el('span', {}, [el('i', { class: 'sw sw-wish' }), t('meter.wish', formatGB(wish))]),
      ]),
    ]);
  }));
}

function renderMobileBar({ items, free, overflow }) {
  const bar = $('mobile-bar');
  const totalFree = [...free.values()].reduce((a, b) => a + b, 0);
  const ok = !overflow.length;
  const text = !items.length
    ? t('mobile.free', formatGB(totalFree))
    : ok ? t('mobile.ok', formatGB(totalFree)) : t('mobile.bad', overflow.length);
  bar.replaceChildren(
    el('i', { class: 'mb-dot', style: `background:${!items.length ? 'var(--text-3)' : ok ? 'var(--good)' : 'var(--critical)'}` }),
    el('span', { class: 'mb-text', text }),
    el('span', { class: 'mb-cta', text: t('mobile.cta') }),
  );
}

function renderAll() {
  applyStaticText();
  renderConsole();
  renderGames();
  renderComputed();
  renderResults();
}

function commit({ cards = false, games = false } = {}) {
  saveState();
  if (cards) renderCards();
  if (games) renderGames();
  renderComputed();
}

// ---------- tooltip das barras ----------

function bindTooltip() {
  const tip = $('tip');
  const meters = $('meters');
  meters.addEventListener('pointermove', (e) => {
    const seg = e.target.closest('[data-tip]');
    if (!seg) { tip.hidden = true; return; }
    const [title, size] = seg.dataset.tip.split('|');
    tip.replaceChildren(el('b', { text: title }), ` · ${size}`);
    tip.hidden = false;
    const x = Math.min(e.clientX + 12, window.innerWidth - tip.offsetWidth - 8);
    tip.style.left = `${x}px`;
    tip.style.top = `${e.clientY - tip.offsetHeight - 12}px`;
  });
  meters.addEventListener('pointerleave', () => { tip.hidden = true; });
}

// ---------- busca (eShop ao vivo) e tamanho (sob demanda) ----------

let results = [];
let activeIndex = -1;
let searchTimer = null;
let searchSeq = 0;

/** A busca devolve ora um public id do Cloudinary, ora uma URL /image/fetch/ completa. */
function imageUrl(image, transform) {
  const id = image && typeof image === 'object' ? image.publicId : image;
  if (!id) return null;
  const fetchPrefix = 'https://assets.nintendo.com/image/fetch/';
  if (id.startsWith(fetchPrefix)) {
    const source = id.slice(fetchPrefix.length).split('https://').pop();
    return `${fetchPrefix}${transform}/https://${source}`;
  }
  if (id.startsWith('http')) return id;
  return `https://assets.nintendo.com/image/upload/${transform}/${id}`;
}

async function searchStore(query) {
  // jogos de Switch 1 também rodam no Switch 2; no Switch 1, só o que tem versão de Switch 1
  const platformFilter = platform() === 'switch2' ? '' : ' AND corePlatforms:"Nintendo Switch"';
  const res = await fetch(ALGOLIA.url, {
    method: 'POST',
    headers: { 'X-Algolia-Application-Id': ALGOLIA.appId, 'X-Algolia-API-Key': ALGOLIA.apiKey },
    body: JSON.stringify({
      query,
      hitsPerPage: 12,
      filters: `NOT topLevelFilters:"Conteúdo extra"${platformFilter}`,
      attributesToRetrieve: ['sku', 'title', 'url', 'platformCode', 'productImageSquare', 'productImage', 'topLevelFilters'],
      attributesToHighlight: [],
    }),
  });
  if (!res.ok) throw new Error(`busca respondeu ${res.status}`);
  const data = await res.json();
  return data.hits.filter((h) => h.url && h.title).map((h) => ({
    sku: h.sku,
    title: h.title,
    path: h.url,
    url: STORE_BASE + h.url,
    platform: h.platformCode === 'NINTENDO_SWITCH_2' ? 'switch2' : 'switch1',
    kind: (h.topLevelFilters || []).includes('Pacote de melhoria') ? 'upgrade' : 'game',
    image: imageUrl(h.productImageSquare || h.productImage, THUMB_TRANSFORM),
    imageWide: imageUrl(h.productImage || h.productImageSquare, WIDE_TRANSFORM),
  }));
}

function scheduleSearch() {
  clearTimeout(searchTimer);
  const query = $('search').value.trim();
  if (!query) { results = []; renderResults(); return; }
  searchTimer = setTimeout(async () => {
    const seq = ++searchSeq;
    renderResults(t('search.loading'));
    try {
      const found = await searchStore(query);
      if (seq !== searchSeq) return; // resposta de uma busca antiga
      results = found;
      activeIndex = results.length ? 0 : -1;
      renderResults();
    } catch (err) {
      console.error('Falha na busca da eShop', err);
      if (seq === searchSeq) renderResults(t('search.error'));
    }
  }, SEARCH_DEBOUNCE_MS);
}

function renderResults(message) {
  const box = $('results');
  const input = $('search');
  const open = Boolean(input.value.trim()) && document.activeElement === input;
  box.hidden = !open;
  input.setAttribute('aria-expanded', String(open));
  if (!open) return;
  if (message || !results.length) {
    box.replaceChildren(el('li', { class: 'r-none', text: message || t('search.none') }));
    return;
  }
  const added = new Set(state.games.map((g) => g.path));
  box.replaceChildren(...results.map((hit, i) => el('li', {
    role: 'option', id: `opt-${i}`, 'aria-selected': String(i === activeIndex),
    onmousedown: (e) => { e.preventDefault(); addFromSearch(hit); },
  }, [
    hit.image ? el('img', { src: hit.image, alt: '', loading: 'lazy' }) : el('span', { class: 'thumb-ph' }),
    el('span', { class: 'r-title' }, [
      hit.title,
      el('span', { class: 'r-sub' }, [
        el('span', { class: `pill ${hit.platform === 'switch2' ? 'pill-s2' : ''}`, text: hit.platform === 'switch2' ? 'Switch 2' : 'Switch' }),
        hit.kind === 'upgrade' ? el('span', { class: 'pill', text: t('tile.upgrade') }) : null,
        added.has(hit.path) ? el('span', { class: 'pill', text: t('search.added') }) : null,
      ]),
    ]),
    el('span', { class: 'r-add', 'aria-hidden': 'true', text: '+' }),
  ])));
  input.setAttribute('aria-activedescendant', activeIndex >= 0 ? `opt-${activeIndex}` : '');
  box.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
}

function addFromSearch(hit) {
  const game = {
    id: newId(), sku: hit.sku, title: hit.title, image: hit.image, imageWide: hit.imageWide, url: hit.url, path: hit.path,
    platform: hit.platform, kind: hit.kind, sizes: null,
    ownership: 'digital', extraGB: 0, status: 'wish',
  };
  state.games.unshift(game);
  if (state.filter === 'owned') state.filter = 'all';
  $('search').value = '';
  results = [];
  renderResults();
  commit({ games: true });
  loadSize(game);
}

class SizeError extends Error {
  constructor(code) {
    super(code);
    this.code = code;
  }
}

/** Pede o tamanho à função /api/size, que lê a página do produto na eShop. */
async function loadSize(game) {
  game.sizeStatus = 'loading';
  commit();
  try {
    if (location.protocol === 'file:') throw new SizeError('file');
    const params = new URLSearchParams({ path: game.path });
    const res = await fetch(`/api/size?${params}`);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new SizeError(data.error || 'unknown');
    game.sizes = data.sizes;
    game.sizesFetchedAt = Date.now();
    game.sizeStatus = 'ok';
    delete game.sizeError;
  } catch (err) {
    console.error('Falha ao obter tamanho', game.title, err);
    game.sizeStatus = 'error';
    // guarda o código, não a mensagem, para a tradução acompanhar a troca de idioma
    game.sizeError = err instanceof SizeError ? err.code : err instanceof TypeError ? 'offline' : 'unknown';
  }
  commit();
}

/** Busca de novo o que ficou pela metade, veio vazio ou está velho (tamanhos mudam com atualizações). */
function refreshStaleSizes() {
  for (const game of state.games) {
    if (!game.path) continue;
    const empty = !game.sizes || !Object.keys(game.sizes).length;
    const stale = empty || !game.sizesFetchedAt || Date.now() - game.sizesFetchedAt > SIZE_MAX_AGE_MS;
    if (game.sizeStatus !== 'ok' || stale) loadSize(game);
  }
}

// ---------- eventos ----------

function bindEvents() {
  for (const [id, key] of [['internal-gb', 'internalGB'], ['reserved-gb', 'reservedGB'], ['margin-pct', 'marginPct']]) {
    $(id).addEventListener('input', (e) => { state[key] = Number(e.target.value) || 0; commit(); });
  }
  $('include-wish').addEventListener('change', (e) => { state.includeWish = e.target.checked; commit(); });
  $('lang-switch').addEventListener('click', (e) => {
    const button = e.target.closest('[data-lang]');
    if (button) setLang(button.dataset.lang);
  });

  const input = $('search');
  input.addEventListener('input', scheduleSearch);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!results.length) return;
      activeIndex = (activeIndex + (e.key === 'ArrowDown' ? 1 : -1) + results.length) % results.length;
      renderResults();
    } else if (e.key === 'Enter' && results[activeIndex]) {
      e.preventDefault();
      addFromSearch(results[activeIndex]);
    } else if (e.key === 'Escape') {
      input.value = '';
      results = [];
      renderResults();
    }
  });
  input.addEventListener('blur', () => renderResults());
  input.addEventListener('focus', () => renderResults());

  const toggle = $('manual-toggle');
  const form = $('manual-form');
  toggle.addEventListener('click', () => {
    form.hidden = !form.hidden;
    toggle.setAttribute('aria-expanded', String(!form.hidden));
    if (!form.hidden) form.elements.namedItem('game-title').focus();
  });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    // form.title seria o atributo title do <form>, por isso elements.namedItem
    const title = form.elements.namedItem('game-title').value.trim();
    const gb = Number(form.elements.namedItem('game-gb').value);
    if (!title || !(gb >= 0)) return;
    state.games.unshift({ id: newId(), title, manualBytes: Math.round(gb * GIB), ownership: 'digital', extraGB: 0, status: 'wish' });
    form.reset();
    commit({ games: true });
  });

  // a barra fixa do celular some quando o resumo já está na tela
  const bar = $('mobile-bar');
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(([entry]) => bar.classList.toggle('is-hidden', entry.isIntersecting), { threshold: 0.15 })
      .observe($('summary'));
  }
}

renderAll();
bindEvents();
bindTooltip();
refreshStaleSizes();
