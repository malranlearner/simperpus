/**
 * ============================================================================
 * SIMPerpus — Portal Publik OPAC, Buku Tamu, Login Terpadu & Verifikasi QR
 * File: js/views-opac.js
 * Desain: Airy Sky-Tinted OPAC (#0EA5E9 / #0284C7 / #F0F8FF / #FFFFFF)
 * ============================================================================
 */
window.ViewsOpac = (function () {
  const UI = window.UI;
  const Icons = window.Icons;

  const catalogFilter = { q: '', field: 'all', ddc: '', type: '', availOnly: false, sort: 'newest', view: 'grid' };

  function renderNavbar(activeTab) {
    const s = (window.AppState.opac && window.AppState.opac.settings) || {};
    const u = window.AppState.user;
    const brand = s.NAMA_PERPUSTAKAAN || 'SIMPerpus';
    const isDemo = !window.Api.isLiveMode();

    const userBtn = u
      ? '<button type="button" class="btn btn-primary btn-sm btn-pill" onclick="UI.go(\'' + (u.role === 'ANGGOTA' ? '#/member' : '#/admin') + '\')">' +
          Icons.get('user', 15) + ' ' + UI.esc(u.nama.split(' ')[0]) + '</button>'
      : '<button type="button" class="btn btn-primary btn-sm btn-pill" onclick="UI.go(\'#/login\')">Masuk</button>';

    return '<header class="opac-navbar">' +
      '<div class="opac-nav-inner">' +
        '<a class="brand-mark" href="#/opac">' +
          '<span class="brand-icon">' + Icons.get('books', 19) + '</span>' +
          '<span>' + UI.esc(brand) + '</span>' +
          (isDemo ? '<span class="badge badge-cyan" style="font-size:10px">PREVIEW</span>' : '') +
        '</a>' +
        '<nav class="opac-nav-links" aria-label="Navigasi OPAC">' +
          '<a class="opac-nav-link ' + (activeTab === 'home' ? 'active' : '') + '" href="#/opac">Beranda</a>' +
          '<a class="opac-nav-link ' + (activeTab === 'katalog' ? 'active' : '') + '" href="#/katalog">Katalog</a>' +
          '<a class="opac-nav-link ' + (activeTab === 'buku-tamu' ? 'active' : '') + '" href="#/buku-tamu">Buku Tamu</a>' +
          '<a class="opac-nav-link ' + (activeTab === 'info' ? 'active' : '') + '" href="#/info">Info Layanan</a>' +
        '</nav>' +
        '<div class="opac-nav-actions">' +
          '<button type="button" class="btn-icon" title="Ganti Mode Gelap/Terang" onclick="UI.toggleTheme();App.renderRoute()">' +
            Icons.get(window.AppState.theme === 'dark' ? 'sun' : 'moon', 17) +
          '</button>' +
          userBtn +
        '</div>' +
      '</div>' +
    '</header>';
  }

  function renderMobileBar(activeTab) {
    const u = window.AppState.user;
    return '<nav class="opac-mobile-nav" aria-label="Menu Mobile">' +
      '<button type="button" class="' + (activeTab === 'home' ? 'active' : '') + '" onclick="UI.go(\'#/opac\')">' + Icons.get('home', 19) + '<span>OPAC</span></button>' +
      '<button type="button" class="' + (activeTab === 'katalog' ? 'active' : '') + '" onclick="UI.go(\'#/katalog\')">' + Icons.get('search', 19) + '<span>Katalog</span></button>' +
      '<button type="button" class="' + (activeTab === 'buku-tamu' ? 'active' : '') + '" onclick="UI.go(\'#/buku-tamu\')">' + Icons.get('users', 19) + '<span>Tamu</span></button>' +
      '<button type="button" class="' + (activeTab === 'login' ? 'active' : '') + '" onclick="UI.go(\'' + (u ? (u.role === 'ANGGOTA' ? '#/member' : '#/admin') : '#/login') + '\')">' + Icons.get('user', 19) + '<span>' + (u ? 'Akun' : 'Masuk') + '</span></button>' +
    '</nav>';
  }

  function renderFooter() {
    const s = (window.AppState.opac && window.AppState.opac.settings) || {};
    return '<footer class="opac-footer">' +
      '<div class="opac-footer-inner">' +
        '<div><div class="brand-mark" style="margin-bottom:8px"><span class="brand-icon">' + Icons.get('books', 17) + '</span><span>' + UI.esc(s.NAMA_PERPUSTAKAAN || 'SIMPerpus') + '</span></div>' +
        '<p style="color:var(--text-secondary);margin:0;max-width:380px">' + UI.esc(s.SUBJUDUL_PERPUSTAKAAN || 'Portal otomasi perpustakaan modern untuk penelusuran katalog, buku tamu digital, dan layanan anggota.') + '</p></div>' +
        '<div><h4 style="margin-bottom:10px;font-size:14px">Tautan Cepat</h4>' +
          '<div style="display:flex;flex-direction:column;gap:6px;font-size:13.5px">' +
            '<a href="#/opac">Beranda OPAC</a><a href="#/katalog">Penelusuran Katalog</a><a href="#/buku-tamu">Buku Tamu Digital</a><a href="#/login">Portal Anggota & Staf</a>' +
          '</div></div>' +
        '<div><h4 style="margin-bottom:10px;font-size:14px">Jam Layanan</h4>' +
          '<div style="color:var(--text-secondary);font-size:13.5px;display:flex;flex-direction:column;gap:5px">' +
            '<span>Senin – Jumat: ' + UI.esc(s.OPAC_JAM_SENIN_JUMAT || '08:00 - 20:00 WIB') + '</span>' +
            '<span>Sabtu: ' + UI.esc(s.OPAC_JAM_SABTU || '09:00 - 15:00 WIB') + '</span>' +
            '<span>Minggu & Libur: ' + UI.esc(s.OPAC_JAM_MINGGU || 'Tutup') + '</span>' +
          '</div></div>' +
      '</div>' +
    '</footer>';
  }

  function bookCardHtml(b) {
    const avail = Number(b.tersedia || 0);
    const badge = avail > 0
      ? '<span class="badge badge-green book-cover-badge">Tersedia (' + avail + ')</span>'
      : '<span class="badge badge-blue book-cover-badge">Dipinjam</span>';
    const ebook = b.has_ebook ? '<span class="badge badge-cyan book-cover-ebook">E-Book PDF</span>' : '';
    const cover = b.url_sampul || Icons.bookCoverDataUri(b.judul, b.pengarang, b.klasifikasi_ddc, 0);
    return '<article class="book-card" onclick="UI.go(\'#/buku/' + UI.esc(b.id_biblio) + '\')">' +
      '<div class="book-cover-wrap"><img loading="lazy" src="' + UI.esc(cover) + '" alt="' + UI.esc(b.judul) + '"/>' + badge + ebook + '</div>' +
      '<div class="book-title">' + UI.esc(b.judul) + '</div>' +
      '<div class="book-author">' + UI.esc(b.pengarang || 'Anonim') + '</div>' +
      '<div style="display:flex;align-items:center;justify-content:space-between;margin-top:auto;padding-top:4px">' +
        '<span class="badge badge-gray mono">' + UI.esc(b.no_panggil_dasar || b.klasifikasi_ddc || '000') + '</span>' +
        '<span style="font-size:12px;color:var(--text-muted)">' + UI.esc(b.tahun_terbit || '') + '</span>' +
      '</div>' +
    '</article>';
  }

  // ==========================================================================
  // 1. HALAMAN BERANDA OPAC (#/opac)
  // ==========================================================================
  function renderHome(root) {
    const boot = window.AppState.opac;
    if (!boot) {
      root.innerHTML = '<div class="opac-shell">' + renderNavbar('home') + '<div class="opac-container"><div class="grid-4">' +
        '<div class="skeleton" style="height:100px"></div><div class="skeleton" style="height:100px"></div><div class="skeleton" style="height:100px"></div><div class="skeleton" style="height:100px"></div></div></div></div>';
      return;
    }
    const s = boot.settings || {};
    const st = boot.stats || {};
    const cat = boot.catalog || [];
    const newest = cat.slice(0, 4);
    const popular = cat.slice().sort(function (a, b) { return (b.total_dipinjam || 0) - (a.total_dipinjam || 0); }).slice(0, 4);
    const chips = [
      { code: '000', label: '000 Ilmu Komputer' }, { code: '100', label: '100 Psikologi' },
      { code: '300', label: '300 Ilmu Sosial' }, { code: '500', label: '500 Sains Murni' },
      { code: '600', label: '600 Teknologi' }, { code: '800', label: '800 Kesusastraan' }, { code: '900', label: '900 Sejarah' }
    ];

    root.innerHTML = '<div class="opac-shell">' +
      renderNavbar('home') +
      '<section class="opac-hero">' +
        '<div class="opac-hero-inner">' +
          '<span class="badge badge-cyan">' + Icons.get('book', 13) + ' Portal Katalog Publik OPAC</span>' +
          '<h1>' + UI.esc(s.OPAC_HERO_JUDUL || 'Jelajahi Pengetahuan Tanpa Batas') + '</h1>' +
          '<p>' + UI.esc(s.OPAC_HERO_SUBJUDUL || 'Temukan ribuan koleksi buku fisik, jurnal akademik, dan e-book digital.') + '</p>' +
          '<form id="opac-hero-form" class="hero-search-pill">' +
            '<select id="hero-field" aria-label="Filter bidang">' +
              '<option value="all">Semua Bidang</option><option value="judul">Judul</option><option value="pengarang">Pengarang</option><option value="isbn">ISBN</option><option value="subjek">Subjek</option>' +
            '</select>' +
            '<input id="hero-q" type="search" placeholder="Cari judul buku, pengarang, ISBN, atau subjek..." />' +
            '<button type="submit" class="btn btn-primary btn-pill">Cari ' + Icons.get('arrowRight', 15) + '</button>' +
          '</form>' +
          '<div class="chip-row">' +
            chips.map(function (c) {
              return '<button type="button" class="chip" onclick="ViewsOpac.quickDdc(\'' + c.code + '\')">' + c.label + '</button>';
            }).join('') +
          '</div>' +
        '</div>' +
      '</section>' +

      '<main class="opac-container">' +
        // 4 Kartu Statistik Perpustakaan
        '<div class="grid-4" style="margin-bottom:28px">' +
          statCard('book', st.total_judul || 0, 'Total Judul', '#E0F2FE', '#0EA5E9') +
          statCard('books', st.total_eksemplar || 0, 'Total Eksemplar', '#DBEAFE', '#0284C7') +
          statCard('users', st.total_anggota || 0, 'Anggota Aktif', '#DCFCE7', '#10B981') +
          statCard('download', st.total_ebook || 0, 'Koleksi E-Book', '#FEF9C3', '#D97706') +
        '</div>' +

        // Konten Halaman Depan (Pengumuman Admin + Jam Layanan)
        '<div class="grid-2" style="margin-bottom:36px">' +
          '<div class="card" style="display:flex;flex-direction:column;justify-content:space-between">' +
            '<div>' +
              '<div style="display:flex;align-items:center;gap:8px;margin-bottom:10px">' +
                '<span class="badge badge-cyan">' + UI.fmtDate(s.OPAC_PENGUMUMAN_TGL) + '</span>' +
                '<span style="font-size:11px;font-weight:700;color:var(--text-muted);letter-spacing:0.06em">PENGUMUMAN UTAMA</span>' +
              '</div>' +
              '<h3 style="font-size:19px;margin-bottom:8px">' + UI.esc(s.OPAC_PENGUMUMAN_JUDUL || 'Selamat Datang di SIMPerpus') + '</h3>' +
              '<p style="color:var(--text-secondary);margin:0">' + UI.esc(s.OPAC_PENGUMUMAN_ISI || '') + '</p>' +
            '</div>' +
            '<div style="margin-top:16px"><a href="#/info" style="font-weight:600;display:inline-flex;align-items:center;gap:6px">Baca Selengkapnya ' + Icons.get('arrowRight', 15) + '</a></div>' +
          '</div>' +
          '<div class="card" style="background:var(--sky-surface);border-color:var(--sky-border)">' +
            '<div class="card-head" style="margin-bottom:12px">' +
              '<div class="card-title">' + Icons.get('clock', 18) + ' Jam Layanan Perpustakaan</div>' +
              '<span class="badge badge-green">Buka Hari Ini</span>' +
            '</div>' +
            '<div style="display:flex;flex-direction:column;gap:8px">' +
              hourRow('Senin – Jumat', s.OPAC_JAM_SENIN_JUMAT || '08:00 - 20:00 WIB') +
              hourRow('Sabtu', s.OPAC_JAM_SABTU || '09:00 - 15:00 WIB') +
              hourRow('Minggu & Hari Libur', s.OPAC_JAM_MINGGU || 'Tutup') +
            '</div>' +
            '<div style="display:flex;align-items:center;justify-content:space-between;margin-top:16px;padding-top:12px;border-top:1px solid var(--sky-border)">' +
              '<span style="font-size:13px;color:var(--text-secondary)">Berkunjung hari ini? (' + (st.pengunjung_hari_ini || 0) + ' pengunjung)</span>' +
              '<a href="#/buku-tamu" style="font-weight:700;display:inline-flex;align-items:center;gap:5px">Isi Buku Tamu ' + Icons.get('arrowRight', 14) + '</a>' +
            '</div>' +
          '</div>' +
        '</div>' +

        // Koleksi Terbaru
        '<section style="margin-bottom:36px">' +
          '<div class="card-head"><div><div style="font-size:11px;font-weight:700;color:var(--sky-primary);letter-spacing:0.06em">BARU DIKATALOGKAN</div><h2 style="font-size:22px">Koleksi Terbaru</h2></div>' +
          '<a href="#/katalog" style="font-weight:600;display:inline-flex;align-items:center;gap:4px">Lihat Semua ' + Icons.get('arrowRight', 15) + '</a></div>' +
          '<div class="grid-4">' + newest.map(bookCardHtml).join('') + '</div>' +
        '</section>' +

        // Paling Banyak Dipinjam
        '<section>' +
          '<div class="card-head"><div><div style="font-size:11px;font-weight:700;color:var(--amber);letter-spacing:0.06em">FAVORIT PEMUSTAKA</div><h2 style="font-size:22px">Paling Sering Dipinjam</h2></div>' +
          '<a href="#/katalog" style="font-weight:600;display:inline-flex;align-items:center;gap:4px">Jelajahi Katalog ' + Icons.get('arrowRight', 15) + '</a></div>' +
          '<div class="grid-4">' + popular.map(bookCardHtml).join('') + '</div>' +
        '</section>' +
      '</main>' +
      renderFooter() + renderMobileBar('home') +
    '</div>';

    document.getElementById('opac-hero-form').onsubmit = function (e) {
      e.preventDefault();
      catalogFilter.q = document.getElementById('hero-q').value.trim();
      catalogFilter.field = document.getElementById('hero-field').value;
      catalogFilter.ddc = '';
      UI.go('#/katalog');
    };
  }

  function statCard(icon, val, label, bg, color) {
    return '<div class="kpi-card" style="flex-direction:row;align-items:center;gap:14px">' +
      '<div class="kpi-icon" style="background:' + bg + ';color:' + color + ';border-radius:50%;width:48px;height:48px">' + Icons.get(icon, 21) + '</div>' +
      '<div><div class="kpi-val tabular">' + Number(val || 0).toLocaleString('id-ID') + '</div><div class="kpi-label">' + label + '</div></div>' +
    '</div>';
  }

  function hourRow(day, hrs) {
    return '<div style="display:flex;justify-content:space-between;background:var(--bg-card);padding:9px 14px;border-radius:10px;font-size:13.5px">' +
      '<span style="font-weight:600">' + day + '</span><span class="tabular" style="color:var(--text-secondary)">' + UI.esc(hrs) + '</span></div>';
  }

  function quickDdc(code) {
    catalogFilter.ddc = code;
    catalogFilter.q = '';
    UI.go('#/katalog');
  }

  // ==========================================================================
  // 2. HALAMAN PENELUSURAN KATALOG & FILTER INSTAN 0ms (#/katalog)
  // ==========================================================================
  function renderCatalog(root) {
    const boot = window.AppState.opac || { catalog: [] };
    const ddcGroups = [
      ['', 'Semua Kelas DDC'], ['000', '000 Ilmu Komputer & Umum'], ['100', '100 Filsafat & Psikologi'],
      ['300', '300 Ilmu Sosial & Ekonomi'], ['500', '500 Sains Murni'], ['600', '600 Teknologi & Terapan'],
      ['700', '700 Seni & Arsitektur'], ['800', '800 Sastra'], ['900', '900 Sejarah']
    ];

    root.innerHTML = '<div class="opac-shell">' +
      renderNavbar('katalog') +
      '<main class="opac-container">' +
        '<div style="display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap;margin-bottom:20px">' +
          '<div><h1 style="font-size:24px">Katalog Koleksi Perpustakaan</h1><p style="color:var(--text-secondary);margin:3px 0 0">Pencarian instan tanpa reload lintas judul, pengarang, ISBN, dan subjek.</p></div>' +
          '<div style="display:flex;gap:8px;align-items:center">' +
            '<select id="cat-sort" class="select select-sm" style="width:auto">' +
              '<option value="newest"' + (catalogFilter.sort === 'newest' ? ' selected' : '') + '>Terbaru</option>' +
              '<option value="popular"' + (catalogFilter.sort === 'popular' ? ' selected' : '') + '>Paling Populer</option>' +
              '<option value="title"' + (catalogFilter.sort === 'title' ? ' selected' : '') + '>Judul A–Z</option>' +
            '</select>' +
            '<div class="tabs"><button type="button" class="tab-btn ' + (catalogFilter.view === 'grid' ? 'active' : '') + '" id="v-grid">Grid</button>' +
            '<button type="button" class="tab-btn ' + (catalogFilter.view === 'list' ? 'active' : '') + '" id="v-list">Daftar</button></div>' +
          '</div>' +
        '</div>' +

        '<div class="grid-catalog">' +
          // Sidebar Filter Kiri
          '<aside class="card">' +
            '<div class="card-head" style="margin-bottom:12px"><div class="card-title">Filter Katalog</div>' +
            '<button type="button" class="btn btn-ghost btn-xs" id="cat-reset">Reset</button></div>' +
            '<div class="field"><label>Kata Kunci</label><input id="cat-q" class="input input-sm" type="search" value="' + UI.esc(catalogFilter.q) + '" placeholder="Judul, penulis, ISBN..." /></div>' +
            '<div class="field"><label>Klasifikasi DDC</label><select id="cat-ddc" class="select select-sm">' +
              ddcGroups.map(function (g) { return '<option value="' + g[0] + '"' + (catalogFilter.ddc === g[0] ? ' selected' : '') + '>' + g[1] + '</option>'; }).join('') +
            '</select></div>' +
            '<div class="field"><label>Tipe Koleksi</label><select id="cat-type" class="select select-sm">' +
              '<option value="">Semua Tipe</option><option value="Buku Teks"' + (catalogFilter.type === 'Buku Teks' ? ' selected' : '') + '>Buku Teks</option>' +
              '<option value="Referensi"' + (catalogFilter.type === 'Referensi' ? ' selected' : '') + '>Referensi</option>' +
              '<option value="Fiksi"' + (catalogFilter.type === 'Fiksi' ? ' selected' : '') + '>Fiksi</option>' +
            '</select></div>' +
            '<label class="switch" style="margin-top:6px"><input type="checkbox" id="cat-avail"' + (catalogFilter.availOnly ? ' checked' : '') + '/><span class="switch-track"></span><span style="font-size:13px;font-weight:500">Hanya yang Tersedia</span></label>' +
          '</aside>' +
          // Feed Hasil Instan
          '<div><div id="cat-count" style="font-size:13px;color:var(--text-secondary);margin-bottom:12px"></div><div id="cat-results"></div></div>' +
        '</div>' +
      '</main>' +
      renderFooter() + renderMobileBar('katalog') +
    '</div>';

    function paintResults() {
      const q = catalogFilter.q.toLowerCase();
      let list = (boot.catalog || []).filter(function (b) {
        if (catalogFilter.availOnly && Number(b.tersedia || 0) <= 0) return false;
        if (catalogFilter.type && b.tipe_koleksi !== catalogFilter.type) return false;
        if (catalogFilter.ddc && String(b.klasifikasi_ddc || '0').charAt(0) !== catalogFilter.ddc.charAt(0)) return false;
        if (q) {
          const hay = (b.judul + ' ' + b.pengarang + ' ' + b.isbn_issn + ' ' + b.subjek + ' ' + b.penerbit).toLowerCase();
          if (hay.indexOf(q) === -1) return false;
        }
        return true;
      });

      if (catalogFilter.sort === 'popular') list.sort(function (a, b) { return (b.total_dipinjam || 0) - (a.total_dipinjam || 0); });
      else if (catalogFilter.sort === 'title') list.sort(function (a, b) { return String(a.judul).localeCompare(String(b.judul)); });

      document.getElementById('cat-count').textContent = 'Menampilkan ' + list.length + ' koleksi yang cocok';
      const box = document.getElementById('cat-results');
      if (!list.length) {
        box.innerHTML = '<div class="card empty-state">' + Icons.get('search', 42) +
          '<h3>Koleksi tidak ditemukan</h3><p>Coba gunakan kata kunci lebih umum atau reset filter pencarian.</p>' +
          '<button type="button" class="btn btn-primary btn-sm" onclick="document.getElementById(\'cat-reset\').click()">Reset Semua Filter</button></div>';
        return;
      }

      if (catalogFilter.view === 'grid') {
        box.innerHTML = '<div class="grid-3">' + list.map(bookCardHtml).join('') + '</div>';
      } else {
        box.innerHTML = '<div style="display:flex;flex-direction:column;gap:14px">' + list.map(function (b) {
          return '<div class="card card-compact" style="display:flex;gap:16px;align-items:center;cursor:pointer" onclick="UI.go(\'#/buku/' + UI.esc(b.id_biblio) + '\')">' +
            '<img src="' + UI.esc(b.url_sampul) + '" alt="" style="width:74px;height:100px;object-fit:cover;border-radius:10px;flex-shrink:0"/>' +
            '<div style="flex:1;min-width:0">' +
              '<div style="display:flex;gap:6px;flex-wrap:wrap;margin-bottom:5px">' +
                (b.tersedia > 0 ? '<span class="badge badge-green">Tersedia (' + b.tersedia + '/' + b.total_eksemplar + ')</span>' : '<span class="badge badge-blue">Sedang Dipinjam</span>') +
                '<span class="badge badge-gray mono">' + UI.esc(b.no_panggil_dasar || b.klasifikasi_ddc) + '</span>' +
                (b.has_ebook ? '<span class="badge badge-cyan">E-Book PDF</span>' : '') +
              '</div>' +
              '<h3 style="font-size:16px;margin-bottom:4px">' + UI.esc(b.judul) + '</h3>' +
              '<div style="font-size:13px;color:var(--text-secondary)">' + UI.esc(b.pengarang) + ' • ' + UI.esc(b.penerbit) + ' (' + UI.esc(b.tahun_terbit) + ') • ISBN ' + UI.esc(b.isbn_issn || '-') + '</div>' +
            '</div>' +
            '<button type="button" class="btn btn-secondary btn-sm desktop-only">Lihat Detail</button>' +
          '</div>';
        }).join('') + '</div>';
      }
    }

    paintResults();
    document.getElementById('cat-q').oninput = UI.debounce(function (e) { catalogFilter.q = e.target.value.trim(); paintResults(); }, 150);
    document.getElementById('cat-ddc').onchange = function (e) { catalogFilter.ddc = e.target.value; paintResults(); };
    document.getElementById('cat-type').onchange = function (e) { catalogFilter.type = e.target.value; paintResults(); };
    document.getElementById('cat-avail').onchange = function (e) { catalogFilter.availOnly = e.target.checked; paintResults(); };
    document.getElementById('cat-sort').onchange = function (e) { catalogFilter.sort = e.target.value; paintResults(); };
    document.getElementById('v-grid').onclick = function () { catalogFilter.view = 'grid'; renderCatalog(root); };
    document.getElementById('v-list').onclick = function () { catalogFilter.view = 'list'; renderCatalog(root); };
    document.getElementById('cat-reset').onclick = function () {
      catalogFilter.q = ''; catalogFilter.ddc = ''; catalogFilter.type = ''; catalogFilter.availOnly = false;
      renderCatalog(root);
    };
  }

  // ==========================================================================
  // 3. HALAMAN DETAIL BIBLIOGRAFI & KETERSEDIAAN EKSEMPLAR (#/buku/:id)
  // ==========================================================================
  async function renderBookDetail(root, idBiblio) {
    root.innerHTML = '<div class="opac-shell">' + renderNavbar('katalog') +
      '<main class="opac-container"><div class="skeleton" style="height:340px"></div></main></div>';

    const res = await window.Api.call('opac.detail', { id_biblio: idBiblio });
    if (!res || !res.success) {
      root.innerHTML = '<div class="opac-shell">' + renderNavbar('katalog') +
        '<main class="opac-container"><div class="card empty-state"><h3>Koleksi tidak ditemukan</h3><button class="btn btn-primary btn-sm" onclick="UI.go(\'#/katalog\')">Kembali ke Katalog</button></div></main></div>';
      return;
    }

    const b = res.data.biblio;
    const items = res.data.eksemplar || [];
    const u = window.AppState.user;

    root.innerHTML = '<div class="opac-shell">' +
      renderNavbar('katalog') +
      '<main class="opac-container">' +
        '<div style="margin-bottom:18px;font-size:13px;color:var(--text-secondary)">' +
          '<a href="#/opac">OPAC</a> / <a href="#/katalog">Katalog</a> / <span>' + UI.esc(b.judul) + '</span>' +
        '</div>' +
        '<div class="grid-detail" style="margin-bottom:28px">' +
          '<div class="card" style="text-align:center">' +
            '<img src="' + UI.esc(b.url_sampul || Icons.bookCoverDataUri(b.judul, b.pengarang, b.klasifikasi_ddc, 0)) + '" alt="" style="width:100%;max-width:250px;aspect-ratio:3/4;object-fit:cover;border-radius:14px;margin:0 auto 18px;box-shadow:0 12px 28px rgba(15,23,42,0.16)"/>' +
            '<button type="button" class="btn btn-primary btn-block" style="margin-bottom:10px" id="btn-reserve">' + Icons.get('bookmark', 16) + ' ' + (u ? 'Reservasi Buku Ini' : 'Masuk untuk Reservasi') + '</button>' +
            (b.has_ebook
              ? '<button type="button" class="btn btn-secondary btn-block" id="btn-ebook">' + Icons.get('download', 16) + ' ' + (u ? 'Unduh E-Book (PDF)' : '🔒 Login untuk Unduh E-Book') + '</button>'
              : '<div class="badge badge-gray" style="width:100%;justify-content:center;padding:8px">Koleksi Cetak Fisik Saja</div>') +
          '</div>' +
          '<div class="card">' +
            '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:10px">' +
              '<span class="badge badge-cyan">' + UI.esc(b.tipe_koleksi || 'Buku Teks') + '</span>' +
              '<span class="badge badge-gray mono">DDC ' + UI.esc(b.klasifikasi_ddc || '000') + '</span>' +
              '<span class="badge badge-purple">' + UI.esc(b.bahasa || 'Indonesia') + '</span>' +
            '</div>' +
            '<h1 style="font-size:26px;margin-bottom:6px">' + UI.esc(b.judul) + '</h1>' +
            (b.anak_judul ? '<p style="color:var(--text-secondary);font-size:15px;margin:0 0 12px">' + UI.esc(b.anak_judul) + '</p>' : '') +
            '<div style="font-weight:600;color:var(--sky-primary-dark);margin-bottom:18px">' + UI.esc(b.pengarang || '-') + '</div>' +
            '<div class="grid-2" style="background:var(--bg-subtle);padding:16px;border-radius:12px;gap:12px;margin-bottom:18px">' +
              metaItem('ISBN / ISSN', b.isbn_issn || '-') +
              metaItem('Penerbit & Tahun', (b.penerbit || '-') + ' (' + (b.tahun_terbit || '-') + ')') +
              metaItem('Nomor Panggil', b.no_panggil_dasar || '-') +
              metaItem('Subjek', b.subjek || '-') +
            '</div>' +
            '<h4 style="margin-bottom:6px">Abstrak / Ringkasan</h4>' +
            '<p style="color:var(--text-secondary);margin:0;line-height:1.65">' + UI.esc(b.abstrak || 'Belum ada ringkasan untuk koleksi ini.') + '</p>' +
          '</div>' +
        '</div>' +

        // Tabel Ketersediaan Eksemplar
        '<div class="card card-flush">' +
          '<div style="padding:16px 20px;border-bottom:1px solid var(--border-color);display:flex;justify-content:space-between;align-items:center">' +
            '<h3 style="font-size:16px">Ketersediaan Eksemplar Fisik (' + items.length + ' Unit)</h3>' +
          '</div>' +
          '<div class="table-wrap"><table class="table"><thead><tr><th>Kode Barcode</th><th>Nomor Panggil</th><th>Lokasi Rak</th><th>Status</th><th>Keterangan</th></tr></thead><tbody>' +
            (items.length ? items.map(function (it) {
              return '<tr><td class="mono" style="font-weight:600">' + UI.esc(it.kode_eksemplar) + '</td>' +
                '<td class="mono">' + UI.esc(it.no_panggil_lengkap || '-') + '</td>' +
                '<td>' + UI.esc(it.lokasi_rak || '-') + '</td>' +
                '<td>' + UI.badgeStatus(it.status_eksemplar) + '</td>' +
                '<td style="color:var(--text-secondary)">' + (it.jatuh_tempo ? ('Jatuh tempo: ' + UI.fmtDate(it.jatuh_tempo)) : 'Siap dipinjam di rak') + '</td></tr>';
            }).join('') : '<tr><td colspan="5" style="text-align:center;color:var(--text-secondary)">Belum ada unit eksemplar fisik terdaftar.</td></tr>') +
          '</tbody></table></div>' +
        '</div>' +
      '</main>' +
      renderFooter() + renderMobileBar('katalog') +
    '</div>';

    document.getElementById('btn-reserve').onclick = async function () {
      if (!u) { UI.toast('Silakan login sebagai anggota terlebih dahulu untuk reservasi.', 'info'); UI.go('#/login'); return; }
      const r = await window.Api.call('opac.reserve', { id_biblio: b.id_biblio });
      UI.toast(r.message || (r.success ? 'Reservasi berhasil!' : 'Gagal reservasi'), r.success ? 'success' : 'error');
    };
    const eb = document.getElementById('btn-ebook');
    if (eb) {
      eb.onclick = async function () {
        if (!u) { UI.toast('Unduhan e-book hanya tersedia bagi anggota terdaftar. Silakan login.', 'warning'); UI.go('#/login'); return; }
        const r = await window.Api.call('opac.downloadEbook', { id_biblio: b.id_biblio });
        if (r.success && r.data && r.data.url) {
          UI.toast('Unduhan tercatat di penghitung koleksi elektronik!', 'success');
          window.open(r.data.url, '_blank');
        } else UI.toast(r.message || 'Gagal mengunduh', 'error');
      };
    }
  }

  function metaItem(label, val) {
    return '<div><div style="font-size:11.5px;color:var(--text-muted);font-weight:600;text-transform:uppercase">' + label + '</div>' +
      '<div style="font-size:13.5px;font-weight:600;margin-top:2px">' + UI.esc(val) + '</div></div>';
  }

  // ==========================================================================
  // 4. BUKU TAMU DIGITAL / KIOSK (#/buku-tamu)
  // ==========================================================================
  function renderGuestbook(root) {
    let tab = 'Anggota';
    let verifiedMember = null;
    const st = (window.AppState.opac && window.AppState.opac.stats) || {};
    const a = Math.floor(Math.random() * 8) + 2;
    const b = Math.floor(Math.random() * 7) + 1;
    window.AppState.captchaAnswer = a + b;

    function paint() {
      root.innerHTML = '<div class="opac-shell">' +
        renderNavbar('buku-tamu') +
        '<div class="center-screen">' +
          '<div class="card" style="width:100%;max-width:520px;padding:28px">' +
            '<div style="display:flex;justify-content:space-between;align-items:flex-start;margin-bottom:18px">' +
              '<div><div style="font-size:11px;font-weight:700;color:var(--sky-primary);letter-spacing:0.06em">KIOSK SIMPERPUS</div><h2 style="font-size:22px">Buku Tamu Pengunjung</h2></div>' +
              '<span class="badge badge-cyan tabular" id="kiosk-clock">' + new Date().toLocaleTimeString('id-ID') + '</span>' +
            '</div>' +
            '<div class="tabs" style="width:100%;margin-bottom:18px">' +
              '<button type="button" class="tab-btn ' + (tab === 'Anggota' ? 'active' : '') + '" style="flex:1" id="gb-tab-m">Anggota Perpustakaan</button>' +
              '<button type="button" class="tab-btn ' + (tab === 'Tamu' ? 'active' : '') + '" style="flex:1" id="gb-tab-g">Tamu / Non-Anggota</button>' +
            '</div>' +
            '<form id="gb-form">' +
              (tab === 'Anggota'
                ? '<div class="field"><label>ID Anggota <button type="button" class="btn btn-ghost btn-xs" style="float:right" onclick="document.getElementById(\'gb-mid\').value=\'ANG-2025-001\';document.getElementById(\'gb-lookup\').click()">Coba ID Demo</button></label>' +
                    '<div style="display:flex;gap:8px"><input id="gb-mid" class="input" placeholder="Contoh: ANG-2025-001" value="' + UI.esc(verifiedMember ? verifiedMember.id_anggota : '') + '" required />' +
                    '<button type="button" class="btn btn-secondary" id="gb-lookup">Cek</button></div></div>' +
                    (verifiedMember ? '<div style="display:flex;align-items:center;justify-content:space-between;background:var(--sky-surface);border:1px solid var(--sky-border);padding:12px 14px;border-radius:12px;margin-bottom:14px">' +
                      '<div><div style="font-weight:700">' + UI.esc(verifiedMember.nama_lengkap) + '</div><div style="font-size:12.5px;color:var(--text-secondary)">' + UI.esc(verifiedMember.id_anggota) + ' • ' + UI.esc(verifiedMember.instansi || 'Anggota') + '</div></div>' +
                      '<span class="badge badge-green">✓ Terverifikasi</span></div>' : '')
                : '<div class="field"><label>Nama Lengkap</label><input id="gb-nama" class="input" placeholder="Masukkan nama lengkap Anda" required /></div>' +
                  '<div class="field"><label>Instansi / Asal Sekolah / Umum</label><input id="gb-instansi" class="input" placeholder="Contoh: Universitas Nusantara / Masyarakat Umum" /></div>') +
              '<div class="field"><label>Keperluan Kunjungan</label>' +
                '<select id="gb-keperluan" class="select"><option>Membaca & Belajar Mandiri</option><option>Peminjaman / Pengembalian Buku</option><option>Riset & Referensi</option><option>Akses Koleksi Digital / Wi-Fi</option><option>Kunjungan Studi / Lainnya</option></select>' +
              '</div>' +
              '<div class="field"><label>Verifikasi Keamanan (Captcha)</label>' +
                '<div style="display:flex;gap:10px;align-items:center">' +
                  '<div style="padding:10px 16px;background:var(--sky-surface);border:1px solid var(--sky-border);border-radius:10px;font-weight:800;font-size:16px;white-space:nowrap">' + a + ' + ' + b + ' = ?</div>' +
                  '<input id="gb-cap" class="input" type="number" placeholder="Jawaban" required />' +
                '</div></div>' +
              '<button type="submit" class="btn btn-primary btn-block btn-lg">Check-In Kunjungan ' + Icons.get('arrowRight', 16) + '</button>' +
            '</form>' +
            '<div style="display:flex;justify-content:space-between;align-items:center;margin-top:20px;padding-top:14px;border-top:1px solid var(--border-color);font-size:13px">' +
              '<span>Pengunjung Hari Ini: <strong class="tabular">' + (st.pengunjung_hari_ini || 0) + '</strong></span>' +
              '<span style="color:var(--text-secondary)">Anggota: <strong>' + (st.pengunjung_anggota_hari_ini || 0) + '</strong> • Tamu: <strong>' + (st.pengunjung_tamu_hari_ini || 0) + '</strong></span>' +
            '</div>' +
          '</div>' +
        '</div>' +
        renderMobileBar('buku-tamu') +
      '</div>';

      document.getElementById('gb-tab-m').onclick = function () { tab = 'Anggota'; paint(); };
      document.getElementById('gb-tab-g').onclick = function () { tab = 'Tamu'; verifiedMember = null; paint(); };
      const btnLookup = document.getElementById('gb-lookup');
      if (btnLookup) {
        btnLookup.onclick = async function () {
          const mid = document.getElementById('gb-mid').value.trim();
          const r = await window.Api.call('opac.guestLookup', { id_anggota: mid });
          if (r.success) { verifiedMember = r.data; paint(); }
          else UI.toast(r.message || 'ID tidak ditemukan', 'error');
        };
      }
      document.getElementById('gb-form').onsubmit = async function (e) {
        e.preventDefault();
        if (Number(document.getElementById('gb-cap').value) !== window.AppState.captchaAnswer) {
          UI.toast('Jawaban verifikasi captcha salah.', 'error');
          return;
        }
        const payload = {
          jenis_pengunjung: tab,
          id_anggota: tab === 'Anggota' ? document.getElementById('gb-mid').value.trim() : '',
          nama_pengunjung: tab === 'Tamu' ? document.getElementById('gb-nama').value.trim() : '',
          instansi_asal: tab === 'Tamu' ? document.getElementById('gb-instansi').value.trim() : '',
          keperluan: document.getElementById('gb-keperluan').value
        };
        const r = await window.Api.call('opac.guestCheckin', payload);
        if (r.success) {
          UI.toast(r.message, 'success');
          if (window.AppState.opac && window.AppState.opac.stats) {
            window.AppState.opac.stats.pengunjung_hari_ini++;
            if (tab === 'Anggota') window.AppState.opac.stats.pengunjung_anggota_hari_ini++;
            else window.AppState.opac.stats.pengunjung_tamu_hari_ini++;
          }
          verifiedMember = null;
          renderGuestbook(root);
        } else UI.toast(r.message || 'Gagal mencatat kunjungan', 'error');
      };
    }
    paint();
  }

  // ==========================================================================
  // 5. HALAMAN LOGIN TERPADU MEMBER & STAF BACKOFFICE (#/login)
  // ==========================================================================
  function renderLogin(root) {
    let mode = 'member'; // 'member' | 'staff'
    const isDemo = !window.Api.isLiveMode();
    const capCode = Math.random().toString(36).slice(2, 7).toUpperCase();

    function paint() {
      const isStaff = mode === 'staff';
      const accentStyle = isStaff ? 'background:var(--indigo-primary)' : '';
      root.innerHTML = '<div class="opac-shell">' +
        renderNavbar('login') +
        '<div class="center-screen">' +
          '<div class="card auth-card">' +
            '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:18px">' +
              '<div class="brand-mark"><span class="brand-icon" style="' + accentStyle + '">' + Icons.get('books', 18) + '</span>' +
              '<div><div style="font-size:17px;line-height:1.1">SIMPerpus</div><div style="font-size:11.5px;font-weight:500;color:var(--text-secondary)">Portal Login Terpadu</div></div></div>' +
              '<span class="badge ' + (isStaff ? 'badge-purple' : 'badge-cyan') + '">' + (isStaff ? 'Backoffice Staf' : 'Member OPAC') + '</span>' +
            '</div>' +
            '<div class="tabs" style="width:100%;margin-bottom:18px">' +
              '<button type="button" class="tab-btn ' + (!isStaff ? 'active' : '') + '" style="flex:1" id="lg-member">Login Anggota</button>' +
              '<button type="button" class="tab-btn ' + (isStaff ? 'active' : '') + '" style="flex:1" id="lg-staff">Staf / Pustakawan</button>' +
            '</div>' +
            (isDemo ? '<div style="background:var(--sky-surface);border:1px solid var(--sky-border);border-radius:10px;padding:10px 12px;margin-bottom:14px;font-size:12.5px">' +
              '<strong>Mode Preview Interaktif:</strong> Klik 1x untuk langsung masuk:<div style="display:flex;gap:6px;margin-top:6px;flex-wrap:wrap">' +
              '<button type="button" class="btn btn-xs btn-secondary" id="demo-sa">Super Admin</button>' +
              '<button type="button" class="btn btn-xs btn-secondary" id="demo-pus">Pustakawan</button>' +
              '<button type="button" class="btn btn-xs btn-secondary" id="demo-mem">Anggota (Budi)</button>' +
              '</div></div>' : '') +
            '<form id="login-form">' +
              '<div class="field"><label>' + (isStaff ? 'Username / Email Staf (atau "darurat")' : 'ID Anggota / Email') + '</label>' +
                '<input id="lg-user" class="input" placeholder="' + (isStaff ? 'admin' : 'ANG-2025-001 atau budi@simperpus.id') + '" required /></div>' +
              '<div class="field"><label>Kata Sandi</label>' +
                '<div style="position:relative"><input id="lg-pass" type="password" class="input" placeholder="Masukkan kata sandi" style="padding-right:42px" required />' +
                '<button type="button" id="lg-eye" style="position:absolute;right:10px;top:9px;border:0;background:none;color:var(--text-muted);cursor:pointer">' + Icons.get('eye', 18) + '</button></div></div>' +
              '<div class="field"><label>Kode Keamanan</label>' +
                '<div style="display:flex;gap:10px"><div class="mono" style="padding:10px 16px;background:var(--bg-subtle);border-radius:10px;font-weight:800;letter-spacing:0.18em;user-select:none">' + capCode + '</div>' +
                '<input id="lg-cap" class="input" placeholder="Ketik kode" value="' + (isDemo ? capCode : '') + '" required /></div></div>' +
              '<div id="lg-err" class="field-error hidden" style="margin-bottom:12px"></div>' +
              '<button type="submit" id="lg-submit" class="btn btn-primary btn-block btn-lg" style="' + accentStyle + '">Masuk Sekarang ' + Icons.get('arrowRight', 16) + '</button>' +
            '</form>' +
            '<div style="text-align:center;margin-top:16px;padding-top:14px;border-top:1px solid var(--border-color)">' +
              '<a href="#/opac" style="font-size:13px;font-weight:600;color:var(--text-secondary)">← Kembali ke Katalog Publik OPAC</a>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>';

      document.getElementById('lg-member').onclick = function () { mode = 'member'; paint(); };
      document.getElementById('lg-staff').onclick = function () { mode = 'staff'; paint(); };
      document.getElementById('lg-eye').onclick = function () {
        const inp = document.getElementById('lg-pass');
        inp.type = inp.type === 'password' ? 'text' : 'password';
      };

      async function doLogin(loginMode, username, password) {
        const btn = document.getElementById('lg-submit');
        const errBox = document.getElementById('lg-err');
        btn.disabled = true; btn.textContent = 'Memverifikasi...';
        errBox.classList.add('hidden');
        const res = await window.Api.call('auth.login', { mode: loginMode, username: username, password: password });
        btn.disabled = false; btn.innerHTML = 'Masuk Sekarang ' + Icons.get('arrowRight', 16);
        if (!res.success) {
          errBox.textContent = res.message || 'Login gagal.';
          errBox.classList.remove('hidden');
          return;
        }
        window.App.onLoginSuccess(res.data);
      }

      if (isDemo) {
        document.getElementById('demo-sa').onclick = function () { doLogin('staff', 'admin', 'demo'); };
        document.getElementById('demo-pus').onclick = function () { doLogin('staff', 'pustakawan', 'demo'); };
        document.getElementById('demo-mem').onclick = function () { doLogin('member', 'ANG-2025-001', 'demo'); };
      }

      document.getElementById('login-form').onsubmit = function (e) {
        e.preventDefault();
        if (document.getElementById('lg-cap').value.trim().toUpperCase() !== capCode) {
          const errBox = document.getElementById('lg-err');
          errBox.textContent = 'Kode keamanan tidak cocok.';
          errBox.classList.remove('hidden');
          return;
        }
        doLogin(mode, document.getElementById('lg-user').value.trim(), document.getElementById('lg-pass').value);
      };
    }
    paint();
  }

  // ==========================================================================
  // 6. HALAMAN INFO PERPUSTAKAAN (#/info) & VERIFIKASI QR PUBLIK
  // ==========================================================================
  function renderInfo(root) {
    const s = (window.AppState.opac && window.AppState.opac.settings) || {};
    root.innerHTML = '<div class="opac-shell">' +
      renderNavbar('info') +
      '<main class="opac-container">' +
        '<div class="card" style="max-width:860px;margin:0 auto;padding:30px">' +
          '<span class="badge badge-cyan" style="margin-bottom:10px">Profil & Layanan</span>' +
          '<h1 style="font-size:28px;margin-bottom:10px">' + UI.esc(s.NAMA_PERPUSTAKAAN || 'SIMPerpus Nusantara') + '</h1>' +
          '<p style="color:var(--text-secondary);margin-bottom:22px">' + UI.esc(s.SUBJUDUL_PERPUSTAKAAN || '') + '</p>' +
          '<div class="grid-2" style="margin-bottom:22px">' +
            '<div style="background:var(--bg-subtle);padding:16px;border-radius:12px"><h4>Alamat & Kontak</h4><p style="color:var(--text-secondary);margin:8px 0 0">' +
              UI.esc(s.ALAMAT_PERPUSTAKAAN || '-') + '<br/>Telp/WA: ' + UI.esc(s.TELEPON_PERPUSTAKAAN || '-') + '<br/>Email: ' + UI.esc(s.EMAIL_PERPUSTAKAAN || '-') + '</p></div>' +
            '<div style="background:var(--sky-surface);padding:16px;border-radius:12px"><h4>Pengumuman Aktif</h4><p style="margin:8px 0 4px;font-weight:700">' +
              UI.esc(s.OPAC_PENGUMUMAN_JUDUL || '') + '</p><p style="color:var(--text-secondary);margin:0;font-size:13.5px">' + UI.esc(s.OPAC_PENGUMUMAN_ISI || '') + '</p></div>' +
          '</div>' +
          '<h3 style="margin-bottom:10px">Cek Keaslian QR (Kwitansi / Surat Resmi / Resi)</h3>' +
          '<form id="pub-verify-form" style="display:flex;gap:10px;flex-wrap:wrap">' +
            '<select id="pv-kind" class="select" style="width:200px"><option value="kwitansi">Kwitansi Denda</option><option value="doc">Surat Resmi (Doc Engine)</option><option value="struk">Resi Sirkulasi</option></select>' +
            '<input id="pv-token" class="input" style="flex:1;min-width:220px" placeholder="Masukkan kode verifikasi ber-HMAC..." required />' +
            '<button type="submit" class="btn btn-primary">' + Icons.get('qr', 16) + ' Verifikasi</button>' +
          '</form>' +
        '</div>' +
      '</main>' + renderFooter() + renderMobileBar('home') +
    '</div>';

    document.getElementById('pub-verify-form').onsubmit = function (e) {
      e.preventDefault();
      const k = document.getElementById('pv-kind').value;
      const t = document.getElementById('pv-token').value.trim();
      if (k === 'kwitansi') UI.go('#kwitansi=' + encodeURIComponent(t));
      else if (k === 'doc') UI.go('#verifikasi-doc=' + encodeURIComponent(t));
      else UI.go('#verifikasi-struk=' + encodeURIComponent(t));
    };
  }

  async function renderPublicVerify(root, kind, token) {
    root.innerHTML = '<div class="opac-shell">' + renderNavbar('') +
      '<div class="center-screen"><div class="card auth-card" style="text-align:center"><div class="boot-spinner" style="margin:0 auto 12px"></div><p>Memverifikasi tanda tangan kriptografi HMAC...</p></div></div></div>';
    const act = kind === 'kwitansi' ? 'kwitansi.verify' : (kind === 'doc' ? 'doc.verify' : 'struk.verify');
    const res = await window.Api.call(act, { token: decodeURIComponent(token || '') });
    const ok = res && res.success;
    const d = (res && res.data) || {};

    root.innerHTML = '<div class="opac-shell">' + renderNavbar('') +
      '<div class="center-screen"><div class="card auth-card" style="max-width:520px">' +
        '<div style="text-align:center;margin-bottom:18px">' +
          '<div style="width:60px;height:60px;border-radius:50%;margin:0 auto 12px;display:grid;place-items:center;background:' + (ok ? 'var(--green-bg)' : 'var(--red-bg)') + ';color:' + (ok ? 'var(--green-text)' : 'var(--red-text)') + '">' +
            Icons.get(ok ? 'check' : 'x', 28) + '</div>' +
          '<span class="badge ' + (ok ? 'badge-green' : 'badge-red') + '">' + (ok ? 'VERIFIKASI HMAC VALID' : 'VERIFIKASI GAGAL') + '</span>' +
          '<h2 style="margin-top:8px">' + UI.esc((res && res.message) || 'Hasil Verifikasi') + '</h2>' +
        '</div>' +
        (ok ? '<div style="background:var(--bg-subtle);border-radius:12px;padding:16px;display:flex;flex-direction:column;gap:8px;font-size:13.5px">' +
          Object.keys(d).map(function (k) {
            return '<div style="display:flex;justify-content:space-between;gap:12px"><span style="color:var(--text-secondary)">' + UI.esc(k) + '</span><strong class="mono" style="text-align:right;word-break:break-all">' + UI.esc(typeof d[k] === 'number' && /total|denda/i.test(k) ? UI.fmtRp(d[k]) : d[k]) + '</strong></div>';
          }).join('') +
        '</div>' : '') +
        '<button type="button" class="btn btn-primary btn-block" style="margin-top:18px" onclick="UI.go(\'#/opac\')">Kembali ke Beranda OPAC</button>' +
      '</div></div></div>';
  }

  return {
    renderHome: renderHome, renderCatalog: renderCatalog, renderBookDetail: renderBookDetail,
    renderGuestbook: renderGuestbook, renderLogin: renderLogin, renderInfo: renderInfo,
    renderPublicVerify: renderPublicVerify, quickDdc: quickDdc
  };
})();
