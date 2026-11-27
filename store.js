/* WIRO SPORT OUTDOOR - lapisan data bersama (index.html + admin.html)
 *
 * Mode demo   : config.js kosong -> data di localStorage browser.
 * Mode online : config.js terisi -> data di Supabase (produk, pengaturan, foto, login admin).
 */
(function (global) {
  'use strict';

  var cfg = global.WIRO_CONFIG || {};
  var apiKey = cfg.SUPABASE_PUBLISHABLE_KEY || cfg.SUPABASE_ANON_KEY;
  var configured = !!(cfg.SUPABASE_URL && apiKey);
  var SUPABASE_JS = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.45.4/dist/umd/supabase.min.js';

  var LS_PRODUCTS = 'catalog_wiro_sport_v3';
  var LS_INIT = 'catalog_wiro_initialized_v3';
  var LS_SETTINGS = 'wiro_settings_v1';
  var LS_PW = 'wiro_admin_pw_v1';
  var SS_AUTH = 'admin_wiro_logged_in';
  var BUCKET = 'product-images';

  var CATEGORIES = ['Mimis', 'Teleskop', 'Peredam', 'Tabung', 'Pompa', 'Aksesoris'];
  var DEFAULT_PHOTO = 'https://images.unsplash.com/photo-1595590424283-b8f17842773f?w=350&auto=format&fit=crop&q=80';

  var DEFAULT_SETTINGS = {
    whatsapp: '6285155025119',
    promoEnabled: true,
    promoBadge: 'PROMO SPESIAL BULAN INI',
    promoTitle: 'Paket Hunting Komplit Siap Pakai',
    promoText: 'Paket lengkap Senapan PCP + Teleskop Mildot + Peredam Senyap + 1 Kotak Mimis Presisi.',
    promoButton: 'Tanya Paket Promo via WA',
    showSalesToast: false
  };

  /* ---------- util murni ---------- */

  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  // 0851-5502-5119 / 851... / +62851... -> 62851...
  function normalizePhone(input) {
    var d = String(input || '').replace(/\D/g, '');
    if (d.indexOf('62') === 0) { /* sudah benar */ }
    else if (d.charAt(0) === '0') d = '62' + d.slice(1);
    else if (d.charAt(0) === '8') d = '62' + d;
    return (d.length >= 10 && d.length <= 15 && d.indexOf('62') === 0) ? d : '';
  }

  function discountPercent(p) {
    if (!p || !p.originalPrice || p.originalPrice <= p.price) return 0;
    return Math.round(((p.originalPrice - p.price) / p.originalPrice) * 100);
  }

  // Diskon X% dari harga normal (harga coret bila ada, kalau tidak harga jual sekarang).
  function applyDiscount(p, percent) {
    var pct = Number(percent);
    if (!(pct > 0 && pct <= 90)) throw new Error('Persentase diskon harus antara 1 dan 90.');
    var base = (p.originalPrice && p.originalPrice > p.price) ? p.originalPrice : p.price;
    var q = {};
    for (var k in p) q[k] = p[k];
    q.originalPrice = base;
    q.price = Math.round(base * (1 - pct / 100) / 100) * 100;
    return q;
  }

  function removeDiscount(p) {
    var q = {};
    for (var k in p) q[k] = p[k];
    q.originalPrice = null;
    return q;
  }

  var COMPLEMENTS = {
    Mimis: ['Teleskop', 'Peredam', 'Tabung'],
    Teleskop: ['Mimis', 'Aksesoris', 'Peredam'],
    Peredam: ['Mimis', 'Teleskop', 'Aksesoris'],
    Tabung: ['Pompa', 'Mimis', 'Aksesoris'],
    Pompa: ['Tabung', 'Mimis', 'Aksesoris'],
    Aksesoris: ['Teleskop', 'Mimis', 'Peredam']
  };

  // Produk terkait: bergantian dari kategori pelengkap, lalu kategori yang sama. Hasil stabil per produk.
  function getRelated(product, all, limit) {
    limit = limit || 4;
    var cats = (COMPLEMENTS[product.category] || []).concat([product.category]);
    var seed = Math.abs(Number(product.id) || 0);
    var pools = cats.map(function (c, i) {
      var pool = all.filter(function (p) { return p.category === c && p.id !== product.id; });
      return { pool: pool, start: pool.length ? (seed * 7 + i * 3) % pool.length : 0 };
    });
    var out = [];
    for (var round = 0; out.length < limit; round++) {
      var added = false;
      for (var i = 0; i < pools.length && out.length < limit; i++) {
        var pl = pools[i];
        if (round < pl.pool.length) {
          out.push(pl.pool[(pl.start + round) % pl.pool.length]);
          added = true;
        }
      }
      if (!added) break;
    }
    return out;
  }

  /* ---------- data demo ---------- */

  var SAMPLE_IMAGES = {
    Mimis: ['https://images.unsplash.com/photo-1584281722573-e3805e554d3c?w=350&auto=format&fit=crop&q=80', 'https://images.unsplash.com/photo-1563245372-f21724e3856d?w=350&auto=format&fit=crop&q=80'],
    Teleskop: ['https://images.unsplash.com/photo-1516339901601-2e1b62dc0c45?w=350&auto=format&fit=crop&q=80', 'https://images.unsplash.com/photo-1590856029826-c7a73142bbf1?w=350&auto=format&fit=crop&q=80'],
    Peredam: ['https://images.unsplash.com/photo-1595590424283-b8f17842773f?w=350&auto=format&fit=crop&q=80', 'https://images.unsplash.com/photo-1579783900882-c0d3dad7b119?w=350&auto=format&fit=crop&q=80'],
    Tabung: ['https://images.unsplash.com/photo-1583394838336-acd977736f90?w=350&auto=format&fit=crop&q=80', 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=350&auto=format&fit=crop&q=80'],
    Pompa: ['https://images.unsplash.com/photo-1508873696983-2df5293cb32f?w=350&auto=format&fit=crop&q=80', 'https://images.unsplash.com/photo-1553062407-98eeb64c6a62?w=350&auto=format&fit=crop&q=80'],
    Aksesoris: ['https://images.unsplash.com/photo-1508873696983-2df5293cb32f?w=350&auto=format&fit=crop&q=80', 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?w=350&auto=format&fit=crop&q=80']
  };

  function sampleImage(category, index) {
    var list = SAMPLE_IMAGES[category] || [DEFAULT_PHOTO];
    return list[index % list.length];
  }

  function generateDemo() {
    var meta = [
      { name: 'Mimis', count: 60, base: 85000, desc: 'Mimis presisi tinggi kaliber 4.5mm / .177. Bobot seragam untuk lintasan tembak lurus dan akurasi tinggi.' },
      { name: 'Teleskop', count: 50, base: 550000, desc: 'Lensa fully multi-coated jernih dengan gas nitrogen anti-embun. Reticle mildot tajam tahan recoil tinggi.' },
      { name: 'Peredam', count: 50, base: 175000, desc: 'Peredam senapan suara senyap optimal, akurasi tetap rapat dan presisi, material duralium CNC.' },
      { name: 'Tabung', count: 40, base: 1250000, desc: 'Tabung PCP titanium / duralium ringan aman tekanan kerja 3000 PSI tersertifikasi uji tes.' },
      { name: 'Pompa', count: 50, base: 650000, desc: 'Pompa PCP manual 3/4 stage tekanan tinggi 4500 PSI, struktur stainless steel dengan filter udara kering.' },
      { name: 'Aksesoris', count: 50, base: 125000, desc: 'Aksesoris hunting (bipod lipat, mounting teleskop, tali sandang camo, pelindung laras).' }
    ];
    var adjs = ['Predator', 'Titanium', 'Tactical', 'Sniper Pro', 'Camouflage', 'Hunting Gear', 'Military Grade', 'Extreme'];
    var list = [], id = 1;
    meta.forEach(function (cat) {
      for (var i = 1; i <= cat.count; i++) {
        var price = cat.base + ((i * 17000) % 750000);
        list.push({
          id: id++,
          name: cat.name + ' ' + adjs[i % adjs.length] + ' V-' + i,
          category: cat.name,
          price: price,
          originalPrice: (i % 2 === 0) ? Math.round(price * 1.15) : null,
          image: sampleImage(cat.name, i),
          description: cat.desc,
          stock: 'Ready'
        });
      }
    });
    return list;
  }

  /* ---------- penyimpanan lokal (mode demo) ---------- */

  var channel = null;
  try { if (typeof document !== 'undefined' && typeof global.BroadcastChannel === 'function') channel = new global.BroadcastChannel('wiro_sport_sync_channel'); } catch (e) {}

  function lsGet(key) { try { return global.localStorage.getItem(key); } catch (e) { return null; } }
  function lsSet(key, value) {
    try { global.localStorage.setItem(key, value); return true; } catch (e) { return false; }
  }
  function notifyLocal() { try { if (channel) channel.postMessage('sync_update'); } catch (e) {} }

  function localLoad() {
    if (lsGet(LS_INIT) === null) {
      var demo = generateDemo();
      localSave(demo);
      return demo;
    }
    try { return JSON.parse(lsGet(LS_PRODUCTS) || '[]'); } catch (e) { return []; }
  }

  function localSave(list) {
    if (!lsSet(LS_PRODUCTS, JSON.stringify(list))) {
      throw new Error('Penyimpanan browser penuh. Hapus beberapa produk atau gunakan mode online (Supabase).');
    }
    lsSet(LS_INIT, 'true');
    notifyLocal();
  }

  /* ---------- Supabase ---------- */

  var sb = null;
  var sbPromise = null;
  var ready = Promise.resolve();

  function loadSupabaseClient() {
    if (sb) return Promise.resolve(sb);
    if (!configured || typeof document === 'undefined') return Promise.resolve(null);
    if (sbPromise) return sbPromise;
    sbPromise = new Promise(function (resolve) {
      var s = document.createElement('script');
      s.src = SUPABASE_JS;
      s.onload = function () {
        try { sb = global.supabase.createClient(cfg.SUPABASE_URL, apiKey); } catch (e) { sb = null; }
        resolve(sb);
      };
      s.onerror = function () { sbPromise = null; resolve(null); };
      document.head.appendChild(s);
    });
    return sbPromise;
  }

  async function restGet(path) {
    var base = String(cfg.SUPABASE_URL || '').replace(/\/+$/, '');
    var res = await fetch(base + '/rest/v1/' + path, {
      headers: { apikey: apiKey, Authorization: 'Bearer ' + apiKey }
    });
    if (!res.ok) {
      var msg = 'Gagal menghubungi database.';
      try { var j = await res.json(); if (j && j.message) msg = j.message; } catch (e) {}
      throw new Error(msg);
    }
    return res.json();
  }

  function fromRow(r) {
    return {
      id: r.id, name: r.name, category: r.category, price: r.price,
      originalPrice: r.original_price || null, image: r.image || '',
      description: r.description || '', stock: r.stock || 'Ready'
    };
  }

  function toRow(p) {
    return {
      name: p.name, category: p.category, price: p.price,
      original_price: p.originalPrice || null, image: p.image || null,
      description: p.description || null, stock: p.stock || 'Ready'
    };
  }

  function fail(res) { if (res && res.error) throw new Error(res.error.message || 'Gagal menghubungi database.'); return res; }

  function chunk(arr, n) {
    var out = [];
    for (var i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n));
    return out;
  }

  async function backend() {
    if (!configured || typeof document === 'undefined') return null;
    var c = await loadSupabaseClient();
    if (!c) throw new Error('Tidak dapat terhubung ke database. Periksa koneksi internet lalu muat ulang halaman.');
    return c;
  }

  /* ---------- API produk ---------- */

  async function getProducts() {
    if (!configured || typeof document === 'undefined') return localLoad();
    if (sb) {
      var all = [], from = 0, step = 1000;
      for (;;) {
        var res = fail(await sb.from('products').select('*').order('id', { ascending: false }).range(from, from + step - 1));
        all = all.concat(res.data);
        if (res.data.length < step) break;
        from += step;
      }
      return all.map(fromRow);
    }
    var rowsAll = [], offset = 0, step = 1000;
    for (;;) {
      var rows = await restGet('products?select=*&order=id.desc&limit=' + step + '&offset=' + offset);
      if (!Array.isArray(rows) || !rows.length) break;
      rowsAll = rowsAll.concat(rows);
      if (rows.length < step) break;
      offset += step;
    }
    return rowsAll.map(fromRow);
  }

  async function addProducts(list) {
    var c = await backend();
    if (!c) {
      var existing = localLoad();
      var base = existing.reduce(function (nextId, p) { return Math.max(nextId, Number(p.id) + 1); }, Date.now());
      var fresh = list.map(function (p, i) { var q = {}; for (var k in p) q[k] = p[k]; q.id = base + i; return q; });
      localSave(fresh.concat(existing));
      return fresh;
    }
    if (list.length) fail(await c.from('products').insert(list.map(toRow)));
    return list;
  }

  async function updateProducts(list) {
    var c = await backend();
    if (!c) {
      var map = {};
      list.forEach(function (p) { map[p.id] = p; });
      localSave(localLoad().map(function (p) { return map[p.id] || p; }));
      return list;
    }
    for (var i = 0; i < list.length; i++) {
      var product = list[i];
      fail(await c.from('products').update(toRow(product)).eq('id', product.id).select('id').single());
    }
    return list;
  }

  async function deleteProducts(ids) {
    var c = await backend();
    if (!c) {
      var gone = {};
      ids.forEach(function (id) { gone[id] = true; });
      localSave(localLoad().filter(function (p) { return !gone[p.id]; }));
      return;
    }
    var parts = chunk(ids, 200);
    for (var i = 0; i < parts.length; i++) fail(await c.from('products').delete().in('id', parts[i]));
  }

  async function deleteAll() {
    var c = await backend();
    if (!c) { localSave([]); return; }
    fail(await c.from('products').delete().gt('id', 0));
  }

  async function resetDemo() {
    var c = await backend();
    if (c) throw new Error('Reset demo dinonaktifkan di mode online agar data toko tidak terhapus.');
    localSave(generateDemo());
  }

  /* ---------- foto ---------- */

  // Kecilkan foto di browser sebelum diunggah. Mengembalikan Blob JPEG.
  function prepareImage(file) {
    var maxDim = configured ? 800 : 400;
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onerror = function () { reject(new Error('File foto tidak bisa dibaca.')); };
      reader.onload = function (evt) {
        var img = new Image();
        img.onerror = function () { reject(new Error('File bukan gambar yang valid.')); };
        img.onload = function () {
          var w = img.width, h = img.height;
          if (w >= h && w > maxDim) { h = Math.round(h * maxDim / w); w = maxDim; }
          else if (h > w && h > maxDim) { w = Math.round(w * maxDim / h); h = maxDim; }
          var canvas = document.createElement('canvas');
          canvas.width = w; canvas.height = h;
          canvas.getContext('2d').drawImage(img, 0, 0, w, h);
          canvas.toBlob(function (blob) {
            blob ? resolve(blob) : reject(new Error('Gagal memproses foto.'));
          }, 'image/jpeg', 0.85);
        };
        img.src = evt.target.result;
      };
      reader.readAsDataURL(file);
    });
  }

  async function uploadImage(blob) {
    var c = await backend();
    if (!c) {
      return new Promise(function (resolve, reject) {
        var r = new FileReader();
        r.onload = function () { resolve(r.result); };
        r.onerror = function () { reject(new Error('Foto gagal diproses.')); };
        r.readAsDataURL(blob);
      });
    }
    var path = 'p/' + Date.now() + '-' + Math.random().toString(36).slice(2, 8) + '.jpg';
    fail(await c.storage.from(BUCKET).upload(path, blob, { contentType: 'image/jpeg', cacheControl: '31536000' }));
    return c.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
  }

  /* ---------- pengaturan toko ---------- */

  function withDefaults(data) {
    var out = {};
    for (var k in DEFAULT_SETTINGS) out[k] = DEFAULT_SETTINGS[k];
    if (data && typeof data === 'object') for (var j in data) if (j in DEFAULT_SETTINGS) out[j] = data[j];
    return out;
  }

  async function getSettings() {
    if (!configured || typeof document === 'undefined') {
      try { return withDefaults(JSON.parse(lsGet(LS_SETTINGS) || '{}')); } catch (e) { return withDefaults(null); }
    }
    if (sb) {
      var res = fail(await sb.from('settings').select('data').eq('id', 1).maybeSingle());
      return withDefaults(res.data && res.data.data);
    }
    var rows = await restGet('settings?select=data&id=eq.1&limit=1');
    return withDefaults(rows && rows[0] && rows[0].data);
  }

  async function saveSettings(obj) {
    var data = withDefaults(obj);
    var c = await backend();
    if (!c) {
      if (!lsSet(LS_SETTINGS, JSON.stringify(data))) throw new Error('Penyimpanan browser penuh.');
      notifyLocal();
      return data;
    }
    fail(await c.from('settings').upsert({ id: 1, data: data }));
    return data;
  }

  /* ---------- login admin ---------- */

  var auth = {
    async isLoggedIn() {
      var c = await backend();
      if (!c) {
        try { return global.sessionStorage.getItem(SS_AUTH) === 'true'; } catch (e) { return false; }
      }
      var s = await c.auth.getSession();
      if (!s.data || !s.data.session) return false;
      var a = await c.rpc('is_admin');
      return a.data === true;
    },
    async login(identity, password) {
      var c = await backend();
      if (!c) {
        var saved = lsGet(LS_PW) || 'admin123';
        if (String(identity).trim() === 'admin' && password === saved) {
          try { global.sessionStorage.setItem(SS_AUTH, 'true'); } catch (e) {}
          return;
        }
        throw new Error('Username atau password salah.');
      }
      var res = await c.auth.signInWithPassword({ email: String(identity).trim(), password: password });
      if (res.error) throw new Error('Email atau password salah.');
      var a = await c.rpc('is_admin');
      if (a.data !== true) {
        await c.auth.signOut();
        throw new Error('Akun ini tidak terdaftar sebagai admin toko.');
      }
    },
    async logout() {
      var c = await backend();
      if (!c) { try { global.sessionStorage.removeItem(SS_AUTH); } catch (e) {} return; }
      fail(await c.auth.signOut());
    },
    async changePassword(newPassword) {
      if (String(newPassword).length < 8) throw new Error('Password minimal 8 karakter.');
      var c = await backend();
      if (!c) { lsSet(LS_PW, newPassword); return; }
      fail(await c.auth.updateUser({ password: newPassword }));
    }
  };

  /* ---------- sinkron antar tab / saat kembali ke halaman ---------- */

  function onChange(cb) {
    var last = Date.now();
    if (channel) channel.onmessage = function (e) { if (e.data === 'sync_update') cb(); };
    global.addEventListener('storage', function (e) {
      if (e.key === LS_PRODUCTS || e.key === LS_SETTINGS) cb();
    });
    global.addEventListener('focus', function () {
      if (!configured || Date.now() - last > 30000) { last = Date.now(); cb(); }
    });
  }

  global.Store = {
    mode: configured ? 'supabase' : 'local',
    isOnline: configured,
    ready: ready,
    CATEGORIES: CATEGORIES,
    DEFAULT_PHOTO: DEFAULT_PHOTO,
    DEFAULT_SETTINGS: DEFAULT_SETTINGS,
    escapeHtml: escapeHtml,
    normalizePhone: normalizePhone,
    discountPercent: discountPercent,
    applyDiscount: applyDiscount,
    removeDiscount: removeDiscount,
    getRelated: getRelated,
    sampleImage: sampleImage,
    generateDemo: generateDemo,
    getProducts: getProducts,
    addProducts: addProducts,
    updateProducts: updateProducts,
    deleteProducts: deleteProducts,
    deleteAll: deleteAll,
    resetDemo: resetDemo,
    prepareImage: prepareImage,
    uploadImage: uploadImage,
    getSettings: getSettings,
    saveSettings: saveSettings,
    auth: auth,
    onChange: onChange
  };
})(typeof window !== 'undefined' ? window : globalThis);
