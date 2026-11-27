/* WIRO SPORT OUTDOOR - halaman publik */
(function () {
  'use strict';

  var S = window.Store;
  var esc = S.escapeHtml;

  var ITEMS_PER_PAGE = 16;
  var CART_KEY = 'cart_wiro_sport_v1';
  var CACHE_PRODUCTS_KEY = 'wiro_cache_products_v1';
  var CACHE_SETTINGS_KEY = 'wiro_cache_settings_v1';

  var products = [];
  var settings = S.DEFAULT_SETTINGS;
  var activeCategory = 'all';
  var searchTerm = '';
  var activeSort = 'default';
  var currentPage = 1;
  var current = null;      // produk yang sedang dibuka di modal
  var cart = [];
  var toastTimer = null;
  var salesTimer = null;

  function $(id) { return document.getElementById(id); }
  function rupiah(n) { return 'Rp ' + Number(n).toLocaleString('id-ID'); }
  function waLink(text) {
    var base = 'https://wa.me/' + settings.whatsapp;
    return text ? base + '?text=' + encodeURIComponent(text) : base;
  }
  function safeImg(src) { return esc(src || S.DEFAULT_PHOTO); }

  /* ---------- keranjang ---------- */

  try { cart = JSON.parse(localStorage.getItem(CART_KEY) || '[]'); } catch (e) { cart = []; }
  if (!Array.isArray(cart)) cart = [];

  function saveCart() {
    try { localStorage.setItem(CART_KEY, JSON.stringify(cart)); } catch (e) {}
    renderCart();
  }

  // Sinkronkan keranjang dengan katalog terbaru (harga berubah / produk dihapus admin).
  function reconcileCart() {
    var byId = {};
    products.forEach(function (p) { byId[p.id] = p; });
    var changed = false;
    cart = cart.filter(function (it) {
      var p = byId[it.id];
      if (!p) { changed = true; return false; }
      if (p.price !== it.price || p.name !== it.name || p.image !== it.image) {
        it.price = p.price; it.name = p.name; it.image = p.image; changed = true;
      }
      return true;
    });
    if (changed) saveCart(); else renderCart();
  }

  function cartTotal() {
    return cart.reduce(function (a, it) { return a + it.price * it.qty; }, 0);
  }

  function renderCart() {
    var count = cart.reduce(function (a, it) { return a + it.qty; }, 0);
    $('cartNavCount').textContent = count;
    var list = $('cartItemsList');
    if (!cart.length) {
      list.innerHTML = '<div class="cart-empty-text">Keranjang masih kosong.<br>Silakan pilih produk dari katalog.</div>';
      $('cartSummaryBox').style.display = 'none';
      return;
    }
    $('cartSummaryBox').style.display = 'flex';
    list.innerHTML = cart.map(function (it, i) {
      return '<div class="cart-item-row">' +
        '<img src="' + safeImg(it.image) + '" class="cart-item-thumb" alt="">' +
        '<div class="cart-item-details"><div class="cart-item-title">' + esc(it.name) + '</div>' +
        '<div class="cart-item-price">' + rupiah(it.price) + '</div></div>' +
        '<div class="cart-qty-ctrl">' +
        '<button class="cart-qty-btn" data-act="dec" data-i="' + i + '" aria-label="Kurangi">-</button>' +
        '<span class="cart-qty-val">' + it.qty + '</span>' +
        '<button class="cart-qty-btn" data-act="inc" data-i="' + i + '" aria-label="Tambah">+</button></div>' +
        '<button class="btn-remove-item" data-act="del" data-i="' + i + '" title="Hapus produk" aria-label="Hapus">&times;</button></div>';
    }).join('');
    $('cartTotalVal').textContent = rupiah(cartTotal());
    refreshCheckout();
  }

  function orderText() {
    var name = $('cartBuyerName').value.trim() || '-';
    var addr = $('cartBuyerAddress').value.trim() || '-';
    var note = $('cartOrderNotes').value.trim();
    var t = 'Halo *WIRO SPORT OUTDOOR*, saya ingin checkout pesanan dari website:\n\n' +
      '*DATA PEMESAN:*\nNama: ' + name + '\nAlamat: ' + addr + '\n\n*DAFTAR PRODUK:*\n';
    cart.forEach(function (it, i) {
      t += (i + 1) + '. ' + it.name + ' (' + it.qty + ' pcs) = ' + rupiah(it.price * it.qty) + '\n';
    });
    t += '\n*TOTAL PESANAN*: ' + rupiah(cartTotal()) + '\n';
    if (note) t += '*Catatan*: ' + note + '\n';
    return t + '\nMohon konfirmasi ketersediaan barang dan total ongkirnya. Terima kasih!';
  }

  function refreshCheckout() {
    if (cart.length) $('btnCheckoutWA').href = waLink(orderText());
  }

  function validateCheckout() {
    var err = $('cartError');
    var msg = '';
    if (!$('cartBuyerName').value.trim()) msg = 'Nama pemesan wajib diisi.';
    else if (!$('cartBuyerAddress').value.trim()) msg = 'Alamat pengiriman wajib diisi.';
    err.hidden = !msg;
    err.textContent = msg;
    return !msg;
  }

  function addToCart(id, qty) {
    var p = products.find(function (x) { return x.id === id; });
    if (!p) return;
    qty = Math.max(1, Math.min(99, parseInt(qty, 10) || 1));
    var ex = cart.find(function (it) { return it.id === id; });
    if (ex) ex.qty = Math.min(99, ex.qty + qty);
    else cart.push({ id: p.id, name: p.name, price: p.price, image: p.image || S.DEFAULT_PHOTO, qty: qty });
    saveCart();
    openModal($('cartModal'));
  }

  /* ---------- modal ---------- */

  var activeModal = null;
  var lastFocus = null;

  function modalControls(el) {
    return Array.from(el.querySelectorAll('button, input, select, textarea, a[href], [tabindex]')).filter(function (control) {
      return control.tabIndex >= 0 && !control.matches(':disabled') && control.getClientRects().length > 0;
    });
  }

  function openModal(el) {
    if (activeModal === el) return;
    if (activeModal) closeModal(activeModal);
    lastFocus = document.activeElement;
    activeModal = el;
    el.hidden = false;
    var first = modalControls(el)[0];
    if (first) first.focus();
  }

  function closeModal(el) {
    if (activeModal !== el) return;
    activeModal = null;
    el.hidden = true;
    if (el === $('orderModal') && location.hash.indexOf('#produk-') === 0) {
      history.replaceState(null, '', location.pathname + location.search);
    }
    var trigger = lastFocus;
    lastFocus = null;
    if (!trigger || trigger === document.body || !trigger.isConnected) trigger = $('searchInput');
    trigger.focus();
  }

  function handleModalKeys(e) {
    if (!activeModal) return;
    if (e.key === 'Escape') {
      e.preventDefault();
      closeModal(activeModal);
      return;
    }
    if (e.key !== 'Tab') return;
    var controls = modalControls(activeModal);
    var focused = controls.indexOf(document.activeElement);
    var first = controls[0];
    var last = controls[controls.length - 1];
    if (focused === -1 || document.activeElement === (e.shiftKey ? first : last)) {
      e.preventDefault();
      var destination = e.shiftKey ? last : first;
      if (destination) destination.focus();
    }
  }

  /* ---------- katalog ---------- */

  function categoryCounts() {
    var c = {};
    products.forEach(function (p) { c[p.category] = (c[p.category] || 0) + 1; });
    return c;
  }

  function renderTabs() {
    var counts = categoryCounts();
    var html = '<button class="cat-btn ' + (activeCategory === 'all' ? 'active' : '') + '" data-cat="all">Semua (' + products.length + ')</button>';
    Object.keys(counts).forEach(function (cat) {
      html += '<button class="cat-btn ' + (activeCategory === cat ? 'active' : '') + '" data-cat="' + esc(cat) + '">' + esc(cat) + ' (' + counts[cat] + ')</button>';
    });
    $('catFilter').innerHTML = html;
  }

  function filtered() {
    var term = searchTerm.toLowerCase();
    var list = products.filter(function (p) {
      return (activeCategory === 'all' || p.category === activeCategory) &&
        (!term || p.name.toLowerCase().indexOf(term) !== -1);
    });
    if (activeSort === 'price-asc') list.sort(function (a, b) { return a.price - b.price; });
    else if (activeSort === 'price-desc') list.sort(function (a, b) { return b.price - a.price; });
    else if (activeSort === 'name-asc') list.sort(function (a, b) { return a.name.localeCompare(b.name, 'id'); });
    else if (activeSort === 'name-desc') list.sort(function (a, b) { return b.name.localeCompare(a.name, 'id'); });
    return list;
  }

  function cardHtml(item, idx) {
    var pct = S.discountPercent(item);
    var desc = item.description || 'Produk hunting & outdoor resmi WIRO SPORT. Stok terjamin dan bergaransi.';
    var sold = item.stock === 'Habis';
    var eager = idx < 4;
    return '<div class="card" data-id="' + item.id + '">' +
      '<div class="card-img-wrap" data-open="' + item.id + '" style="cursor:pointer;">' +
      '<span class="card-badge">' + esc(item.category) + '</span>' +
      (pct ? '<span class="card-discount-badge">-' + pct + '%</span>' : '') +
      '<img class="card-img" src="' + safeImg(item.image) + '" alt="' + esc(item.name) + '" loading="' + (eager ? 'eager' : 'lazy') + '" fetchpriority="' + (eager ? 'high' : 'low') + '" decoding="async" referrerpolicy="no-referrer" data-fallback="1"></div>' +
      '<div class="card-body">' +
      '<div class="card-title" data-open="' + item.id + '" style="cursor:pointer;">' + esc(item.name) + '</div>' +
      '<div class="card-price-wrap"><span class="card-price">' + rupiah(item.price) + '</span>' +
      (pct ? '<span class="card-price-original">' + rupiah(item.originalPrice) + '</span>' : '') + '</div>' +
      '<div class="card-desc">' + esc(desc) + '</div>' +
      '<div class="card-footer">' +
      '<button class="btn-wa" data-open="' + item.id + '"><span>Detail</span></button>' +
      '<button class="btn-cart-add" data-add="' + item.id + '"' + (sold ? ' disabled' : '') + '><span>' + (sold ? 'Habis' : '+ Keranjang') + '</span></button>' +
      '</div></div></div>';
  }

  function render() {
    var list = filtered();
    $('statsDisplay').textContent = list.length + ' dari ' + products.length + ' Produk';
    if (!list.length) {
      $('productGrid').innerHTML = '<div class="empty-state">' +
        (products.length ? 'Tidak ada produk ditemukan.' : 'Belum ada produk. Silakan kembali lagi nanti.') + '</div>';
      $('loadInfo').textContent = '';
      $('pagination').innerHTML = '';
      return;
    }
    var totalPages = Math.ceil(list.length / ITEMS_PER_PAGE);
    if (currentPage > totalPages) currentPage = totalPages;
    if (currentPage < 1) currentPage = 1;
    var start = (currentPage - 1) * ITEMS_PER_PAGE;
    var end = Math.min(start + ITEMS_PER_PAGE, list.length);
    $('productGrid').innerHTML = list.slice(start, end).map(cardHtml).join('');
    $('loadInfo').textContent = 'Menampilkan ' + (start + 1) + ' - ' + end + ' dari total ' + list.length + ' produk (Halaman ' + currentPage + ' dari ' + totalPages + ')';
    renderPagination(totalPages);
  }

  function renderPagination(total) {
    var el = $('pagination');
    if (total <= 1) { el.innerHTML = ''; return; }
    var b = [];
    b.push('<button class="page-btn" data-page="' + (currentPage - 1) + '"' + (currentPage === 1 ? ' disabled' : '') + '>&laquo; Prev</button>');
    var startP = Math.max(1, currentPage - 2);
    var endP = Math.min(total, startP + 4);
    startP = Math.max(1, endP - 4);
    if (startP > 1) {
      b.push('<button class="page-btn" data-page="1">1</button>');
      if (startP > 2) b.push('<span class="page-dots">&hellip;</span>');
    }
    for (var p = startP; p <= endP; p++) {
      b.push('<button class="page-btn ' + (p === currentPage ? 'active' : '') + '" data-page="' + p + '">' + p + '</button>');
    }
    if (endP < total) {
      if (endP < total - 1) b.push('<span class="page-dots">&hellip;</span>');
      b.push('<button class="page-btn" data-page="' + total + '">' + total + '</button>');
    }
    b.push('<button class="page-btn" data-page="' + (currentPage + 1) + '"' + (currentPage === total ? ' disabled' : '') + '>Next &raquo;</button>');
    el.innerHTML = b.join('');
  }

  /* ---------- detail produk ---------- */

  function productUrl(id) {
    return location.origin + location.pathname + '#produk-' + id;
  }

  function renderRelated(p) {
    var rel = S.getRelated(p, products, 4);
    var sec = $('relatedSection');
    if (!rel.length) { sec.hidden = true; return; }
    sec.hidden = false;
    $('relatedGrid').innerHTML = rel.map(function (r) {
      return '<button type="button" class="related-card" data-open="' + r.id + '">' +
        '<img src="' + safeImg(r.image) + '" alt="" loading="lazy" data-fallback="1">' +
        '<div class="rc-name">' + esc(r.name) + '</div><div class="rc-price">' + rupiah(r.price) + '</div></button>';
    }).join('');
  }

  function openProduct(id, keepHash) {
    var p = products.find(function (x) { return x.id === id; });
    if (!p) return;
    current = p;
    $('orderImg').src = p.image || S.DEFAULT_PHOTO;
    $('orderCat').textContent = p.category;
    $('orderTitle').textContent = p.name;
    $('orderPrice').textContent = rupiah(p.price);
    var orig = $('orderOriginalPrice');
    if (S.discountPercent(p)) { orig.textContent = rupiah(p.originalPrice); orig.hidden = false; }
    else orig.hidden = true;
    $('orderDesc').textContent = p.description || 'Produk perlengkapan hunting & outdoor berkualitas tinggi dari WIRO SPORT OUTDOOR.';
    $('orderQty').value = 1;
    $('orderNote').value = '';
    $('btnAddToCartDetail').disabled = p.stock === 'Habis';
    $('btnAddToCartDetail').textContent = p.stock === 'Habis' ? 'Stok Habis' : '+ Masukkan Keranjang';
    renderRelated(p);
    updateOrderSummary();
    if (!keepHash) history.replaceState(null, '', '#produk-' + p.id);
    var modal = $('orderModal');
    if (modal.hasAttribute('hidden')) openModal(modal);
    modal.querySelector('.modal-card').scrollTop = 0;
  }

  function updateOrderSummary() {
    if (!current) return;
    var qty = parseInt($('orderQty').value, 10);
    if (isNaN(qty) || qty < 1) qty = 1;
    if (qty > 99) qty = 99;
    $('orderQty').value = qty;
    var total = current.price * qty;
    $('orderTotal').textContent = rupiah(total);
    var note = $('orderNote').value.trim();
    var t = 'Halo *WIRO SPORT OUTDOOR*, saya ingin order:\n\n' +
      '*Nama Produk*: ' + current.name + '\n*Kategori*: ' + current.category + '\n' +
      '*Harga Satuan*: ' + rupiah(current.price) + '\n*Jumlah*: ' + qty + ' pcs\n*Total Biaya*: ' + rupiah(total) + '\n' +
      '*Link Produk*: ' + productUrl(current.id) + '\n';
    if (note) t += '*Catatan*: ' + note + '\n';
    t += '\nMohon info ketersediaan stok & ongkir ke alamat saya. Terima kasih!';
    $('btnSendWAOrder').href = waLink(t);
  }

  function flash(msg) {
    var el = $('copyToast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.classList.remove('show'); }, 2200);
  }

  function copyText(text, okMsg) {
    function fallback() {
      var ta = document.createElement('textarea');
      ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (e) {}
      document.body.removeChild(ta);
      flash(ok ? okMsg : 'Gagal menyalin. Salin manual dari kolom alamat browser.');
    }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(function () { flash(okMsg); }, fallback);
    } else fallback();
  }

  function shareProduct() {
    if (!current) return;
    var url = productUrl(current.id);
    if (navigator.share) {
      navigator.share({ title: current.name, text: current.name + ' - ' + rupiah(current.price), url: url }).catch(function () {});
    } else copyText(url, 'Link produk disalin');
  }

  /* ---------- pengaturan toko ---------- */

  function applySettings() {
    var s = settings;
    $('floatingWa').href = waLink('Halo Admin WIRO SPORT OUTDOOR, saya mau konsultasi spek produk hunting...');
    var banner = $('promoBanner');
    banner.hidden = !s.promoEnabled;
    $('promoBadge').textContent = s.promoBadge;
    $('promoTitle').textContent = s.promoTitle;
    $('promoText').textContent = s.promoText;
    $('promoButton').textContent = s.promoButton;
    $('promoLink').href = waLink('Halo WIRO SPORT OUTDOOR, saya tertarik tanya ' + s.promoTitle + '. Bisa info harga dan speknya?');
    refreshCheckout();
    if (current) updateOrderSummary();
    scheduleSalesToast();
  }

  // Notifikasi simulasi: nonaktif secara default, hanya aktif bila admin menyalakannya.
  function scheduleSalesToast() {
    clearInterval(salesTimer);
    $('salesToast').classList.remove('show');
    if (!settings.showSalesToast) return;
    var buyers = [['Rizal', 'Surabaya'], ['Hendra', 'Bandung'], ['Agus', 'Malang'], ['Wahyu', 'Semarang'], ['Budi', 'Medan'], ['Dimas', 'Pekanbaru']];
    function fire() {
      if (!products.length) return;
      var p = products[Math.floor(Math.random() * products.length)];
      var b = buyers[Math.floor(Math.random() * buyers.length)];
      $('toastImg').src = p.image || S.DEFAULT_PHOTO;
      $('toastBuyer').textContent = b[0] + ' (' + b[1] + ')';
      $('toastProduct').textContent = 'Melihat ' + p.name;
      $('toastTime').textContent = 'Baru saja';
      $('salesToast').classList.add('show');
      setTimeout(function () { $('salesToast').classList.remove('show'); }, 4200);
    }
    setTimeout(function () { fire(); salesTimer = setInterval(fire, 9500); }, 3000);
  }

  /* ---------- hash (link langsung produk) ---------- */

  function openFromHash() {
    var m = /^#produk-(\d+)$/.exec(location.hash);
    if (!m) return;
    var id = parseInt(m[1], 10);
    if (products.some(function (p) { return p.id === id; })) openProduct(id, true);
    else flash('Produk tidak ditemukan atau sudah dihapus.');
  }

  /* ---------- muat data ---------- */

  async function load(first) {
    var usedCache = false;
    if (first && S.isOnline) {
      try {
        var cp = JSON.parse(localStorage.getItem(CACHE_PRODUCTS_KEY) || 'null');
        var cs = JSON.parse(localStorage.getItem(CACHE_SETTINGS_KEY) || 'null');
        if (Array.isArray(cp) && cp.length) {
          products = cp;
          if (cs && typeof cs === 'object') settings = cs;
          usedCache = true;
          renderTabs();
          render();
          applySettings();
          reconcileCart();
          openFromHash();
        }
      } catch (e) {}
    }
    try {
      var results = await Promise.all([S.getProducts(), S.getSettings()]);
      products = results[0];
      settings = results[1];
      if (S.isOnline) {
        try {
          localStorage.setItem(CACHE_PRODUCTS_KEY, JSON.stringify(products));
          localStorage.setItem(CACHE_SETTINGS_KEY, JSON.stringify(settings));
        } catch (e) {}
      }
    } catch (e) {
      if (usedCache) return;
      $('productGrid').innerHTML = '<div class="empty-state">Gagal memuat produk. ' + esc(e.message) + '<br><br><button class="btn-ghost" id="btnRetry">Coba lagi</button></div>';
      $('statsDisplay').textContent = 'Gagal memuat';
      var r = $('btnRetry');
      if (r) r.addEventListener('click', function () { load(true); });
      return;
    }
    renderTabs();
    render();
    applySettings();
    reconcileCart();
    if (first && !usedCache) openFromHash();
  }

  /* ---------- event ---------- */

  function bind() {
    $('catFilter').addEventListener('click', function (e) {
      var b = e.target.closest('.cat-btn');
      if (!b) return;
      activeCategory = b.getAttribute('data-cat');
      currentPage = 1;
      renderTabs(); render();
    });
    var searchTimer = null;
    $('searchInput').addEventListener('input', function (e) {
      var val = e.target.value.trim();
      clearTimeout(searchTimer);
      searchTimer = setTimeout(function () { searchTerm = val; currentPage = 1; render(); }, 100);
    });
    $('sortSelect').addEventListener('change', function (e) { activeSort = e.target.value; currentPage = 1; render(); });

    $('pagination').addEventListener('click', function (e) {
      var b = e.target.closest('[data-page]');
      if (!b || b.disabled) return;
      currentPage = parseInt(b.getAttribute('data-page'), 10);
      render();
      window.scrollTo({ top: $('productGrid').offsetTop - 80, behavior: 'smooth' });
    });

    document.addEventListener('click', function (e) {
      var add = e.target.closest('[data-add]');
      if (add && !add.disabled) { addToCart(parseInt(add.getAttribute('data-add'), 10), 1); return; }
      var open = e.target.closest('[data-open]');
      if (open) openProduct(parseInt(open.getAttribute('data-open'), 10));
    });

    // gambar rusak -> foto cadangan (tanpa atribut onerror inline)
    document.addEventListener('error', function (e) {
      var t = e.target;
      if (t && t.tagName === 'IMG' && t.getAttribute('data-fallback') && t.src !== S.DEFAULT_PHOTO) t.src = S.DEFAULT_PHOTO;
    }, true);

    $('btnQtyMinus').addEventListener('click', function () { $('orderQty').value = Math.max(1, (parseInt($('orderQty').value, 10) || 1) - 1); updateOrderSummary(); });
    $('btnQtyPlus').addEventListener('click', function () { $('orderQty').value = Math.min(99, (parseInt($('orderQty').value, 10) || 1) + 1); updateOrderSummary(); });
    $('orderQty').addEventListener('input', updateOrderSummary);
    $('orderNote').addEventListener('input', updateOrderSummary);
    $('btnAddToCartDetail').addEventListener('click', function () {
      if (!current) return;
      var q = parseInt($('orderQty').value, 10) || 1;
      closeModal($('orderModal'));
      addToCart(current.id, q);
    });
    $('btnShareProduct').addEventListener('click', shareProduct);
    $('btnCopyLink').addEventListener('click', function () { if (current) copyText(productUrl(current.id), 'Link produk disalin'); });

    $('btnCloseOrder').addEventListener('click', function () { closeModal($('orderModal')); });
    $('orderModal').addEventListener('click', function (e) { if (e.target === $('orderModal')) closeModal($('orderModal')); });

    $('btnOpenCart').addEventListener('click', function () { renderCart(); openModal($('cartModal')); });
    $('btnCloseCart').addEventListener('click', function () { closeModal($('cartModal')); });
    $('cartModal').addEventListener('click', function (e) { if (e.target === $('cartModal')) closeModal($('cartModal')); });
    $('cartItemsList').addEventListener('click', function (e) {
      var b = e.target.closest('[data-act]');
      if (!b) return;
      var i = parseInt(b.getAttribute('data-i'), 10);
      var act = b.getAttribute('data-act');
      if (!cart[i]) return;
      if (act === 'inc') cart[i].qty = Math.min(99, cart[i].qty + 1);
      else if (act === 'dec') { cart[i].qty -= 1; if (cart[i].qty <= 0) cart.splice(i, 1); }
      else if (act === 'del') cart.splice(i, 1);
      saveCart();
    });
    ['cartBuyerName', 'cartBuyerAddress', 'cartOrderNotes'].forEach(function (id) {
      $(id).addEventListener('input', function () { $('cartError').hidden = true; refreshCheckout(); });
    });
    $('btnCheckoutWA').addEventListener('click', function (e) {
      if (!validateCheckout()) e.preventDefault();
    });
    $('btnCopyOrder').addEventListener('click', function () {
      if (validateCheckout()) copyText(orderText(), 'Teks pesanan disalin');
    });

    document.addEventListener('keydown', handleModalKeys);

    document.querySelectorAll('.faq-question').forEach(function (q) {
      q.addEventListener('click', function () {
        var item = q.parentElement;
        var was = item.classList.contains('active');
        document.querySelectorAll('.faq-item').forEach(function (i) { i.classList.remove('active'); });
        if (!was) item.classList.add('active');
      });
    });

    window.addEventListener('hashchange', openFromHash);
    S.onChange(function () { load(false); });
  }

  bind();
  load(true);
})();
