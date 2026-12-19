/**
 * ============================================================================
 * SIMPerpus — Backoffice Admin Shell & Modul 1–4
 * File: js/views-admin-core.js
 * Desain: Modern Periwinkle & Clean White (#635BFF / #7B74FF -> #5A52E0 / #F6F7FB)
 * Modul: Dashboard, Bibliografi & Peralatan (6 alat + Copy Catalog),
 *        Sirkulasi (Counter 6-tab + Cetak Resi Thermal + Kelola 5-tab), Keanggotaan.
 * ============================================================================
 */
window.ViewsAdminCore = (function () {
  const UI = window.UI;
  const Icons = window.Icons;
  let dashChart = null;
  let activeMemberCtx = null;

  /**
   * Shell Persisten Backoffice Admin (Sidebar Putih 256px + Topbar + Konten)
   */
  function renderShell(root, activeRoute, pageTitle, bodyHtml) {
    const u = window.AppState.user || { nama: 'Pustakawan', role: 'SUPER_ADMIN', modules: [] };
    const boot = window.AppState.admin || { kpi: {} };
    const kpi = boot.kpi || {};
    const isDemo = !window.Api.isLiveMode();

    const groups = [
      {
        label: 'DASHBOARD',
        items: [
          { route: '/admin', mod: 'dashboard', icon: 'grid', label: 'Dashboard Admin' }
        ]
      },
      {
        label: 'BIBLIOGRAFI',
        items: [
          { route: '/admin/biblio', mod: 'biblio', icon: 'books', label: 'Daftar Bibliografi' },
          { route: '/admin/biblio-tools', mod: 'biblio', icon: 'tool', label: 'Peralatan Bibliografi' }
        ]
      },
      {
        label: 'SIRKULASI & DENDA',
        items: [
          { route: '/admin/sirkulasi', mod: 'sirkulasi', icon: 'repeat', label: 'Mulai Transaksi' },
          { route: '/admin/sirkulasi-kelola', mod: 'sirkulasi', icon: 'clock', label: 'Kelola & Jatuh Tempo', badge: (kpi.overdue || 0) + (kpi.due_soon || 0) },
          { route: '/admin/tagihan', mod: 'tagihan', icon: 'wallet', label: 'Tagihan & Denda', badge: kpi.pending_verifikasi_denda || 0 }
        ]
      },
      {
        label: 'KEANGGOTAAN',
        items: [
          { route: '/admin/anggota', mod: 'anggota', icon: 'users', label: 'Kelola Anggota' },
          { route: '/admin/anggota-tools', mod: 'anggota', icon: 'card', label: 'Cetak Kartu & Impor' }
        ]
      },
      {
        label: 'LAYANAN & OTOMASI',
        items: [
          { route: '/admin/laporan', mod: 'laporan', icon: 'chart', label: '21 Laporan Analitik' },
          { route: '/admin/surat', mod: 'surat', icon: 'fileText', label: 'Surat (Doc Engine)' },
          { route: '/admin/notifikasi', mod: 'notifikasi', icon: 'message', label: 'Notifikasi WA & CRM' },
          { route: '/admin/struk', mod: 'struk', icon: 'printer', label: 'Template Struk Thermal' }
        ]
      },
      {
        label: 'SISTEM & TATA KELOLA',
        items: [
          { route: '/admin/sistem', mod: 'sistem', icon: 'settings', label: 'Pengaturan (A–H)' },
          { route: '/admin/rbac', mod: 'sistem', icon: 'shield', label: 'RBAC, Backup & Migrasi' }
        ]
      }
    ];

    const navHtml = groups.map(function (g) {
      const visible = g.items.filter(function (it) { return UI.canAccess(it.mod); });
      if (!visible.length) return '';
      return '<div class="nav-group-label">' + g.label + '</div>' + visible.map(function (it) {
        const active = activeRoute === it.route;
        return '<button type="button" class="sidebar-item ' + (active ? 'active' : '') + '" onclick="window.AppState.sidebarOpen=false;UI.go(\'#' + it.route + '\')">' +
          Icons.get(it.icon, 18) + '<span>' + it.label + '</span>' +
          (it.badge > 0 ? '<span class="nav-pill">' + it.badge + '</span>' : '') +
        '</button>';
      }).join('');
    }).join('');

    root.innerHTML = '<div class="admin-shell">' +
      '<div class="sidebar-backdrop ' + (window.AppState.sidebarOpen ? 'open' : '') + '" onclick="window.AppState.sidebarOpen=false;App.renderRoute()"></div>' +
      '<aside class="admin-sidebar ' + (window.AppState.sidebarOpen ? 'open' : '') + '">' +
        '<div class="admin-sidebar-head">' +
          '<a class="brand-mark" href="#/admin"><span class="brand-icon">' + Icons.get('books', 18) + '</span><span>SIMPerpus</span></a>' +
          '<button type="button" class="btn-icon mobile-only" onclick="window.AppState.sidebarOpen=false;App.renderRoute()">' + Icons.get('x', 17) + '</button>' +
        '</div>' +
        '<div class="admin-sidebar-nav">' + navHtml + '</div>' +
        '<div class="admin-sidebar-foot">' +
          '<div class="sidebar-version-card">' +
            '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;font-size:12px;font-weight:700">' +
              '<span>SIMPerpus v2.5</span><span style="width:8px;height:8px;border-radius:50%;background:var(--green)"></span>' +
            '</div>' +
            '<button type="button" class="btn btn-primary btn-xs btn-block" onclick="ViewsAdminCore.quickBackup()">' + Icons.get('cloud', 14) + ' Backup Database</button>' +
          '</div>' +
        '</div>' +
      '</aside>' +

      '<div class="admin-main">' +
        '<header class="admin-topbar">' +
          '<div style="display:flex;align-items:center;gap:12px;flex:1;min-width:0">' +
            '<button type="button" class="btn-icon mobile-only" onclick="window.AppState.sidebarOpen=true;App.renderRoute()">' + Icons.get('menu', 19) + '</button>' +
            '<form id="admin-global-search" class="topbar-search desktop-only">' +
              '<span class="search-ico">' + Icons.get('search', 16) + '</span>' +
              '<input id="admin-gs-input" type="search" placeholder="Cari buku, anggota, ISBN, atau tekan F2 untuk Sirkulasi..." />' +
            '</form>' +
            '<h2 class="mobile-only" style="font-size:16px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + UI.esc(pageTitle) + '</h2>' +
          '</div>' +
          '<div style="display:flex;align-items:center;gap:10px">' +
            '<span class="badge ' + (isDemo ? 'badge-purple' : 'badge-red') + '" title="' + (isDemo ? 'Mode Preview Lokal Aktif' : 'Tersinkronisasi ke GAS REST API') + '">● ' + (isDemo ? 'Preview' : 'Synced') + '</span>' +
            '<button type="button" class="btn btn-ghost btn-xs desktop-only" onclick="UI.go(\'#/opac\')">OPAC Publik</button>' +
            '<button type="button" class="btn-icon" title="Ganti Tema" onclick="UI.toggleTheme();App.renderRoute()">' + Icons.get(window.AppState.theme === 'dark' ? 'sun' : 'moon', 17) + '</button>' +
            '<button type="button" class="btn-icon" title="Jatuh Tempo & Pengingat" onclick="UI.go(\'#/admin/sirkulasi-kelola\')">' + Icons.get('bell', 17) + '</button>' +
            '<button type="button" class="btn btn-secondary btn-sm" onclick="App.logout()" title="Keluar">' + Icons.get('logout', 15) + '<span class="desktop-only">Keluar</span></button>' +
          '</div>' +
        '</header>' +
        '<main class="admin-content">' + bodyHtml + '</main>' +
      '</div>' +
    '</div>';

    const gForm = document.getElementById('admin-global-search');
    if (gForm) {
      gForm.onsubmit = function (e) {
        e.preventDefault();
        const q = document.getElementById('admin-gs-input').value.trim();
        if (!q) return;
        window._adminQuickQuery = q;
        UI.go('#/admin/biblio');
      };
    }
  }

  async function quickBackup() {
    UI.toast('Membuat salinan database ke Google Drive...', 'info');
    const r = await window.Api.call('system.backup', {});
    UI.toast(r.message || (r.success ? 'Backup berhasil!' : 'Gagal'), r.success ? 'success' : 'error');
  }

  // ==========================================================================
  // MODUL 1: DASHBOARD ADMIN (#/admin)
  // ==========================================================================
  function renderDashboard(root) {
    const u = window.AppState.user || { nama: 'Pustakawan' };
    const boot = window.AppState.admin;
    if (!boot) {
      renderShell(root, '/admin', 'Dashboard', '<div class="grid-4"><div class="skeleton" style="height:110px"></div><div class="skeleton" style="height:110px"></div><div class="skeleton" style="height:110px"></div><div class="skeleton" style="height:110px"></div></div>');
      return;
    }
    const kpi = boot.kpi || {};
    const top = boot.topBooks || [];
    const availPct = kpi.total_eksemplar ? Math.round((kpi.buku_tersedia / kpi.total_eksemplar) * 100) : 100;

    const html = '<div class="grid-dashboard">' +
      // Kolom Utama Kiri (70%)
      '<div>' +
        '<div class="admin-hero">' +
          '<div>' +
            '<span class="hero-tag">● OPERASIONAL BACKOFFICE</span>' +
            '<h2>Halo, ' + UI.esc(u.nama) + ' — Siap kelola layanan perpustakaan hari ini</h2>' +
            '<p>Pantau sirkulasi peminjaman, cetak resi thermal, kelola koleksi MARC, dan kirim pengingat WA/Email secara instan.</p>' +
            '<div style="display:flex;gap:10px;flex-wrap:wrap">' +
              '<button type="button" class="btn btn-sm" style="background:rgba(255,255,255,0.2);color:#fff;border:1px solid rgba(255,255,255,0.35)" onclick="UI.go(\'#/admin/sirkulasi\')">' + Icons.get('repeat', 15) + ' Mulai Transaksi (F2)</button>' +
              '<button type="button" class="btn btn-sm" style="background:#fff;color:var(--indigo-primary)" onclick="UI.go(\'#/admin/biblio\')">' + Icons.get('plus', 15) + ' Katalog Buku</button>' +
            '</div>' +
          '</div>' +
          '<div class="desktop-only">' + Icons.heroBooksSvg() + '</div>' +
        '</div>' +

        // 4 Kartu KPI Utama (PRD Modul 1)
        '<div class="grid-4" style="margin-bottom:22px">' +
          kpiCard('book', kpi.total_judul || 0, 'Total Koleksi', 'Judul', '#EEF2FF', '#635BFF', '+4.2%') +
          kpiCard('books', kpi.total_eksemplar || 0, 'Total Eksemplar', 'Unit', '#E0F2FE', '#0EA5E9', '+2.8%') +
          kpiCard('repeat', kpi.buku_dipinjam || 0, 'Sedang Dipinjam', 'Aktif', '#FEF3C7', '#D97706', kpi.overdue + ' telat') +
          kpiCard('check', kpi.buku_tersedia || 0, 'Buku Tersedia', 'Siap', '#DCFCE7', '#10B981', availPct + '%') +
        '</div>' +

        // Grafik Tren Sirkulasi & Pengunjung (Chart.js)
        '<div class="card" style="margin-bottom:22px">' +
          '<div class="card-head">' +
            '<div><div class="card-title">Tren Sirkulasi & Pengunjung Harian</div><div class="card-sub">Perbandingan peminjaman buku dan kunjungan buku tamu 7 hari terakhir</div></div>' +
            '<button type="button" class="btn btn-soft btn-xs" onclick="UI.go(\'#/admin/laporan\')">Buka 21 Laporan →</button>' +
          '</div>' +
          '<div style="height:240px;position:relative"><canvas id="dash-trend-chart"></canvas></div>' +
        '</div>' +

        // Koleksi Populer & Aktif
        '<div class="card">' +
          '<div class="card-head"><div><div class="card-title">Koleksi Populer & Sering Dipinjam</div><div class="card-sub">Judul dengan tingkat sirkulasi tertinggi</div></div>' +
          '<button type="button" class="btn btn-ghost btn-xs" onclick="UI.go(\'#/admin/biblio\')">Lihat Semua</button></div>' +
          '<div class="grid-4">' +
            top.slice(0, 4).map(function (b) {
              return '<div class="book-card" style="padding:10px" onclick="UI.go(\'#/buku/' + UI.esc(b.id_biblio) + '\')">' +
                '<div class="book-cover-wrap"><img src="' + UI.esc(b.url_sampul) + '" alt=""/></div>' +
                '<div class="book-title" style="font-size:13px">' + UI.esc(b.judul) + '</div>' +
                '<div style="display:flex;justify-content:space-between;align-items:center;font-size:11.5px">' +
                  '<span style="color:var(--indigo-primary);font-weight:700">' + b.dipinjam + ' Pinjam</span>' +
                  '<span class="badge ' + (b.tersedia > 0 ? 'badge-green' : 'badge-amber') + '">' + (b.tersedia > 0 ? 'Tersedia' : 'Penuh') + '</span>' +
                '</div>' +
              '</div>';
            }).join('') +
          '</div>' +
        '</div>' +
      '</div>' +

      // Kolom Widget Kanan (30%)
      '<div style="display:flex;flex-direction:column;gap:20px">' +
        '<div class="card">' +
          '<div class="card-head" style="margin-bottom:14px"><div><div class="card-title">Target Operasional Bulanan</div><div class="card-sub">Progres layanan & koleksi</div></div></div>' +
          progressItem('Katalogisasi Koleksi Baru', 76, 'Target 25 judul/bln') +
          progressItem('Pengembalian Tepat Waktu', 88, kpi.overdue + ' keterlambatan aktif') +
          progressItem('Pelunasan Denda Anggota', 92, 'Tunggakan: ' + UI.fmtRp(kpi.total_denda_belum_lunas)) +
        '</div>' +

        '<div class="card">' +
          '<div class="card-head" style="margin-bottom:12px"><div class="card-title">Peringkat Koleksi Teratas</div><button class="btn btn-ghost btn-xs" onclick="UI.go(\'#/admin/laporan\')">Laporan</button></div>' +
          top.slice(0, 5).map(function (b) {
            return '<div style="display:flex;align-items:center;gap:10px;padding:8px 0;border-bottom:1px solid var(--border-color)">' +
              '<img src="' + UI.esc(b.url_sampul) + '" alt="" style="width:38px;height:48px;border-radius:8px;object-fit:cover;flex-shrink:0"/>' +
              '<div style="flex:1;min-width:0"><div style="font-weight:700;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + UI.esc(b.judul) + '</div>' +
              '<div style="font-size:11.5px;color:var(--text-secondary)">' + b.dipinjam + ' kali dipinjam</div></div>' +
              '<button type="button" class="btn btn-primary btn-xs" onclick="UI.go(\'#/admin/sirkulasi\')">Pinjam</button>' +
            '</div>';
          }).join('') +
        '</div>' +

        '<div class="card" style="background:var(--indigo-soft);border-color:#DDD6FE">' +
          '<div style="font-weight:700;margin-bottom:6px;display:flex;align-items:center;gap:6px">' + Icons.get('sparkle', 16) + ' Status Performa Scale Turbo</div>' +
          '<div style="font-size:12.5px;color:var(--text-secondary)">Kuota Email Gmail: <strong>' + (boot.emailQuotaLeft || 95) + '/100</strong><br/>' +
          'Antrean Verifikasi Denda: <strong>' + (kpi.pending_verifikasi_denda || 0) + ' bukti</strong><br/>' +
          'Latensi Rata-rata: <strong class="mono">' + (window.Api.Perf.history[0] ? window.Api.Perf.history[0].total + ' ms' : '0 ms (SWR)') + '</strong></div>' +
        '</div>' +
      '</div>' +
    '</div>';

    renderShell(root, '/admin', 'Dashboard Admin', html);

    // Render Chart.js Trend
    const canvas = document.getElementById('dash-trend-chart');
    if (canvas && typeof window.Chart === 'function') {
      if (dashChart) dashChart.destroy();
      const tr = boot.trend7 || [];
      dashChart = new window.Chart(canvas, {
        type: 'line',
        data: {
          labels: tr.map(function (x) { return UI.fmtDate(x.tanggal); }),
          datasets: [
            { label: 'Peminjaman', data: tr.map(function (x) { return x.pinjam; }), borderColor: '#635BFF', backgroundColor: 'rgba(99,91,255,0.12)', fill: true, tension: 0.4, borderWidth: 2.5 },
            { label: 'Pengunjung', data: tr.map(function (x) { return x.kunjungan; }), borderColor: '#38BDF8', backgroundColor: 'rgba(56,189,248,0.10)', fill: true, tension: 0.4, borderWidth: 2.5 }
          ]
        },
        options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'top' } }, scales: { y: { beginAtZero: true, grid: { color: 'rgba(148,163,184,0.15)' } }, x: { grid: { display: false } } } }
      });
    }
  }

  function kpiCard(icon, val, label, unit, bg, color, pill) {
    return '<div class="kpi-card">' +
      '<div class="kpi-top"><div class="kpi-icon" style="background:' + bg + ';color:' + color + '">' + Icons.get(icon, 20) + '</div>' +
      '<span class="badge badge-green" style="font-size:11px">' + UI.esc(pill) + '</span></div>' +
      '<div class="kpi-label">' + label + '</div>' +
      '<div class="kpi-val tabular">' + Number(val).toLocaleString('id-ID') + ' <span style="font-size:12.5px;font-weight:500;color:var(--text-muted)">' + unit + '</span></div>' +
    '</div>';
  }

  function progressItem(title, pct, sub) {
    return '<div style="margin-bottom:14px">' +
      '<div style="display:flex;justify-content:space-between;font-size:13px;font-weight:600;margin-bottom:5px"><span>' + title + '</span><span style="color:var(--accent)">' + pct + '%</span></div>' +
      '<div class="progress-track"><div class="progress-fill" style="width:' + pct + '%"></div></div>' +
      '<div style="font-size:11.5px;color:var(--text-secondary);margin-top:4px">' + sub + '</div>' +
    '</div>';
  }

  // ==========================================================================
  // MODUL 2: BIBLIOGRAFI, EKSEMPLAR & COPY CATALOGING (#/admin/biblio)
  // ==========================================================================
  async function renderBiblio(root) {
    let tab = 'biblio';
    let search = window._adminQuickQuery || '';
    window._adminQuickQuery = '';
    let ddc = '';
    let data = window.AppState.biblioCache;

    if (!data) {
      renderShell(root, '/admin/biblio', 'Manajemen Bibliografi', '<div class="skeleton" style="height:360px"></div>');
      const r = await window.Api.call('biblio.list', {});
      data = (r && r.data) || { biblio: [], eksemplar: [] };
      window.AppState.biblioCache = data;
    }

    function paint() {
      const biblio = data.biblio || [];
      const items = data.eksemplar || [];
      const bibMap = {};
      biblio.forEach(function (b) { bibMap[b.id_biblio] = b; });

      const q = search.toLowerCase();
      const filteredBib = biblio.filter(function (b) {
        if (ddc && String(b.klasifikasi_ddc || '0').charAt(0) !== ddc.charAt(0)) return false;
        if (q && (b.judul + ' ' + b.pengarang + ' ' + b.isbn_issn + ' ' + b.no_panggil_dasar).toLowerCase().indexOf(q) === -1) return false;
        return true;
      });
      const filteredItems = items.filter(function (it) {
        const b = bibMap[it.id_biblio] || {};
        if (q && (it.kode_eksemplar + ' ' + (b.judul || '') + ' ' + it.lokasi_rak).toLowerCase().indexOf(q) === -1) return false;
        return true;
      });

      const body =
        '<div class="card-head" style="margin-bottom:18px">' +
          '<div><span class="badge badge-purple" style="margin-bottom:4px">KATALOGISASI</span><h1 style="font-size:24px">Manajemen Bibliografi & Eksemplar</h1></div>' +
          '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
            '<button type="button" class="btn btn-secondary btn-sm" id="btn-copy-cat">' + Icons.get('cloud', 15) + ' Salin Katalog (MARC SRU / P2P)</button>' +
            '<button type="button" class="btn btn-primary btn-sm" id="btn-add-bib">' + Icons.get('plus', 15) + ' Tambah Bibliografi</button>' +
            '<button type="button" class="btn btn-soft btn-sm" id="btn-add-item">' + Icons.get('plus', 15) + ' Tambah Eksemplar</button>' +
          '</div>' +
        '</div>' +

        '<div style="display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin-bottom:16px">' +
          '<div class="tabs">' +
            '<button type="button" class="tab-btn ' + (tab === 'biblio' ? 'active' : '') + '" id="tb-bib">Daftar Bibliografi (' + biblio.length + ')</button>' +
            '<button type="button" class="tab-btn ' + (tab === 'items' ? 'active' : '') + '" id="tb-itm">Daftar Eksemplar (' + items.length + ')</button>' +
          '</div>' +
          '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
            '<input id="bib-q" class="input input-sm" style="width:250px" placeholder="Cari judul, pengarang, ISBN, barcode..." value="' + UI.esc(search) + '" />' +
            '<select id="bib-ddc" class="select select-sm" style="width:160px"><option value="">Semua Kelas DDC</option>' +
              ['000','100','200','300','400','500','600','700','800','900'].map(function (c) { return '<option value="' + c + '"' + (ddc === c ? ' selected' : '') + '>DDC ' + c + '</option>'; }).join('') +
            '</select>' +
          '</div>' +
        '</div>' +

        '<div class="card card-flush"><div class="table-wrap">' +
          (tab === 'biblio'
            ? '<table class="table"><thead><tr><th>Judul & Pengarang</th><th>ISBN / ISSN</th><th>DDC</th><th>Eksemplar</th><th>Format</th><th>Aksi</th></tr></thead><tbody>' +
                filteredBib.map(function (b) {
                  const cnt = items.filter(function (i) { return i.id_biblio === b.id_biblio; }).length;
                  return '<tr><td><div style="display:flex;align-items:center;gap:12px">' +
                    '<img src="' + UI.esc(b.url_sampul || Icons.bookCoverDataUri(b.judul, b.pengarang, b.klasifikasi_ddc, 0)) + '" alt="" style="width:36px;height:48px;border-radius:6px;object-fit:cover;flex-shrink:0"/>' +
                    '<div><strong>' + UI.esc(b.judul) + '</strong><div style="font-size:12px;color:var(--text-secondary)">' + UI.esc(b.pengarang) + ' • ' + UI.esc(b.tahun_terbit) + '</div></div></div></td>' +
                    '<td class="mono">' + UI.esc(b.isbn_issn || '-') + '</td>' +
                    '<td><span class="badge badge-purple mono">' + UI.esc(b.klasifikasi_ddc || '000') + '</span></td>' +
                    '<td><span class="badge badge-green">' + cnt + ' Eks</span></td>' +
                    '<td>' + (b.has_ebook || b.url_file_digital ? '<span class="badge badge-red">PDF</span>' : '<span class="badge badge-gray">Cetak</span>') + '</td>' +
                    '<td style="white-space:nowrap">' +
                      '<button type="button" class="btn btn-ghost btn-xs" onclick="ViewsAdminCore.openBibModal(\'' + UI.esc(b.id_biblio) + '\')">' + Icons.get('edit', 14) + '</button>' +
                      '<button type="button" class="btn btn-ghost btn-xs" style="color:var(--red-dark)" onclick="ViewsAdminCore.deleteBib(\'' + UI.esc(b.id_biblio) + '\')">' + Icons.get('trash', 14) + '</button>' +
                    '</td></tr>';
                }).join('') +
              '</tbody></table>'
            : '<table class="table"><thead><tr><th>Kode Barcode</th><th>Judul Koleksi</th><th>No. Panggil</th><th>Lokasi Rak</th><th>Status</th><th>Aksi</th></tr></thead><tbody>' +
                filteredItems.map(function (it) {
                  const b = bibMap[it.id_biblio] || {};
                  return '<tr><td class="mono" style="font-weight:700">' + UI.esc(it.kode_eksemplar) + '</td>' +
                    '<td><strong>' + UI.esc(b.judul || it.id_biblio) + '</strong></td>' +
                    '<td class="mono">' + UI.esc(it.no_panggil_lengkap || '-') + '</td>' +
                    '<td>' + UI.esc(it.lokasi_rak || '-') + '</td>' +
                    '<td>' + UI.badgeStatus(it.status_eksemplar) + '</td>' +
                    '<td><button type="button" class="btn btn-ghost btn-xs" style="color:var(--red-dark)" onclick="ViewsAdminCore.deleteItem(\'' + UI.esc(it.kode_eksemplar) + '\')">' + Icons.get('trash', 14) + '</button></td></tr>';
                }).join('') +
              '</tbody></table>') +
        '</div></div>';

      renderShell(root, '/admin/biblio', 'Manajemen Bibliografi', body);
      document.getElementById('tb-bib').onclick = function () { tab = 'biblio'; paint(); };
      document.getElementById('tb-itm').onclick = function () { tab = 'items'; paint(); };
      document.getElementById('bib-q').oninput = UI.debounce(function (e) { search = e.target.value; paint(); }, 180);
      document.getElementById('bib-ddc').onchange = function (e) { ddc = e.target.value; paint(); };
      document.getElementById('btn-add-bib').onclick = function () { openBibModal(null); };
      document.getElementById('btn-add-item').onclick = function () { openItemModal(); };
      document.getElementById('btn-copy-cat').onclick = openCopyCatalogModal;
    }
    paint();
  }

  function openBibModal(idBiblio, prefill) {
    const data = window.AppState.biblioCache || { biblio: [] };
    const b = prefill || (idBiblio ? data.biblio.find(function (x) { return x.id_biblio === idBiblio; }) : {}) || {};
    const html = '<form id="bib-form">' +
      '<div class="grid-2">' +
        '<div class="field"><label>Judul Buku *</label><input id="bf-judul" class="input" value="' + UI.esc(b.judul || '') + '" required /></div>' +
        '<div class="field"><label>Anak Judul</label><input id="bf-sub" class="input" value="' + UI.esc(b.anak_judul || '') + '" /></div>' +
      '</div>' +
      '<div class="grid-2">' +
        '<div class="field"><label>Pengarang *</label><input id="bf-author" class="input" value="' + UI.esc(b.pengarang || '') + '" required /></div>' +
        '<div class="field"><label>ISBN / ISSN</label><input id="bf-isbn" class="input" value="' + UI.esc(b.isbn_issn || '') + '" /></div>' +
      '</div>' +
      '<div class="grid-3">' +
        '<div class="field"><label>Penerbit</label><input id="bf-pub" class="input" value="' + UI.esc(b.penerbit || '') + '" /></div>' +
        '<div class="field"><label>Tahun Terbit</label><input id="bf-yr" class="input" value="' + UI.esc(b.tahun_terbit || new Date().getFullYear()) + '" /></div>' +
        '<div class="field"><label>Klasifikasi DDC</label><input id="bf-ddc" class="input" value="' + UI.esc(b.klasifikasi_ddc || '005.1') + '" /></div>' +
      '</div>' +
      '<div class="grid-3">' +
        '<div class="field"><label>No. Panggil Dasar</label><input id="bf-call" class="input" value="' + UI.esc(b.no_panggil_dasar || '') + '" /></div>' +
        '<div class="field"><label>Tipe Koleksi</label><select id="bf-type" class="select"><option>Buku Teks</option><option>Referensi</option><option>Fiksi</option><option>Jurnal</option></select></div>' +
        '<div class="field"><label>Bahasa</label><input id="bf-lang" class="input" value="' + UI.esc(b.bahasa || 'Indonesia') + '" /></div>' +
      '</div>' +
      '<div class="field"><label>Subjek</label><input id="bf-subj" class="input" value="' + UI.esc(b.subjek || '') + '" /></div>' +
      '<div class="field"><label>Abstrak</label><textarea id="bf-abs" class="textarea">' + UI.esc(b.abstrak || '') + '</textarea></div>' +
      '<div class="grid-2">' +
        '<div class="field"><label>Unggah Sampul (JPG/PNG ke Drive)</label><input id="bf-cov" type="file" accept="image/*" class="input" style="padding:7px" /></div>' +
        '<div class="field"><label>Unggah E-Book Digital (PDF ke Drive)</label><input id="bf-pdf" type="file" accept=".pdf" class="input" style="padding:7px" /></div>' +
      '</div>' +
      (!idBiblio ? '<div style="background:var(--indigo-soft);padding:12px 14px;border-radius:12px;margin-bottom:14px">' +
        '<strong style="font-size:13px">Generator Eksemplar Otomatis</strong>' +
        '<div class="grid-3" style="margin-top:8px">' +
          '<div class="field" style="margin:0"><label>Jumlah Eksemplar</label><input id="bf-qty" type="number" class="input input-sm" value="2" min="0" max="50" /></div>' +
          '<div class="field" style="margin:0"><label>Prefix Barcode</label><input id="bf-pfx" class="input input-sm" value="BK-2026-" /></div>' +
          '<div class="field" style="margin:0"><label>Lokasi Rak</label><input id="bf-rak" class="input input-sm" value="Rak Umum A1" /></div>' +
        '</div></div>' : '') +
      '<button type="submit" class="btn btn-primary btn-block">Simpan Bibliografi</button>' +
    '</form>';

    UI.openModal(idBiblio ? 'Sunting Bibliografi' : 'Tambah Bibliografi Baru', html, '', 'modal-lg');
    if (b.tipe_koleksi) document.getElementById('bf-type').value = b.tipe_koleksi;

    document.getElementById('bib-form').onsubmit = async function (e) {
      e.preventDefault();
      const covF = document.getElementById('bf-cov').files[0];
      const pdfF = document.getElementById('bf-pdf').files[0];
      const payload = {
        id_biblio: idBiblio || '',
        judul: document.getElementById('bf-judul').value.trim(),
        anak_judul: document.getElementById('bf-sub').value.trim(),
        pengarang: document.getElementById('bf-author').value.trim(),
        isbn_issn: document.getElementById('bf-isbn').value.trim(),
        penerbit: document.getElementById('bf-pub').value.trim(),
        tahun_terbit: document.getElementById('bf-yr').value.trim(),
        klasifikasi_ddc: document.getElementById('bf-ddc').value.trim(),
        no_panggil_dasar: document.getElementById('bf-call').value.trim() || (document.getElementById('bf-ddc').value.trim() + ' ' + document.getElementById('bf-author').value.trim().slice(0, 3).toUpperCase()),
        tipe_koleksi: document.getElementById('bf-type').value,
        bahasa: document.getElementById('bf-lang').value.trim(),
        subjek: document.getElementById('bf-subj').value.trim(),
        abstrak: document.getElementById('bf-abs').value.trim(),
        url_sampul: b.url_sampul || '',
        url_file_digital: b.url_file_digital || '',
        jumlah_eksemplar_baru: document.getElementById('bf-qty') ? Number(document.getElementById('bf-qty').value) : 0,
        prefix_barcode: document.getElementById('bf-pfx') ? document.getElementById('bf-pfx').value.trim() : '',
        lokasi_rak: document.getElementById('bf-rak') ? document.getElementById('bf-rak').value.trim() : ''
      };
      if (covF) { payload.coverBase64 = await UI.readFileAsBase64(covF); payload.coverName = covF.name; }
      if (pdfF) { payload.digitalBase64 = await UI.readFileAsBase64(pdfF); payload.digitalName = pdfF.name; }

      const r = await window.Api.call('biblio.save', payload);
      if (r.success) {
        UI.closeModal();
        UI.toast(r.message, 'success');
        window.AppState.biblioCache = null;
        await App.refreshAdmin();
        renderBiblio(document.getElementById('app'));
      } else UI.toast(r.message || 'Gagal menyimpan', 'error');
    };
  }

  function openItemModal() {
    const bib = (window.AppState.biblioCache && window.AppState.biblioCache.biblio) || [];
    const html = '<form id="itm-form">' +
      '<div class="field"><label>Judul Bibliografi</label><select id="if-bib" class="select">' +
        bib.map(function (b) { return '<option value="' + UI.esc(b.id_biblio) + '">' + UI.esc(b.judul) + '</option>'; }).join('') +
      '</select></div>' +
      '<div class="grid-2">' +
        '<div class="field"><label>Kode Barcode Eksemplar</label><input id="if-kode" class="input" value="BK-2026-' + Math.floor(1000 + Math.random() * 8999) + '" required /></div>' +
        '<div class="field"><label>Nomor Panggil Lengkap</label><input id="if-call" class="input" placeholder="005.1 MAR c.3" /></div>' +
      '</div>' +
      '<div class="grid-2">' +
        '<div class="field"><label>Lokasi Rak</label><input id="if-rak" class="input" value="Rak Umum A1" /></div>' +
        '<div class="field"><label>Status Eksemplar</label><select id="if-st" class="select"><option>Tersedia</option><option>Rusak</option><option>Hilang</option></select></div>' +
      '</div>' +
      '<button type="submit" class="btn btn-primary btn-block">Simpan Eksemplar</button>' +
    '</form>';
    UI.openModal('Tambah Unit Eksemplar Baru', html);
    document.getElementById('itm-form').onsubmit = async function (e) {
      e.preventDefault();
      const r = await window.Api.call('item.save', {
        id_biblio: document.getElementById('if-bib').value,
        kode_eksemplar: document.getElementById('if-kode').value.trim(),
        no_panggil_lengkap: document.getElementById('if-call').value.trim(),
        lokasi_rak: document.getElementById('if-rak').value.trim(),
        status_eksemplar: document.getElementById('if-st').value
      });
      if (r.success) { UI.closeModal(); UI.toast(r.message, 'success'); window.AppState.biblioCache = null; renderBiblio(document.getElementById('app')); }
      else UI.toast(r.message, 'error');
    };
  }

  function openCopyCatalogModal() {
    const html = '<form id="cc-form" style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:16px">' +
      '<select id="cc-proto" class="select select-sm" style="width:170px"><option value="SRU">MARC SRU (LOC)</option><option value="Z3950">Z39.50 Gateway</option><option value="P2P">Server P2P</option></select>' +
      '<input id="cc-q" class="input input-sm" style="flex:1;min-width:200px" placeholder="Masukkan ISBN atau kata kunci judul..." required />' +
      '<button type="submit" class="btn btn-primary btn-sm">Tarik Metadata</button>' +
    '</form><div id="cc-res"><p style="color:var(--text-secondary)">Masukkan ISBN atau judul buku untuk mengambil rekaman MARC21/OpenLibrary otomatis.</p></div>';
    UI.openModal('Salin Katalog (Copy Cataloging MARC SRU / Z39.50 / P2P)', html, '', 'modal-lg');

    document.getElementById('cc-form').onsubmit = async function (e) {
      e.preventDefault();
      const box = document.getElementById('cc-res');
      box.innerHTML = '<div class="skeleton" style="height:100px"></div>';
      const r = await window.Api.call('biblio.copyCatalog', { protocol: document.getElementById('cc-proto').value, query: document.getElementById('cc-q').value.trim() });
      const list = (r && r.data) || [];
      if (!list.length) { box.innerHTML = '<p>Tidak ditemukan hasil di server katalog eksternal.</p>'; return; }
      window._ccResults = list;
      box.innerHTML = list.map(function (it, idx) {
        return '<div style="display:flex;justify-content:space-between;align-items:center;gap:12px;padding:12px;border:1px solid var(--border-color);border-radius:10px;margin-bottom:8px">' +
          '<div><strong>' + UI.esc(it.judul) + '</strong><div style="font-size:12.5px;color:var(--text-secondary)">' + UI.esc(it.pengarang) + ' • ISBN ' + UI.esc(it.isbn_issn || '-') + ' • DDC ' + UI.esc(it.klasifikasi_ddc || '000') + ' (' + UI.esc(it.sumber) + ')</div></div>' +
          '<button type="button" class="btn btn-primary btn-xs" onclick="ViewsAdminCore.openBibModal(null, window._ccResults[' + idx + '])">Impor ke Form</button>' +
        '</div>';
      }).join('');
    };
  }

  async function deleteBib(id) {
    if (!confirm('Hapus bibliografi dan seluruh eksemplarnya?')) return;
    const r = await window.Api.call('biblio.delete', { id_biblio: id });
    UI.toast(r.message, r.success ? 'success' : 'error');
    if (r.success) { window.AppState.biblioCache = null; renderBiblio(document.getElementById('app')); }
  }

  async function deleteItem(kode) {
    if (!confirm('Hapus eksemplar ' + kode + '?')) return;
    const r = await window.Api.call('item.delete', { kode_eksemplar: kode });
    UI.toast(r.message, r.success ? 'success' : 'error');
    if (r.success) { window.AppState.biblioCache = null; renderBiblio(document.getElementById('app')); }
  }

  // ==========================================================================
  // MODUL 2B: PERALATAN BIBLIOGRAFI (6 Alat: Label, Barcode, Katalog, MARC, Biblio/Item CSV)
  // ==========================================================================
  async function renderBiblioTools(root) {
    let tab = 'labels';
    let data = window.AppState.biblioCache;
    if (!data) {
      const r = await window.Api.call('biblio.list', {});
      data = (r && r.data) || { biblio: [], eksemplar: [] };
      window.AppState.biblioCache = data;
    }
    const bibMap = {};
    data.biblio.forEach(function (b) { bibMap[b.id_biblio] = b; });

    function paint() {
      const ddcColors = { '0':'#635BFF','1':'#8B5CF6','2':'#10B981','3':'#0EA5E9','4':'#14B8A6','5':'#F59E0B','6':'#EF4444','7':'#EC4899','8':'#F97316','9':'#64748B' };
      let content = '';
      if (tab === 'labels') {
        content = '<div class="card"><div class="card-head"><div><div class="card-title">Cetak Label Punggung Koleksi (Call Number)</div><div class="card-sub">Pratinjau label punggung buku berkode warna DDC siap cetak ke stiker A4</div></div>' +
          '<button type="button" class="btn btn-primary btn-sm" id="btn-print-labels">' + Icons.get('printer', 15) + ' Cetak Label</button></div>' +
          '<div id="labels-grid" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr));gap:12px">' +
            data.eksemplar.slice(0, 18).map(function (it) {
              const b = bibMap[it.id_biblio] || {};
              const clr = ddcColors[String(b.klasifikasi_ddc || '0').charAt(0)] || '#635BFF';
              return '<div style="border:1.5px solid #CBD5E1;border-radius:8px;overflow:hidden;background:#fff;color:#0F172A;text-align:center">' +
                '<div style="background:' + clr + ';color:#fff;font-size:10px;font-weight:700;padding:4px">SIMPERPUS NUSANTARA</div>' +
                '<div style="padding:10px 8px;font-family:var(--font-mono);font-weight:800;font-size:14px;line-height:1.4">' +
                  UI.esc((it.no_panggil_lengkap || b.no_panggil_dasar || '000').replace(/\s+/g, '\n')).replace(/\n/g, '<br/>') +
                '</div><div style="font-size:10px;padding:3px;border-top:1px dashed #CBD5E1;color:#64748B">' + UI.esc(it.kode_eksemplar) + '</div></div>';
            }).join('') +
          '</div></div>';
      } else if (tab === 'barcodes') {
        content = '<div class="card"><div class="card-head"><div><div class="card-title">Cetak Barcode Eksemplar (Code128)</div><div class="card-sub">Barcode siap pindai scanner laser untuk seluruh unit eksemplar</div></div>' +
          '<button type="button" class="btn btn-primary btn-sm" id="btn-print-barcodes">' + Icons.get('printer', 15) + ' Cetak Lembar Barcode</button></div>' +
          '<div id="barcodes-grid" style="display:grid;grid-template-columns:repeat(auto-fill,minmax(210px,1fr));gap:12px">' +
            data.eksemplar.slice(0, 12).map(function (it, idx) {
              const b = bibMap[it.id_biblio] || {};
              return '<div style="border:1px solid #CBD5E1;border-radius:8px;padding:10px;background:#fff;color:#0F172A;text-align:center">' +
                '<div style="font-size:11px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + UI.esc(b.judul || it.kode_eksemplar) + '</div>' +
                '<svg id="bc-itm-' + idx + '" style="max-width:100%;height:46px"></svg></div>';
            }).join('') +
          '</div></div>';
      } else if (tab === 'catalog') {
        content = '<div class="card"><div class="card-head"><div><div class="card-title">Cetak Katalog Buku</div><div class="card-sub">Daftar katalog terformat rapi siap cetak / simpan PDF</div></div>' +
          '<button type="button" class="btn btn-primary btn-sm" onclick="PdfGen.generateReportPdf({reportId:\'KATALOG\',title:\'Katalog Induk Bibliografi SIMPerpus\',columns:[\'No Panggil\',\'Judul\',\'Pengarang\',\'Penerbit\',\'Tahun\',\'ISBN\'],rows:window.AppState.biblioCache.biblio.map(b=>[b.no_panggil_dasar,b.judul,b.pengarang,b.penerbit,b.tahun_terbit,b.isbn_issn])})">' + Icons.get('download', 15) + ' Unduh Katalog PDF</button></div>' +
          '<div class="table-wrap"><table class="table"><thead><tr><th>No. Panggil</th><th>Judul</th><th>Pengarang</th><th>Penerbit / Tahun</th><th>ISBN</th></tr></thead><tbody>' +
            data.biblio.map(function (b) { return '<tr><td class="mono">' + UI.esc(b.no_panggil_dasar) + '</td><td><strong>' + UI.esc(b.judul) + '</strong></td><td>' + UI.esc(b.pengarang) + '</td><td>' + UI.esc(b.penerbit) + ' (' + UI.esc(b.tahun_terbit) + ')</td><td class="mono">' + UI.esc(b.isbn_issn) + '</td></tr>'; }).join('') +
          '</tbody></table></div></div>';
      } else if (tab === 'marc') {
        content = '<div class="card"><div class="card-head"><div><div class="card-title">Ekspor & Impor Standar MARCXML</div><div class="card-sub">Pertukaran metadata bibliografi standar perpustakaan internasional</div></div>' +
          '<button type="button" class="btn btn-primary btn-sm" id="btn-exp-marc">' + Icons.get('download', 15) + ' Unduh MARCXML (.xml)</button></div>' +
          '<p style="color:var(--text-secondary)">Ekspor seluruh ' + data.biblio.length + ' rekaman bibliografi ke berkas XML standar <code>&lt;collection xmlns="http://www.loc.gov/MARC21/slim"&gt;</code>.</p></div>';
      } else {
        const isBib = tab === 'csv-bib';
        content = '<div class="grid-2">' +
          '<div class="card"><h3 style="margin-bottom:8px">Ekspor ' + (isBib ? 'Bibliografi' : 'Eksemplar') + ' ke CSV</h3>' +
            '<p style="color:var(--text-secondary);margin-bottom:14px">Unduh data lengkap beserta header standar untuk dibuka di Excel / Google Sheets.</p>' +
            '<button type="button" class="btn btn-success btn-sm" id="btn-exp-csv">' + Icons.get('download', 15) + ' Unduh CSV Sekarang</button></div>' +
          '<div class="card"><h3 style="margin-bottom:8px">Impor Massal Bertahap (Chunking 200 Baris)</h3>' +
            '<p style="color:var(--text-secondary);margin-bottom:12px">Aman terhadap batas eksekusi 6 menit GAS. Unggah berkas CSV ber-header.</p>' +
            '<input type="file" id="imp-csv-file" accept=".csv" class="input" style="padding:7px;margin-bottom:10px" />' +
            '<div id="imp-prog-wrap" class="hidden" style="margin-bottom:10px"><div class="progress-track"><div id="imp-prog-bar" class="progress-fill" style="width:0%"></div></div><div id="imp-prog-txt" style="font-size:12px;margin-top:4px"></div></div>' +
            '<button type="button" class="btn btn-primary btn-sm" id="btn-imp-csv">' + Icons.get('upload', 15) + ' Mulai Impor Massal</button></div>' +
        '</div>';
      }

      const html = '<div class="card-head"><div><h1 style="font-size:24px">Peralatan Bibliografi</h1><p class="card-sub">Cetak label punggung, barcode Code128, katalog PDF, MARCXML, dan impor/ekspor massal.</p></div></div>' +
        '<div class="tabs" style="margin-bottom:20px">' +
          [['labels','Cetak Label'],['barcodes','Cetak Barcode'],['catalog','Cetak Katalog'],['marc','Ekspor MARC'],['csv-bib','CSV Bibliografi'],['csv-itm','CSV Eksemplar']].map(function (t) {
            return '<button type="button" class="tab-btn ' + (tab === t[0] ? 'active' : '') + '" data-bt="' + t[0] + '">' + t[1] + '</button>';
          }).join('') +
        '</div>' + content;

      renderShell(root, '/admin/biblio-tools', 'Peralatan Bibliografi', html);
      document.querySelectorAll('[data-bt]').forEach(function (b) { b.onclick = function () { tab = b.dataset.bt; paint(); }; });

      if (tab === 'barcodes' && typeof window.JsBarcode === 'function') {
        data.eksemplar.slice(0, 12).forEach(function (it, idx) {
          try { window.JsBarcode('#bc-itm-' + idx, it.kode_eksemplar, { format: 'CODE128', height: 34, width: 1.3, fontSize: 10, margin: 2 }); } catch (e) {}
        });
      }
      const pLbl = document.getElementById('btn-print-labels');
      if (pLbl) pLbl.onclick = function () { document.getElementById('print-stage').innerHTML = document.getElementById('labels-grid').outerHTML; window.print(); };
      const pBar = document.getElementById('btn-print-barcodes');
      if (pBar) pBar.onclick = function () { document.getElementById('print-stage').innerHTML = document.getElementById('barcodes-grid').outerHTML; window.print(); };
      const expMarc = document.getElementById('btn-exp-marc');
      if (expMarc) expMarc.onclick = function () {
        const xml = '<?xml version="1.0" encoding="UTF-8"?>\n<collection xmlns="http://www.loc.gov/MARC21/slim">\n' +
          data.biblio.map(function (b) {
            return '  <record><datafield tag="020" ind1=" " ind2=" "><subfield code="a">' + UI.esc(b.isbn_issn) + '</subfield></datafield>' +
              '<datafield tag="082" ind1="0" ind2="4"><subfield code="a">' + UI.esc(b.klasifikasi_ddc) + '</subfield></datafield>' +
              '<datafield tag="100" ind1="1" ind2=" "><subfield code="a">' + UI.esc(b.pengarang) + '</subfield></datafield>' +
              '<datafield tag="245" ind1="1" ind2="0"><subfield code="a">' + UI.esc(b.judul) + '</subfield></datafield></record>';
          }).join('\n') + '\n</collection>';
        const blob = new Blob([xml], { type: 'application/xml' });
        const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'simperpus_marc21.xml'; a.click();
        UI.toast('Berkas MARCXML berhasil diekspor!', 'success');
      };
      const expCsv = document.getElementById('btn-exp-csv');
      if (expCsv) expCsv.onclick = function () {
        if (tab === 'csv-bib') UI.downloadCsv('simperpus_biblio.csv', ['id_biblio','judul','pengarang','isbn_issn','penerbit','tahun_terbit','klasifikasi_ddc','no_panggil_dasar','tipe_koleksi'], data.biblio.map(function (b) { return [b.id_biblio,b.judul,b.pengarang,b.isbn_issn,b.penerbit,b.tahun_terbit,b.klasifikasi_ddc,b.no_panggil_dasar,b.tipe_koleksi]; }));
        else UI.downloadCsv('simperpus_eksemplar.csv', ['kode_eksemplar','id_biblio','no_panggil_lengkap','lokasi_rak','status_eksemplar','tanggal_perolehan'], data.eksemplar.map(function (i) { return [i.kode_eksemplar,i.id_biblio,i.no_panggil_lengkap,i.lokasi_rak,i.status_eksemplar,i.tanggal_perolehan]; }));
      };
      const impCsv = document.getElementById('btn-imp-csv');
      if (impCsv) impCsv.onclick = async function () {
        const f = document.getElementById('imp-csv-file').files[0];
        if (!f) { UI.toast('Pilih berkas CSV terlebih dahulu.', 'warning'); return; }
        const rows = UI.parseCsv(await f.text());
        if (!rows.length) { UI.toast('CSV kosong atau format tidak valid.', 'error'); return; }
        document.getElementById('imp-prog-wrap').classList.remove('hidden');
        const chunkSize = 200;
        let done = 0;
        for (let i = 0; i < rows.length; i += chunkSize) {
          await window.Api.call('data.importChunk', { target: tab === 'csv-bib' ? 'Biblio' : 'Eksemplar', rows: rows.slice(i, i + chunkSize) });
          done = Math.min(rows.length, i + chunkSize);
          document.getElementById('imp-prog-bar').style.width = Math.round((done / rows.length) * 100) + '%';
          document.getElementById('imp-prog-txt').textContent = 'Diproses ' + done + ' / ' + rows.length + ' baris...';
        }
        window.AppState.biblioCache = null;
        UI.toast('Impor massal selesai (' + rows.length + ' baris)!', 'success');
      };
    }
    paint();
  }

  // ==========================================================================
  // MODUL 3: SIRKULASI — MULAI TRANSAKSI + CETAK RESI THERMAL (#/admin/sirkulasi)
  // ==========================================================================
  function renderCirculationCounter(root) {
    let subTab = 'loans';

    function paint() {
      const ctx = activeMemberCtx;
      const m = ctx && ctx.member;
      const activeLoans = (ctx && ctx.activeLoans) || [];
      const pct = m ? Math.min(100, Math.round((activeLoans.length / (m.maks_pinjaman || 5)) * 100)) : 0;

      const body =
        '<div class="card" style="margin-bottom:20px">' +
          '<div style="display:flex;align-items:center;justify-content:space-between;gap:14px;flex-wrap:wrap">' +
            '<div><span class="badge badge-purple">LOKET SIRKULASI • F2</span><h1 style="font-size:22px;margin-top:4px">Mulai Transaksi Peminjaman & Pengembalian</h1></div>' +
            '<form id="circ-lookup-form" style="display:flex;gap:8px;flex:1;max-width:460px">' +
              '<input id="circ-mid" class="input" placeholder="Scan / Ketik ID Anggota (Contoh: ANG-2025-001)" value="' + UI.esc(m ? m.id_anggota : '') + '" required />' +
              '<button type="submit" class="btn btn-primary">' + Icons.get('arrowRight', 16) + ' Mulai</button>' +
            '</form>' +
          '</div>' +
        '</div>' +

        (m ? (
          // Strip Anggota Aktif (sesuai Stitch)
          '<div class="card" style="border-left:5px solid var(--indigo-primary);margin-bottom:20px;display:flex;align-items:center;justify-content:space-between;gap:18px;flex-wrap:wrap">' +
            '<div style="display:flex;align-items:center;gap:14px">' +
              '<div style="width:52px;height:52px;border-radius:50%;background:var(--indigo-soft);color:var(--indigo-primary);display:grid;place-items:center;font-weight:800;font-size:20px">' + UI.esc(m.nama_lengkap.charAt(0)) + '</div>' +
              '<div><div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap"><strong style="font-size:17px">' + UI.esc(m.nama_lengkap) + '</strong><span class="badge badge-purple">' + UI.esc(m.nama_tipe) + '</span>' + UI.badgeStatus(m.status_akun) + '</div>' +
              '<div class="mono" style="font-size:12.5px;color:var(--text-secondary)">ID: ' + UI.esc(m.id_anggota) + ' • Exp ' + UI.fmtDate(m.tanggal_kadaluarsa) + ' • ' + UI.esc(m.instansi || '') + '</div></div>' +
            '</div>' +
            '<div style="min-width:190px"><div style="display:flex;justify-content:space-between;font-size:12.5px;font-weight:600;margin-bottom:4px"><span>Kuota Pinjaman</span><span>' + activeLoans.length + ' / ' + (m.maks_pinjaman || 5) + ' Buku</span></div>' +
            '<div class="progress-track"><div class="progress-fill" style="width:' + pct + '%"></div></div></div>' +
            '<button type="button" class="btn btn-danger-soft btn-sm" id="circ-end">Akhiri Transaksi</button>' +
          '</div>' +

          // Workspace 6 Tab (Loans, Renewals, Returns, Reservations, Fines, History)
          '<div class="card">' +
            '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:16px">' +
              '<div class="tabs">' +
                [['loans','Pinjaman (' + activeLoans.length + ')'],['returns','Pengembalian'],['reservations','Reservasi (' + ctx.reservations.length + ')'],['fines','Denda (' + ctx.fines.length + ')'],['history','Riwayat (' + ctx.history.length + ')']].map(function (t) {
                  return '<button type="button" class="tab-btn ' + (subTab === t[0] ? 'active' : '') + '" data-ct="' + t[0] + '">' + t[1] + '</button>';
                }).join('') +
              '</div>' +
              '<span class="badge badge-green">✓ Kalender Hari Libur Tersinkron</span>' +
            '</div>' +

            // Scan Barcode Eksemplar untuk Peminjaman Instan
            (subTab === 'loans' || subTab === 'returns'
              ? '<form id="circ-scan-form" style="display:flex;gap:8px;margin-bottom:18px;background:var(--bg-subtle);padding:12px;border-radius:12px">' +
                  '<input id="circ-barcode" class="input" placeholder="' + (subTab === 'loans' ? 'Scan Kode Barcode Eksemplar untuk PINJAM (Contoh: BK-2025-0002)...' : 'Scan Kode Barcode Eksemplar untuk KEMBALIKAN...') + '" required />' +
                  '<button type="submit" class="btn btn-primary">' + Icons.get('plus', 15) + (subTab === 'loans' ? ' Pinjam & Resi' : ' Kembalikan') + '</button>' +
                '</form>' : '') +

            renderCircSubTab(subTab, ctx) +
          '</div>'
        ) : '<div class="card empty-state">' + Icons.get('repeat', 46) + '<h3>Siap Melayani Transaksi Sirkulasi</h3><p>Scan kartu anggota atau masukkan ID Anggota di atas (contoh preview: <code>ANG-2025-001</code>) untuk memulai peminjaman, perpanjangan, pengembalian, dan cetak resi thermal 58/80mm.</p>' +
          '<button type="button" class="btn btn-soft btn-sm" onclick="document.getElementById(\'circ-mid\').value=\'ANG-2025-001\';document.getElementById(\'circ-lookup-form\').requestSubmit()">Muat Anggota Demo (ANG-2025-001)</button></div>');

      renderShell(root, '/admin/sirkulasi', 'Sirkulasi — Mulai Transaksi', body);

      document.getElementById('circ-lookup-form').onsubmit = async function (e) {
        e.preventDefault();
        const r = await window.Api.call('circulation.lookup', { id_anggota: document.getElementById('circ-mid').value.trim() });
        if (r.success) { activeMemberCtx = r.data; paint(); }
        else UI.toast(r.message || 'Anggota tidak ditemukan', 'error');
      };

      const endBtn = document.getElementById('circ-end');
      if (endBtn) endBtn.onclick = function () { activeMemberCtx = null; paint(); };
      document.querySelectorAll('[data-ct]').forEach(function (b) { b.onclick = function () { subTab = b.dataset.ct; paint(); }; });

      const scanForm = document.getElementById('circ-scan-form');
      if (scanForm) {
        scanForm.onsubmit = async function (e) {
          e.preventDefault();
          const kode = document.getElementById('circ-barcode').value.trim();
          if (subTab === 'loans') {
            const r = await window.Api.call('circulation.loan', { id_anggota: m.id_anggota, kode_eksemplar: kode });
            if (r.success) {
              UI.toast(r.message, 'success');
              await refreshCircMember();
              window.StrukUI.pratinjau({ jenis: 'RESI_PINJAM', data: window.StrukUI.dataResiPinjam(r.data), nomor: r.data.id_transaksi, waNomor: r.data.wa_anggota });
            } else UI.toast(r.message, 'error');
          } else {
            await processReturn({ kode_eksemplar: kode });
          }
        };
      }
    }

    async function refreshCircMember() {
      if (!activeMemberCtx) return;
      const r = await window.Api.call('circulation.lookup', { id_anggota: activeMemberCtx.member.id_anggota });
      if (r.success) activeMemberCtx = r.data;
      window.AppState.biblioCache = null;
      await App.refreshAdmin();
      paint();
    }

    async function processReturn(payload) {
      const r = await window.Api.call('circulation.return', payload);
      if (r.success) {
        UI.toast(r.message, 'success');
        await refreshCircMember();
        window.StrukUI.pratinjau({ jenis: 'RESI_KEMBALI', data: window.StrukUI.dataResiKembali(r.data), nomor: r.data.id_transaksi, waNomor: r.data.wa_anggota });
      } else UI.toast(r.message, 'error');
    }

    window._circAction = {
      renew: async function (trxId) {
        const r = await window.Api.call('circulation.renew', { id_transaksi: trxId });
        UI.toast(r.message, r.success ? 'success' : 'error');
        if (r.success) await refreshCircMember();
      },
      ret: function (trxId, bayarLangsung, waiveFine) {
        processReturn({ id_transaksi: trxId, bayarLangsung: !!bayarLangsung, waiveFine: !!waiveFine });
      },
      printLoan: function (trxId) {
        const trx = (activeMemberCtx.activeLoans || []).find(function (l) { return l.id_transaksi === trxId; });
        if (!trx) return;
        window.StrukUI.pratinjau({ jenis: 'RESI_PINJAM', data: window.StrukUI.dataResiPinjam(Object.assign({}, trx, { nama_anggota: activeMemberCtx.member.nama_lengkap })), nomor: trx.id_transaksi, waNomor: activeMemberCtx.member.no_telepon });
      }
    };

    paint();
  }

  function renderCircSubTab(subTab, ctx) {
    if (subTab === 'loans' || subTab === 'returns') {
      const list = ctx.activeLoans || [];
      return '<div class="table-wrap"><table class="table"><thead><tr><th>Koleksi & Barcode</th><th>Tgl Pinjam</th><th>Jatuh Tempo</th><th>Estimasi Denda</th><th>Aksi Cepat</th></tr></thead><tbody>' +
        (list.length ? list.map(function (l) {
          const late = Number(l.hari_terlambat || 0);
          return '<tr><td><strong>' + UI.esc(l.judul) + '</strong><div class="mono" style="font-size:12px;color:var(--text-secondary)">' + UI.esc(l.kode_eksemplar) + ' • ' + UI.esc(l.id_transaksi) + '</div></td>' +
            '<td class="tabular">' + UI.fmtDate(l.tanggal_pinjam) + '</td>' +
            '<td class="tabular"><span class="badge ' + (late > 0 ? 'badge-red' : 'badge-blue') + '">' + UI.fmtDate(l.tanggal_jatuh_tempo) + (late > 0 ? ' (' + late + ' hr)' : '') + '</span></td>' +
            '<td class="tabular" style="font-weight:700;color:' + (l.estimasi_denda > 0 ? 'var(--red-dark)' : 'var(--green)') + '">' + (l.estimasi_denda > 0 ? UI.fmtRp(l.estimasi_denda) : 'Rp 0 (Tepat)') + '</td>' +
            '<td style="white-space:nowrap;display:flex;gap:6px;flex-wrap:wrap">' +
              '<button type="button" class="btn btn-soft btn-xs" onclick="window._circAction.renew(\'' + UI.esc(l.id_transaksi) + '\')">Perpanjang</button>' +
              '<button type="button" class="btn btn-success btn-xs" onclick="window._circAction.ret(\'' + UI.esc(l.id_transaksi) + '\', true, false)">Kembali' + (l.estimasi_denda > 0 ? ' + Lunas' : '') + '</button>' +
              (l.estimasi_denda > 0 ? '<button type="button" class="btn btn-secondary btn-xs" onclick="window._circAction.ret(\'' + UI.esc(l.id_transaksi) + '\', false, false)">Kembali (Invoice)</button><button type="button" class="btn btn-danger-soft btn-xs" onclick="window._circAction.ret(\'' + UI.esc(l.id_transaksi) + '\', false, true)">Bebas Denda</button>' : '') +
              '<button type="button" class="btn btn-ghost btn-xs" title="Cetak Resi Thermal" onclick="window._circAction.printLoan(\'' + UI.esc(l.id_transaksi) + '\')">' + Icons.get('printer', 14) + '</button>' +
            '</td></tr>';
        }).join('') : '<tr><td colspan="5" style="text-align:center;padding:24px;color:var(--text-secondary)">Tidak ada peminjaman aktif untuk anggota ini.</td></tr>') +
      '</tbody></table></div>';
    }
    if (subTab === 'reservations') {
      return '<div class="table-wrap"><table class="table"><thead><tr><th>ID</th><th>Judul</th><th>Tgl Reservasi</th><th>Batas Ambil</th><th>Status</th></tr></thead><tbody>' +
        (ctx.reservations.map(function (r) { return '<tr><td class="mono">' + UI.esc(r.id_reservasi) + '</td><td><strong>' + UI.esc(r.judul) + '</strong></td><td>' + UI.fmtDate(r.tanggal_reservasi) + '</td><td>' + UI.fmtDate(r.batas_ambil) + '</td><td>' + UI.badgeStatus(r.status_reservasi) + '</td></tr>'; }).join('') || '<tr><td colspan="5" style="text-align:center;padding:22px">Belum ada reservasi.</td></tr>') +
      '</tbody></table></div>';
    }
    if (subTab === 'fines') {
      return '<div class="table-wrap"><table class="table"><thead><tr><th>ID Tagihan</th><th>Uraian Denda</th><th>Nominal</th><th>Status</th><th>Aksi</th></tr></thead><tbody>' +
        (ctx.fines.map(function (f) { return '<tr><td class="mono">' + UI.esc(f.TagihanID) + '</td><td>' + UI.esc(f.NamaTagihan) + '</td><td class="tabular" style="font-weight:700">' + UI.fmtRp(f.Jumlah) + '</td><td>' + UI.badgeStatus(f.Status) + '</td><td><button class="btn btn-soft btn-xs" onclick="UI.go(\'#/admin/tagihan\')">Kelola Tagihan</button></td></tr>'; }).join('') || '<tr><td colspan="5" style="text-align:center;padding:22px">Tidak ada denda tercatat.</td></tr>') +
      '</tbody></table></div>';
    }
    return '<div class="table-wrap"><table class="table"><thead><tr><th>ID Trx</th><th>Judul</th><th>Pinjam</th><th>Kembali</th><th>Status</th></tr></thead><tbody>' +
      ctx.history.map(function (h) { return '<tr><td class="mono">' + UI.esc(h.id_transaksi) + '</td><td>' + UI.esc(h.judul) + '</td><td>' + UI.fmtDate(h.tanggal_pinjam) + '</td><td>' + UI.fmtDate(h.tanggal_kembali) + '</td><td>' + UI.badgeStatus(h.status_transaksi) + '</td></tr>'; }).join('') +
    '</tbody></table></div>';
  }

  // ==========================================================================
  // MODUL 3B: KELOLA SIRKULASI (Sejarah, Jatuh Tempo, Terlambat, Aturan, Reservasi)
  // ==========================================================================
  async function renderCirculationManage(root) {
    let tab = 'due';
    let q = '';
    renderShell(root, '/admin/sirkulasi-kelola', 'Kelola Sirkulasi & Pengingat', '<div class="skeleton" style="height:340px"></div>');
    const r = await window.Api.call('circulation.overview', {});
    const data = (r && r.data) || { loans: [], reservations: [], rules: [], emailQuotaLeft: 95 };

    function paint() {
      const today = new Date().toISOString().slice(0, 10);
      const loans = data.loans || [];
      const overdue = loans.filter(function (l) { return l.status_transaksi !== 'Kembali' && String(l.tanggal_jatuh_tempo).slice(0, 10) < today; });
      const dueSoon = loans.filter(function (l) {
        if (l.status_transaksi === 'Kembali') return false;
        const diff = Math.round((new Date(String(l.tanggal_jatuh_tempo).slice(0, 10)) - new Date(today)) / 86400000);
        return diff <= 3;
      });
      const filteredHistory = loans.filter(function (l) {
        return !q || (l.id_anggota + ' ' + l.nama_anggota + ' ' + l.judul + ' ' + l.kode_eksemplar).toLowerCase().indexOf(q.toLowerCase()) > -1;
      });

      let content = '';
      if (tab === 'due' || tab === 'overdue') {
        const list = tab === 'overdue' ? overdue : dueSoon;
        content = '<div class="card card-flush">' +
          '<div style="padding:16px 20px;border-bottom:1px solid var(--border-color);display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px">' +
            '<div><strong>' + (tab === 'overdue' ? 'Daftar Keterlambatan (' + overdue.length + ')' : 'Jatuh Tempo & Pengingat (' + dueSoon.length + ')') + '</strong>' +
            '<span class="badge badge-cyan" style="margin-left:10px">Kuota Email: ' + data.emailQuotaLeft + '/100</span></div>' +
            (list.length ? '<button type="button" class="btn btn-primary btn-sm" id="btn-remind-bulk">' + Icons.get('send', 14) + ' Kirim Pengingat WA & Email Massal (' + list.length + ')</button>' : '') +
          '</div>' +
          '<div class="table-wrap"><table class="table"><thead><tr><th>Anggota</th><th>Buku & Eksemplar</th><th>Jatuh Tempo</th><th>Status</th><th>Pengingat</th></tr></thead><tbody>' +
            (list.length ? list.map(function (l) {
              return '<tr><td><strong>' + UI.esc(l.nama_anggota) + '</strong><div class="mono" style="font-size:11.5px;color:var(--text-secondary)">' + UI.esc(l.id_anggota) + ' • ' + UI.esc(l.wa_anggota || l.email_anggota) + '</div></td>' +
                '<td><strong>' + UI.esc(l.judul) + '</strong><div class="mono" style="font-size:11.5px;color:var(--text-secondary)">' + UI.esc(l.kode_eksemplar) + '</div></td>' +
                '<td class="tabular">' + UI.fmtDate(l.tanggal_jatuh_tempo) + '</td>' +
                '<td>' + (l.hari_terlambat > 0 ? '<span class="badge badge-red">Telat ' + l.hari_terlambat + ' hr</span>' : '<span class="badge badge-amber">Segera Jatuh Tempo</span>') + '</td>' +
                '<td><button type="button" class="btn btn-soft btn-xs" onclick="ViewsAdminCore.sendSingleRemind(\'' + UI.esc(l.id_transaksi) + '\')">' + Icons.get('send', 13) + ' Kirim WA/Email</button></td></tr>';
            }).join('') : '<tr><td colspan="5" style="text-align:center;padding:28px;color:var(--text-secondary)">Tidak ada peminjaman yang masuk tenggat saat ini.</td></tr>') +
          '</tbody></table></div></div>';
      } else if (tab === 'history') {
        content = '<div class="card card-flush">' +
          '<div style="padding:16px 20px;border-bottom:1px solid var(--border-color);display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px">' +
            '<input id="hist-q" class="input input-sm" style="width:280px" placeholder="Cari ID Anggota, Nama, atau Judul..." value="' + UI.esc(q) + '" />' +
            '<div style="display:flex;gap:8px">' +
              '<button type="button" class="btn btn-secondary btn-sm" id="hist-csv">' + Icons.get('download', 14) + ' Export CSV</button>' +
              '<button type="button" class="btn btn-danger-soft btn-sm" id="hist-pdf">' + Icons.get('fileText', 14) + ' Export PDF</button>' +
            '</div>' +
          '</div>' +
          '<div class="table-wrap"><table class="table"><thead><tr><th>ID Trx</th><th>Anggota</th><th>Buku</th><th>Pinjam</th><th>Jatuh Tempo</th><th>Kembali</th><th>Status</th></tr></thead><tbody>' +
            filteredHistory.map(function (l) {
              return '<tr><td class="mono">' + UI.esc(l.id_transaksi) + '</td><td><strong>' + UI.esc(l.nama_anggota) + '</strong><div class="mono" style="font-size:11px">' + UI.esc(l.id_anggota) + '</div></td><td>' + UI.esc(l.judul) + '</td><td class="tabular">' + UI.fmtDate(l.tanggal_pinjam) + '</td><td class="tabular">' + UI.fmtDate(l.tanggal_jatuh_tempo) + '</td><td class="tabular">' + UI.fmtDate(l.tanggal_kembali) + '</td><td>' + UI.badgeStatus(l.status_transaksi) + '</td></tr>';
            }).join('') +
          '</tbody></table></div></div>';
      } else if (tab === 'rules') {
        content = '<div class="card card-flush">' +
          '<div style="padding:16px 20px;border-bottom:1px solid var(--border-color);display:flex;justify-content:space-between;align-items:center"><strong>Matriks Aturan Peminjaman (Tipe Anggota × Tipe Koleksi)</strong>' +
          '<button type="button" class="btn btn-primary btn-sm" id="btn-add-rule">+ Tambah Aturan</button></div>' +
          '<div class="table-wrap"><table class="table"><thead><tr><th>ID</th><th>Tipe Anggota</th><th>Tipe Koleksi</th><th>Maks Pinjam</th><th>Periode</th><th>Perpanjangan</th><th>Denda/Hari</th><th>Toleransi</th></tr></thead><tbody>' +
            data.rules.map(function (ru) {
              return '<tr><td class="mono">' + UI.esc(ru.id_aturan) + '</td><td><span class="badge badge-purple">' + UI.esc(ru.id_tipe_anggota) + '</span></td><td>' + UI.esc(ru.tipe_koleksi) + '</td><td class="tabular">' + ru.jumlah_pinjaman + ' buku</td><td class="tabular">' + ru.periode_peminjaman + ' hr</td><td class="tabular">' + ru.batas_perpanjangan + 'x</td><td class="tabular">' + UI.fmtRp(ru.denda_harian) + '</td><td class="tabular">' + ru.toleransi_keterlambatan + ' hr</td></tr>';
            }).join('') +
          '</tbody></table></div></div>';
      } else {
        content = '<div class="card card-flush"><div class="table-wrap"><table class="table"><thead><tr><th>ID</th><th>Anggota</th><th>Judul</th><th>Tgl Reservasi</th><th>Batas Ambil</th><th>Status</th><th>Aksi</th></tr></thead><tbody>' +
          data.reservations.map(function (rs) {
            return '<tr><td class="mono">' + UI.esc(rs.id_reservasi) + '</td><td><strong>' + UI.esc(rs.nama_anggota) + '</strong></td><td>' + UI.esc(rs.judul) + '</td><td>' + UI.fmtDate(rs.tanggal_reservasi) + '</td><td>' + UI.fmtDate(rs.batas_ambil) + '</td><td>' + UI.badgeStatus(rs.status_reservasi) + '</td>' +
              '<td>' + (rs.status_reservasi === 'Menunggu' ? '<button class="btn btn-success btn-xs" onclick="ViewsAdminCore.updRes(\'' + UI.esc(rs.id_reservasi) + '\',\'Siap Diambil\')">Siap Diambil</button>' : '-') + '</td></tr>';
          }).join('') +
        '</tbody></table></div></div>';
      }

      const html = '<div class="card-head"><div><h1 style="font-size:24px">Kelola Sirkulasi, Jatuh Tempo & Aturan</h1></div></div>' +
        '<div class="tabs" style="margin-bottom:18px">' +
          [['due','Jatuh Tempo (' + dueSoon.length + ')'],['overdue','Keterlambatan (' + overdue.length + ')'],['history','Sejarah Global'],['rules','Aturan Peminjaman'],['reservations','Reservasi (' + data.reservations.length + ')']].map(function (t) {
            return '<button type="button" class="tab-btn ' + (tab === t[0] ? 'active' : '') + '" data-cm="' + t[0] + '">' + t[1] + '</button>';
          }).join('') +
        '</div>' + content;

      renderShell(root, '/admin/sirkulasi-kelola', 'Kelola Sirkulasi', html);
      document.querySelectorAll('[data-cm]').forEach(function (b) { b.onclick = function () { tab = b.dataset.cm; paint(); }; });

      const bulkBtn = document.getElementById('btn-remind-bulk');
      if (bulkBtn) bulkBtn.onclick = async function () {
        const list = tab === 'overdue' ? overdue : dueSoon;
        const res = await window.Api.call('circulation.remind', { id_transaksi_list: list.map(function (x) { return x.id_transaksi; }) });
        UI.toast(res.message, res.success ? 'success' : 'error');
      };
      const hq = document.getElementById('hist-q');
      if (hq) hq.oninput = UI.debounce(function (e) { q = e.target.value; paint(); }, 180);
      const hCsv = document.getElementById('hist-csv');
      if (hCsv) hCsv.onclick = function () {
        UI.downloadCsv('sejarah_peminjaman.csv', ['ID Trx','ID Anggota','Nama','Eksemplar','Judul','Pinjam','Jatuh Tempo','Kembali','Status'],
          filteredHistory.map(function (l) { return [l.id_transaksi,l.id_anggota,l.nama_anggota,l.kode_eksemplar,l.judul,l.tanggal_pinjam,l.tanggal_jatuh_tempo,l.tanggal_kembali,l.status_transaksi]; }));
      };
      const hPdf = document.getElementById('hist-pdf');
      if (hPdf) hPdf.onclick = function () {
        window.PdfGen.generateReportPdf({ reportId: 'SEJARAH', title: 'Sejarah Peminjaman Seluruh Anggota', columns: ['ID Trx','Anggota','Eksemplar','Pinjam','Tempo','Status'], rows: filteredHistory.map(function (l) { return [l.id_transaksi,l.nama_anggota,l.kode_eksemplar,l.tanggal_pinjam,l.tanggal_jatuh_tempo,l.status_transaksi]; }) });
      };
      const addRule = document.getElementById('btn-add-rule');
      if (addRule) addRule.onclick = function () {
        const types = (window.AppState.admin && window.AppState.admin.memberTypes) || [];
        UI.openModal('Tambah Aturan Peminjaman', '<form id="rl-f">' +
          '<div class="grid-2"><div class="field"><label>Tipe Anggota</label><select id="rl-tp" class="select">' + types.map(function (x) { return '<option value="' + x.id_tipe_anggota + '">' + x.nama_tipe + '</option>'; }).join('') + '</select></div>' +
          '<div class="field"><label>Tipe Koleksi</label><select id="rl-col" class="select"><option>Buku Teks</option><option>Fiksi</option><option>Referensi</option><option>Jurnal</option></select></div></div>' +
          '<div class="grid-3"><div class="field"><label>Maks Pinjam</label><input id="rl-max" type="number" class="input" value="5"/></div><div class="field"><label>Periode (Hr)</label><input id="rl-per" type="number" class="input" value="7"/></div><div class="field"><label>Denda/Hr (Rp)</label><input id="rl-fin" type="number" class="input" value="1000"/></div></div>' +
          '<button type="submit" class="btn btn-primary btn-block">Simpan Aturan</button></form>');
        document.getElementById('rl-f').onsubmit = async function (e) {
          e.preventDefault();
          const res = await window.Api.call('circulation.saveRule', { id_tipe_anggota: document.getElementById('rl-tp').value, tipe_koleksi: document.getElementById('rl-col').value, jumlah_pinjaman: document.getElementById('rl-max').value, periode_peminjaman: document.getElementById('rl-per').value, denda_harian: document.getElementById('rl-fin').value, batas_perpanjangan: 2, toleransi_keterlambatan: 1 });
          UI.closeModal(); UI.toast(res.message, res.success ? 'success' : 'error'); renderCirculationManage(root);
        };
      };
    }
    paint();
  }

  async function sendSingleRemind(trxId) {
    const r = await window.Api.call('circulation.remind', { id_transaksi: trxId });
    UI.toast(r.message, r.success ? 'success' : 'error');
  }

  async function updRes(id, st) {
    const r = await window.Api.call('circulation.updRes', { id_reservasi: id, status_reservasi: st });
    UI.toast(r.message, r.success ? 'success' : 'error');
    renderCirculationManage(document.getElementById('app'));
  }

  // ==========================================================================
  // MODUL 4: KEANGGOTAAN & PERALATAN KARTU ANGGOTA (#/admin/anggota)
  // ==========================================================================
  async function renderMembers(root) {
    let tab = 'list';
    let q = '';
    const r = await window.Api.call('members.list', {});
    const data = (r && r.data) || { members: [], types: [] };
    window.AppState.membersCache = data;
    const tpMap = {};
    data.types.forEach(function (t) { tpMap[t.id_tipe_anggota] = t.nama_tipe; });

    function paint() {
      const list = data.members.filter(function (m) {
        return !q || (m.id_anggota + ' ' + m.nama_lengkap + ' ' + m.email + ' ' + m.instansi).toLowerCase().indexOf(q.toLowerCase()) > -1;
      });
      const body =
        '<div class="card-head"><div><h1 style="font-size:24px">Manajemen Keanggotaan</h1></div>' +
          '<div style="display:flex;gap:8px"><button type="button" class="btn btn-primary btn-sm" id="btn-add-mem">' + Icons.get('plus', 15) + ' Tambah Anggota</button>' +
          '<button type="button" class="btn btn-secondary btn-sm" id="btn-add-mt">' + Icons.get('plus', 15) + ' Tipe Anggota</button></div></div>' +
        '<div style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:16px">' +
          '<div class="tabs"><button type="button" class="tab-btn ' + (tab === 'list' ? 'active' : '') + '" id="mt-list">Daftar Anggota (' + data.members.length + ')</button>' +
          '<button type="button" class="tab-btn ' + (tab === 'types' ? 'active' : '') + '" id="mt-types">Tipe Keanggotaan (' + data.types.length + ')</button></div>' +
          (tab === 'list' ? '<input id="mem-q" class="input input-sm" style="width:260px" placeholder="Cari ID, nama, email, instansi..." value="' + UI.esc(q) + '"/>' : '') +
        '</div>' +
        '<div class="card card-flush"><div class="table-wrap">' +
          (tab === 'list'
            ? '<table class="table"><thead><tr><th>Anggota</th><th>ID Anggota</th><th>Tipe</th><th>WhatsApp</th><th>Berlaku s/d</th><th>Status</th><th>Aksi</th></tr></thead><tbody>' +
                list.map(function (m) {
                  return '<tr><td><strong>' + UI.esc(m.nama_lengkap) + '</strong><div style="font-size:12px;color:var(--text-secondary)">' + UI.esc(m.email) + ' • ' + UI.esc(m.instansi || '') + '</div></td>' +
                    '<td class="mono" style="font-weight:700">' + UI.esc(m.id_anggota) + '</td>' +
                    '<td><span class="badge badge-purple">' + UI.esc(tpMap[m.id_tipe_anggota] || m.id_tipe_anggota) + '</span></td>' +
                    '<td class="mono">' + UI.esc(m.no_telepon || '-') + '</td>' +
                    '<td class="tabular">' + UI.fmtDate(m.tanggal_kadaluarsa) + '</td>' +
                    '<td>' + UI.badgeStatus(m.status_akun) + '</td>' +
                    '<td style="white-space:nowrap">' +
                      '<button type="button" class="btn btn-ghost btn-xs" onclick="ViewsAdminCore.openMemModal(\'' + UI.esc(m.id_anggota) + '\')">' + Icons.get('edit', 14) + '</button>' +
                      '<button type="button" class="btn btn-ghost btn-xs" title="Cetak Kartu" onclick="UI.go(\'#/admin/anggota-tools\')">' + Icons.get('card', 14) + '</button>' +
                    '</td></tr>';
                }).join('') +
              '</tbody></table>'
            : '<table class="table"><thead><tr><th>ID Tipe</th><th>Nama Tipe</th><th>Masa Berlaku</th><th>Maks Pinjam</th><th>Periode</th><th>Denda/Hari</th></tr></thead><tbody>' +
                data.types.map(function (t) {
                  return '<tr><td class="mono">' + UI.esc(t.id_tipe_anggota) + '</td><td><strong>' + UI.esc(t.nama_tipe) + '</strong></td><td>' + t.masa_berlaku_hari + ' hari</td><td>' + t.maks_pinjaman_default + ' buku</td><td>' + t.periode_pinjam_hari + ' hari</td><td>' + UI.fmtRp(t.denda_harian) + '</td></tr>';
                }).join('') +
              '</tbody></table>') +
        '</div></div>';

      renderShell(root, '/admin/anggota', 'Keanggotaan', body);
      document.getElementById('mt-list').onclick = function () { tab = 'list'; paint(); };
      document.getElementById('mt-types').onclick = function () { tab = 'types'; paint(); };
      const mq = document.getElementById('mem-q');
      if (mq) mq.oninput = UI.debounce(function (e) { q = e.target.value; paint(); }, 180);
      document.getElementById('btn-add-mem').onclick = function () { openMemModal(null); };
      document.getElementById('btn-add-mt').onclick = function () {
        UI.openModal('Tambah Tipe Keanggotaan', '<form id="mt-f">' +
          '<div class="field"><label>Nama Tipe</label><input id="mt-nm" class="input" placeholder="Contoh: Pascasarjana" required/></div>' +
          '<div class="grid-3"><div class="field"><label>Berlaku (Hr)</label><input id="mt-dy" type="number" class="input" value="365"/></div><div class="field"><label>Maks Pinjam</label><input id="mt-mx" type="number" class="input" value="7"/></div><div class="field"><label>Denda/Hr</label><input id="mt-fn" type="number" class="input" value="1000"/></div></div>' +
          '<button type="submit" class="btn btn-primary btn-block">Simpan Tipe</button></form>');
        document.getElementById('mt-f').onsubmit = async function (e) {
          e.preventDefault();
          const res = await window.Api.call('memberTypes.save', { nama_tipe: document.getElementById('mt-nm').value.trim(), masa_berlaku_hari: document.getElementById('mt-dy').value, maks_pinjaman_default: document.getElementById('mt-mx').value, denda_harian: document.getElementById('mt-fn').value, periode_pinjam_hari: 14, maks_perpanjangan: 2 });
          UI.closeModal(); UI.toast(res.message, res.success ? 'success' : 'error'); renderMembers(root);
        };
      };
    }
    paint();
  }

  function openMemModal(idAnggota) {
    const cache = window.AppState.membersCache || { members: [], types: [] };
    const m = idAnggota ? (cache.members.find(function (x) { return x.id_anggota === idAnggota; }) || {}) : {};
    UI.openModal(idAnggota ? 'Sunting Anggota' : 'Daftar Anggota Baru', '<form id="mem-f">' +
      '<div class="grid-2"><div class="field"><label>Nama Lengkap *</label><input id="mf-nm" class="input" value="' + UI.esc(m.nama_lengkap || '') + '" required/></div>' +
      '<div class="field"><label>Tipe Keanggotaan</label><select id="mf-tp" class="select">' + cache.types.map(function (t) { return '<option value="' + t.id_tipe_anggota + '"' + (m.id_tipe_anggota === t.id_tipe_anggota ? ' selected' : '') + '>' + t.nama_tipe + '</option>'; }).join('') + '</select></div></div>' +
      '<div class="grid-2"><div class="field"><label>Email</label><input id="mf-em" type="email" class="input" value="' + UI.esc(m.email || '') + '"/></div>' +
      '<div class="field"><label>No. WhatsApp (08...)</label><input id="mf-wa" class="input" value="' + UI.esc(m.no_telepon || '') + '" placeholder="0812xxxxxxxx"/></div></div>' +
      '<div class="grid-2"><div class="field"><label>Instansi / Fakultas</label><input id="mf-in" class="input" value="' + UI.esc(m.instansi || '') + '"/></div>' +
      '<div class="field"><label>Status Akun</label><select id="mf-st" class="select"><option>Aktif</option><option>Ditangguhkan</option><option>Kadaluarsa</option></select></div></div>' +
      '<div class="field"><label>Alamat</label><input id="mf-al" class="input" value="' + UI.esc(m.alamat || '') + '"/></div>' +
      '<div class="field"><label>Kata Sandi Login OPAC (kosongkan = default/tetap)</label><input id="mf-pw" type="password" class="input" placeholder="Opsional"/></div>' +
      '<button type="submit" class="btn btn-primary btn-block">Simpan Data Anggota</button></form>');
    if (m.status_akun) document.getElementById('mf-st').value = m.status_akun;
    document.getElementById('mem-f').onsubmit = async function (e) {
      e.preventDefault();
      const res = await window.Api.call('members.save', {
        id_anggota: idAnggota || '',
        nama_lengkap: document.getElementById('mf-nm').value.trim(),
        id_tipe_anggota: document.getElementById('mf-tp').value,
        email: document.getElementById('mf-em').value.trim(),
        no_telepon: document.getElementById('mf-wa').value.trim(),
        instansi: document.getElementById('mf-in').value.trim(),
        status_akun: document.getElementById('mf-st').value,
        alamat: document.getElementById('mf-al').value.trim(),
        password: document.getElementById('mf-pw').value
      });
      if (res.success) { UI.closeModal(); UI.toast(res.message, 'success'); renderMembers(document.getElementById('app')); }
      else UI.toast(res.message, 'error');
    };
  }

  async function renderMemberTools(root) {
    const r = await window.Api.call('members.list', {});
    const data = (r && r.data) || { members: [], types: [] };
    let selectedId = data.members[0] ? data.members[0].id_anggota : '';

    function paint() {
      const m = data.members.find(function (x) { return x.id_anggota === selectedId; }) || data.members[0] || {};
      const body = '<div class="card-head"><div><h1 style="font-size:24px">Peralatan Keanggotaan</h1><p class="card-sub">Pencetakan kartu anggota ber-barcode dan ekspor/impor data anggota CSV.</p></div></div>' +
        '<div class="grid-split">' +
          '<div class="card">' +
            '<h3 style="margin-bottom:12px">Pilih Anggota untuk Cetak Kartu</h3>' +
            '<select id="mt-sel-m" class="select" style="margin-bottom:16px">' +
              data.members.map(function (x) { return '<option value="' + x.id_anggota + '"' + (x.id_anggota === selectedId ? ' selected' : '') + '>' + x.id_anggota + ' — ' + UI.esc(x.nama_lengkap) + '</option>'; }).join('') +
            '</select>' +
            '<div style="display:flex;gap:10px;margin-bottom:24px">' +
              '<button type="button" class="btn btn-primary btn-sm" id="btn-print-card">' + Icons.get('printer', 15) + ' Cetak Kartu Bolak-Balik</button>' +
              '<button type="button" class="btn btn-success btn-sm" id="btn-exp-mem">' + Icons.get('download', 15) + ' Ekspor Anggota CSV</button>' +
            '</div>' +
            '<h4 style="margin-bottom:8px">Impor Massal Anggota (CSV)</h4>' +
            '<input type="file" id="imp-mem-f" accept=".csv" class="input" style="padding:7px;margin-bottom:10px"/>' +
            '<button type="button" class="btn btn-secondary btn-sm" id="btn-imp-mem">' + Icons.get('upload', 15) + ' Unggah & Impor CSV</button>' +
          '</div>' +
          '<div class="card" style="display:flex;flex-direction:column;align-items:center;gap:16px" id="card-print-area">' +
            '<div class="id-card-preview">' +
              '<div class="id-card-head"><strong>SIMPerpus Nusantara</strong><span style="font-size:10px">DEPAN</span></div>' +
              '<div class="id-card-body">' +
                '<div class="id-card-photo" style="display:grid;place-items:center;font-size:24px;font-weight:800;color:#635BFF">' + UI.esc((m.nama_lengkap || 'A').charAt(0)) + '</div>' +
                '<div><div style="font-weight:800;font-size:15px">' + UI.esc(m.nama_lengkap || '-') + '</div>' +
                '<div class="mono" style="color:#635BFF;font-weight:700">' + UI.esc(m.id_anggota || '-') + '</div>' +
                '<div style="font-size:12px;color:#64748B;margin-top:4px">' + UI.esc(m.instansi || '') + '<br/>Berlaku s/d: ' + UI.fmtDate(m.tanggal_kadaluarsa) + '</div></div>' +
              '</div>' +
              '<div style="padding:8px 16px 12px;text-align:center;border-top:1px dashed #CBD5E1"><svg id="adm-card-bc" style="max-width:100%;height:38px"></svg></div>' +
            '</div>' +
            '<div class="id-card-preview">' +
              '<div class="id-card-head" style="background:#1E1B4B"><strong>TATA TERTIB ANGGOTA</strong><span style="font-size:10px">BELAKANG</span></div>' +
              '<div style="padding:14px 16px;font-size:11.5px;color:#475569;line-height:1.55">' +
                '1. Kartu ini wajib dibawa setiap meminjam koleksi.<br/>2. Kartu tidak dapat dipindahtangankan.<br/>3. Keterlambatan dikenakan denda sesuai aturan aktif.<br/>4. Apabila menemukan kartu ini mohon kembalikan ke SIMPerpus.' +
              '</div>' +
            '</div>' +
          '</div>' +
        '</div>';

      renderShell(root, '/admin/anggota-tools', 'Peralatan Keanggotaan', body);
      if (typeof window.JsBarcode === 'function' && m.id_anggota) {
        try { window.JsBarcode('#adm-card-bc', m.id_anggota, { format: 'CODE128', height: 32, width: 1.4, fontSize: 10, margin: 2 }); } catch (e) {}
      }
      document.getElementById('mt-sel-m').onchange = function (e) { selectedId = e.target.value; paint(); };
      document.getElementById('btn-print-card').onclick = function () { document.getElementById('print-stage').innerHTML = document.getElementById('card-print-area').innerHTML; window.print(); };
      document.getElementById('btn-exp-mem').onclick = function () {
        UI.downloadCsv('simperpus_anggota.csv', ['id_anggota','nama_lengkap','id_tipe_anggota','email','no_telepon','instansi','tanggal_kadaluarsa','status_akun'],
          data.members.map(function (x) { return [x.id_anggota,x.nama_lengkap,x.id_tipe_anggota,x.email,x.no_telepon,x.instansi,x.tanggal_kadaluarsa,x.status_akun]; }));
      };
      document.getElementById('btn-imp-mem').onclick = async function () {
        const f = document.getElementById('imp-mem-f').files[0];
        if (!f) { UI.toast('Pilih file CSV anggota.', 'warning'); return; }
        const rows = UI.parseCsv(await f.text());
        const res = await window.Api.call('data.importChunk', { target: 'Anggota', rows: rows });
        UI.toast(res.success ? ('Impor ' + rows.length + ' anggota berhasil!') : res.message, res.success ? 'success' : 'error');
        renderMemberTools(root);
      };
    }
    paint();
  }

  return {
    renderShell: renderShell, quickBackup: quickBackup,
    renderDashboard: renderDashboard, renderBiblio: renderBiblio, renderBiblioTools: renderBiblioTools,
    openBibModal: openBibModal, deleteBib: deleteBib, deleteItem: deleteItem,
    renderCirculationCounter: renderCirculationCounter, renderCirculationManage: renderCirculationManage,
    sendSingleRemind: sendSingleRemind, updRes: updRes,
    renderMembers: renderMembers, openMemModal: openMemModal, renderMemberTools: renderMemberTools
  };
})();
