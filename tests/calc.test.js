const test = require('node:test');
const assert = require('node:assert/strict');
const Calc = require('../public/calc.js');

const { GIB } = Calc;
const gb = (n) => n * GIB;

test('cartucho completo só ocupa updates/DLC; digital e Game-Key Card ocupam o jogo inteiro', () => {
  const base = { baseBytes: gb(40), extraGB: 2, marginPct: 0 };
  assert.equal(Calc.requiredBytes({ ...base, ownership: 'digital' }), gb(42));
  assert.equal(Calc.requiredBytes({ ...base, ownership: 'keycard' }), gb(42));
  assert.equal(Calc.requiredBytes({ ...base, ownership: 'cart' }), gb(2));
  assert.equal(Calc.requiredBytes({ ...base, ownership: 'cart_dl' }), gb(2));
});

test('margem para atualizações é aplicada sobre o total', () => {
  assert.equal(Calc.requiredBytes({ baseBytes: gb(10), ownership: 'digital', extraGB: 0, marginPct: 20 }), gb(12));
});

test('Switch 2 usa o tamanho de Switch 2 e cai para o de Switch 1; Switch 1 não roda jogo só de Switch 2', () => {
  assert.equal(Calc.sizeForPlatform({ switch1: 1, switch2: 2 }, 'switch2'), 2);
  assert.equal(Calc.sizeForPlatform({ switch1: 1 }, 'switch2'), 1);
  assert.equal(Calc.sizeForPlatform({ switch2: 2 }, 'switch1'), null);
});

test('memória interna desconta o reservado e usa capacidade nominal (decimal)', () => {
  const [internal, card] = Calc.buildDevices({ internalGB: 256, reservedGB: 10, cards: [{ id: 'c', gb: 512 }] });
  assert.equal(internal.capacity, 256e9 - gb(10));
  assert.equal(card.capacity, 512e9);
});

test('um jogo não pode ser dividido entre dispositivos, mesmo com espaço livre somado suficiente', () => {
  const devices = [
    { id: 'a', capacity: gb(30) },
    { id: 'b', capacity: gb(30) },
  ];
  const { overflow } = Calc.allocate([{ bytes: gb(40) }], devices);
  assert.equal(overflow.length, 1);
});

test('distribui do maior para o menor e encaixa tudo quando possível', () => {
  const devices = [
    { id: 'a', capacity: gb(50) },
    { id: 'b', capacity: gb(30) },
  ];
  const items = [{ bytes: gb(20) }, { bytes: gb(30) }, { bytes: gb(25) }];
  const { overflow, free } = Calc.allocate(items, devices);
  assert.equal(overflow.length, 0);
  assert.equal(free.get('a') + free.get('b'), gb(5));
});

test('jogos que a pessoa já tem entram antes dos da lista de desejos', () => {
  const devices = [{ id: 'a', capacity: gb(50) }];
  const owned = { bytes: gb(10), priority: 1 };
  const wish = { bytes: gb(45), priority: 0 };
  const { overflow } = Calc.allocate([wish, owned], devices);
  assert.deepEqual(overflow, [wish]);
});

test('recomenda o menor cartão único que resolve', () => {
  const items = [{ bytes: gb(200) }, { bytes: gb(200) }];
  // interna ~228 GiB livres: um jogo vai para a interna, o outro precisa de um cartão de 256 GB (~238 GiB)
  assert.equal(Calc.recommendCard(items, { internalGB: 256, reservedGB: 10 }), 256);
  assert.equal(Calc.recommendCard([{ bytes: gb(5000) }], { internalGB: 256, reservedGB: 10 }), null);
});
