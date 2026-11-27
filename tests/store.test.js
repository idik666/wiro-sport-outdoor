// Uji logika murni store.js (tanpa browser). Jalankan: node tests/store.test.js
const assert = require('assert');
global.window = undefined;
global.WIRO_CONFIG = {};
const mem = {};
global.localStorage = { getItem: k => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); }, removeItem: k => { delete mem[k]; } };
global.sessionStorage = { getItem: k => (k in mem ? mem[k] : null), setItem: (k, v) => { mem[k] = String(v); }, removeItem: k => { delete mem[k]; } };
require('../store.js');
const S = globalThis.Store;

let n = 0;
function t(name, fn) { fn(); n++; console.log('  ok -', name); }

t('normalizePhone: format Indonesia', () => {
  assert.strictEqual(S.normalizePhone('6285155025119'), '6285155025119');
  assert.strictEqual(S.normalizePhone('0851-5502-5119'), '6285155025119');
  assert.strictEqual(S.normalizePhone('+62 851 5502 5119'), '6285155025119');
  assert.strictEqual(S.normalizePhone('85155025119'), '6285155025119');
  assert.strictEqual(S.normalizePhone('123'), '');
  assert.strictEqual(S.normalizePhone('abc'), '');
});

t('default WhatsApp = nomor toko', () => {
  assert.strictEqual(S.DEFAULT_SETTINGS.whatsapp, '6285155025119');
});

t('escapeHtml mencegah injeksi', () => {
  assert.strictEqual(S.escapeHtml('<img src=x onerror=alert(1)>"\''), '&lt;img src=x onerror=alert(1)&gt;&quot;&#39;');
  assert.strictEqual(S.escapeHtml(null), '');
});

t('discountPercent', () => {
  assert.strictEqual(S.discountPercent({ price: 85, originalPrice: 100 }), 15);
  assert.strictEqual(S.discountPercent({ price: 100, originalPrice: 100 }), 0);
  assert.strictEqual(S.discountPercent({ price: 100, originalPrice: null }), 0);
  assert.strictEqual(S.discountPercent({ price: 100, originalPrice: 50 }), 0);
});

t('applyDiscount: dari harga normal, bukan bertumpuk', () => {
  const p = { id: 1, price: 100000, originalPrice: null };
  const a = S.applyDiscount(p, 10);
  assert.strictEqual(a.originalPrice, 100000);
  assert.strictEqual(a.price, 90000);
  const b = S.applyDiscount(a, 20); // basis tetap 100000
  assert.strictEqual(b.originalPrice, 100000);
  assert.strictEqual(b.price, 80000);
  assert.strictEqual(p.price, 100000, 'objek asli tidak berubah');
});

t('applyDiscount: validasi persen', () => {
  assert.throws(() => S.applyDiscount({ price: 1000 }, 0));
  assert.throws(() => S.applyDiscount({ price: 1000 }, 95));
  assert.throws(() => S.applyDiscount({ price: 1000 }, 'abc'));
});

t('removeDiscount', () => {
  const r = S.removeDiscount({ id: 1, price: 90, originalPrice: 100 });
  assert.strictEqual(r.originalPrice, null);
  assert.strictEqual(r.price, 90);
});

t('demo 300 produk, 6 kategori', () => {
  const d = S.generateDemo();
  assert.strictEqual(d.length, 300);
  assert.deepStrictEqual([...new Set(d.map(p => p.category))].sort(), [...S.CATEGORIES].sort());
  assert.strictEqual(new Set(d.map(p => p.id)).size, 300);
});

t('getRelated: tidak memuat produk sendiri, tanpa duplikat, stabil', () => {
  const d = S.generateDemo();
  const p = d[5];
  const r1 = S.getRelated(p, d, 4);
  const r2 = S.getRelated(p, d, 4);
  assert.strictEqual(r1.length, 4);
  assert.ok(r1.every(x => x.id !== p.id));
  assert.strictEqual(new Set(r1.map(x => x.id)).size, 4);
  assert.deepStrictEqual(r1.map(x => x.id), r2.map(x => x.id));
  assert.ok(r1.some(x => x.category !== p.category), 'ada produk dari kategori pelengkap');
});

t('getRelated: katalog kecil / kosong', () => {
  const p = { id: 1, category: 'Mimis' };
  assert.deepStrictEqual(S.getRelated(p, [p], 4), []);
  const other = { id: 2, category: 'Mimis' };
  assert.strictEqual(S.getRelated(p, [p, other], 4).length, 1);
});

(async () => {
  await S.ready;
  let list = await S.getProducts();
  assert.strictEqual(list.length, 300); n++; console.log('  ok - getProducts seed 300');

  const added = await S.addProducts([{ name: 'Uji', category: 'Mimis', price: 1000 }, { name: 'Uji2', category: 'Pompa', price: 2000 }]);
  assert.strictEqual(added.length, 2);
  assert.notStrictEqual(added[0].id, added[1].id);
  list = await S.getProducts();
  assert.strictEqual(list.length, 302); n++; console.log('  ok - addProducts');

  await S.updateProducts([{ ...added[0], price: 1500 }]);
  list = await S.getProducts();
  assert.strictEqual(list.find(p => p.id === added[0].id).price, 1500); n++; console.log('  ok - updateProducts');

  await S.deleteProducts([added[0].id, added[1].id]);
  list = await S.getProducts();
  assert.strictEqual(list.length, 300); n++; console.log('  ok - deleteProducts');

  await S.deleteAll();
  assert.strictEqual((await S.getProducts()).length, 0);
  assert.strictEqual(mem['catalog_wiro_initialized_v3'], 'true', 'kosong tidak memicu seed ulang');
  n++; console.log('  ok - deleteAll tidak memunculkan demo lagi');

  const s = await S.getSettings();
  assert.strictEqual(s.whatsapp, '6285155025119');
  await S.saveSettings({ ...s, whatsapp: '628111222333' });
  assert.strictEqual((await S.getSettings()).whatsapp, '628111222333'); n++; console.log('  ok - settings simpan/baca');

  await assert.rejects(() => S.auth.login('admin', 'salah'));
  await S.auth.login('admin', 'admin123');
  assert.strictEqual(await S.auth.isLoggedIn(), true);
  await S.auth.changePassword('passwordbaru1');
  await S.auth.logout();
  assert.strictEqual(await S.auth.isLoggedIn(), false);
  await assert.rejects(() => S.auth.login('admin', 'admin123'));
  await S.auth.login('admin', 'passwordbaru1');
  await assert.rejects(() => S.auth.changePassword('pendek'));
  n++; console.log('  ok - auth demo: login, ganti password, logout');

  console.log('\nSemua ' + n + ' uji lulus.');
})().catch(e => { console.error('GAGAL:', e.message); process.exit(1); });
