// Regras de cálculo de espaço. Sem DOM: usado pela página (window.Calc) e pelos testes (Node).
(function (root) {
  'use strict';

  // O console e a eShop mostram espaço em unidades binárias (GiB) chamando de "GB".
  // Capacidades de memória/cartão são nominais (decimais), como vêm na caixa.
  const GIB = 1024 ** 3;
  const NOMINAL_GB = 1e9;

  // countsBase: se o jogo base é instalado no armazenamento.
  const OWNERSHIP = {
    digital: { label: 'Digital', countsBase: true, extraLabel: 'Updates/DLC (GB)' },
    cart: { label: 'Cartucho', countsBase: false, extraLabel: 'Updates/DLC (GB)' },
    keycard: { label: 'Game-Key Card', countsBase: true, extraLabel: 'Updates/DLC (GB)' },
    cart_dl: { label: 'Cartucho + download', countsBase: false, extraLabel: 'Download extra (GB)' },
  };

  /** Tamanho do jogo para a plataforma do console. Switch 2 roda jogos de Switch 1. */
  function sizeForPlatform(sizes, platform) {
    const s = sizes || {};
    if (platform === 'switch2') return s.switch2 ?? s.switch1 ?? null;
    return s.switch1 ?? null;
  }

  function requiredBytes({ baseBytes, ownership, extraGB, marginPct }) {
    const base = OWNERSHIP[ownership].countsBase ? baseBytes || 0 : 0;
    const extra = (Number(extraGB) || 0) * GIB;
    return Math.round((base + extra) * (1 + (Number(marginPct) || 0) / 100));
  }

  function buildDevices({ internalGB, reservedGB, cards }) {
    const total = (Number(internalGB) || 0) * NOMINAL_GB;
    const reserved = (Number(reservedGB) || 0) * GIB;
    return [
      { id: 'internal', label: 'Memória interna', total, reserved, capacity: Math.max(0, total - reserved) },
      ...cards.map((c, i) => ({
        id: c.id, label: `Cartão ${i + 1} · ${formatCard(c.gb)}`,
        total: c.gb * NOMINAL_GB, reserved: 0, capacity: c.gb * NOMINAL_GB,
      })),
    ];
  }

  /**
   * Cada jogo precisa caber inteiro em um único dispositivo. Jogos com prioridade maior
   * (os que a pessoa já tem) entram primeiro; dentro da mesma prioridade, do maior para o menor,
   * sempre no dispositivo com mais espaço livre (equilibra e deixa espaço para os seguintes).
   * items: [{ bytes, priority?, ... }]
   */
  function allocate(items, devices) {
    const free = new Map(devices.map((d) => [d.id, d.capacity]));
    const placement = new Map(devices.map((d) => [d.id, []]));
    const overflow = [];
    const sorted = [...items].sort((a, b) => (b.priority || 0) - (a.priority || 0) || b.bytes - a.bytes);
    for (const item of sorted) {
      if (item.bytes === 0) continue;
      let best = null;
      for (const d of devices) {
        const f = free.get(d.id);
        if (f >= item.bytes && (best === null || f > free.get(best))) best = d.id;
      }
      if (best === null) {
        overflow.push(item);
      } else {
        free.set(best, free.get(best) - item.bytes);
        placement.get(best).push(item);
      }
    }
    return { free, placement, overflow };
  }

  /** Menor cartão único (o Switch tem um só slot) que faz tudo caber junto com a memória interna. */
  function recommendCard(items, { internalGB, reservedGB }, sizesGB = [128, 256, 512, 1000, 2000]) {
    for (const gb of sizesGB) {
      const devices = buildDevices({ internalGB, reservedGB, cards: [{ id: 'rec', gb }] });
      if (allocate(items, devices).overflow.length === 0) return gb;
    }
    return null;
  }

  function formatCard(gb) {
    return gb >= 1000 ? `${(gb / 1000).toLocaleString('pt-BR')} TB` : `${gb} GB`;
  }

  const api = { GIB, NOMINAL_GB, OWNERSHIP, sizeForPlatform, requiredBytes, buildDevices, allocate, recommendCard, formatCard };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Calc = api;
})(this);
