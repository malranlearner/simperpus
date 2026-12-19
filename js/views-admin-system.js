/**
 * ============================================================================
 * SIMPerpus — Modul 6: Pengaturan Sistem (A–M), Rahasia Script Properties,
 *             RBAC Matrix, Hari Libur, Log, Backup, & Wizard Migrasi Database
 * File: js/views-admin-system.js
 * Skills: /gas-rahasia-script-properties + /gas-migrasi-database
 * ============================================================================
 */
window.ViewsAdminSystem = (function () {
  const UI = window.UI;
  const Icons = window.Icons;

  // ==========================================================================
  // 1. PENGATURAN SISTEM (A–H) + RAHASIA SCRIPT PROPERTIES (#/admin/sistem)
  // ==========================================================================
  async function renderSettings(root) {
    let section = 'general';
    const settings = (window.AppState.admin && window.AppState.admin.settings) || {};
    const secRes = UI.canAccess('sistem') && window.AppState.user && window.AppState.user.role === 'SUPER_ADMIN'
      ? await window.Api.call('system.secretsStatus', {}) : { data: [] };
    const secrets = (secRes && secRes.data) || [];

    const menu = [
      ['general', 'A. Umum & Identitas'],
      ['theme',   'B. Tema & Warna'],
      ['plugins', 'C. Manajemen Plugin'],
      ['ucs',     'D. Pengaturan UCS'],
      ['currency','E. Mata Uang & Denda'],
      ['email',   'F. Surat Elektronik'],
      ['captcha', 'G. Captcha & Keamanan'],
      ['opac',    'H. Konten Beranda OPAC'],
      ['secrets', '🔒 Rahasia Script Properties']
    ];

    function paint() {
      let formHtml = '';
      if (section === 'general') {
        formHtml = '<h3 style="margin-bottom:14px">A. Pengaturan Umum Sistem <span class="badge badge-purple" style="margin-left:8px">SIMPerpus v2.5</span></h3>' +
          '<div class="grid-2">' +
            '<div class="field"><label>Nama Perpustakaan</label><input class="input st-in" data-k="NAMA_PERPUSTAKAAN" value="' + UI.esc(settings.NAMA_PERPUSTAKAAN || '') + '"/></div>' +
            '<div class="field"><label>Nama Tambahan / Sub-judul</label><input class="input st-in" data-k="SUBJUDUL_PERPUSTAKAAN" value="' + UI.esc(settings.SUBJUDUL_PERPUSTAKAAN || '') + '"/></div>' +
          '</div>' +
          '<div class="grid-2">' +
            '<div class="field"><label>Alamat Lengkap</label><input class="input st-in" data-k="ALAMAT_PERPUSTAKAAN" value="' + UI.esc(settings.ALAMAT_PERPUSTAKAAN || '') + '"/></div>' +
            '<div class="field"><label>Telepon / WA Layanan</label><input class="input st-in" data-k="TELEPON_PERPUSTAKAAN" value="' + UI.esc(settings.TELEPON_PERPUSTAKAAN || '') + '"/></div>' +
          '</div>' +
          '<div class="grid-3">' +
            '<div class="field"><label>Bahasa</label><select class="select st-in" data-k="BAHASA"><option value="id">Indonesia</option><option value="en"' + (settings.BAHASA === 'en' ? ' selected' : '') + '>English</option></select></div>' +
            '<div class="field"><label>Zona Waktu</label><select class="select st-in" data-k="ZONA_WAKTU"><option>Asia/Jakarta</option><option>Asia/Makassar</option><option>Asia/Jayapura</option></select></div>' +
            '<div class="field"><label>Koleksi / Halaman OPAC</label><input type="number" class="input st-in" data-k="ITEM_PER_HALAMAN" value="' + UI.esc(settings.ITEM_PER_HALAMAN || '12') + '"/></div>' +
          '</div>' +
          '<div class="field"><label>URL Frontend GitHub Pages (untuk tautan QR Verifikasi)</label><input class="input st-in" data-k="APP_URL" value="' + UI.esc(settings.APP_URL || location.origin + location.pathname) + '"/></div>';
      } else if (section === 'theme') {
        const swatches = ['#635BFF', '#0EA5E9', '#10B981', '#F59E0B', '#EC4899'];
        formHtml = '<h3 style="margin-bottom:14px">B. Pengaturan Tema & Warna</h3>' +
          '<div class="field"><label>Palet Warna Aksen Backoffice</label><div style="display:flex;gap:10px;margin-top:6px">' +
            swatches.map(function (c) {
              return '<button type="button" style="width:36px;height:36px;border-radius:10px;border:2px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,0.2);background:' + c + ';cursor:pointer" onclick="document.documentElement.style.setProperty(\'--indigo-primary\',\'' + c + '\');document.getElementById(\'st-warna\').value=\'' + c + '\'"></button>';
            }).join('') +
          '</div><input id="st-warna" class="input st-in" data-k="TEMA_WARNA" value="' + UI.esc(settings.TEMA_WARNA || '#635BFF') + '" style="margin-top:10px;max-width:180px"/></div>' +
          '<button type="button" class="btn btn-secondary btn-sm" onclick="UI.toggleTheme();App.renderRoute()">Pratinjau Mode Gelap / Terang</button>';
      } else if (section === 'plugins') {
        formHtml = '<h3 style="margin-bottom:14px">C. Manajemen Plugin & Ekstensi</h3>' +
          '<div style="display:flex;flex-direction:column;gap:12px">' +
            '<label class="switch"><input type="checkbox" checked/><span class="switch-track"></span><span><strong>Doc Engine</strong> — Pemindai Template Surat Ber-QR</span></label>' +
            '<label class="switch"><input type="checkbox" checked/><span class="switch-track"></span><span><strong>Notifikasi WA Fonnte & CRM</strong> — Pengingat Jatuh Tempo & Blast</span></label>' +
            '<label class="switch"><input type="checkbox" checked/><span class="switch-track"></span><span><strong>Printer Thermal ESC/POS</strong> — Resi Peminjaman & Pengembalian 58/80mm</span></label>' +
            '<label class="switch"><input type="checkbox" checked/><span class="switch-track"></span><span><strong>Tagihan & Kwitansi Denda</strong> — GrupBayar & PDF QR HMAC</span></label>' +
          '</div>';
      } else if (section === 'ucs') {
        formHtml = '<h3 style="margin-bottom:14px">D. Pengaturan UCS (Union Catalog System)</h3>' +
          '<div class="field"><label>Endpoint URL Server Katalog Induk (UCS)</label><input class="input st-in" data-k="UCS_ENDPOINT" value="' + UI.esc(settings.UCS_ENDPOINT || '') + '" placeholder="https://ucs.perpustakaan.go.id/api/sync"/></div>' +
          '<p class="field-hint">Kunci API UCS (<code>UCS_API_KEY</code>) dikelola secara aman pada tab <strong>🔒 Rahasia Script Properties</strong> (tidak disimpan di Google Sheets).</p>';
      } else if (section === 'currency') {
        formHtml = '<h3 style="margin-bottom:14px">E. Pengaturan Mata Uang Denda</h3>' +
          '<div class="grid-2"><div class="field"><label>Simbol Mata Uang</label><input class="input st-in" data-k="MATA_UANG_SIMBOL" value="' + UI.esc(settings.MATA_UANG_SIMBOL || 'Rp') + '"/></div>' +
          '<div class="field"><label>Kode Mata Uang (ISO)</label><input class="input st-in" data-k="MATA_UANG_KODE" value="' + UI.esc(settings.MATA_UANG_KODE || 'IDR') + '"/></div></div>';
      } else if (section === 'email') {
        formHtml = '<h3 style="margin-bottom:14px">F. Pengaturan Surat Elektronik (GmailApp)</h3>' +
          '<div class="grid-2"><div class="field"><label>Nama Pengirim</label><input class="input st-in" data-k="EMAIL_PENGIRIM" value="' + UI.esc(settings.EMAIL_PENGIRIM || 'SIMPerpus Layanan Otomatis') + '"/></div>' +
          '<div class="field"><label>Email Kontak Perpustakaan</label><input class="input st-in" data-k="EMAIL_PERPUSTAKAAN" value="' + UI.esc(settings.EMAIL_PERPUSTAKAAN || '') + '"/></div></div>';
      } else if (section === 'captcha') {
        formHtml = '<h3 style="margin-bottom:14px">G. Pengaturan Captcha & Proteksi Formulir</h3>' +
          '<div class="field"><label>Aktifkan Verifikasi Captcha di Login & Buku Tamu</label><select class="select st-in" data-k="CAPTCHA_AKTIF"><option value="true">Aktif (Disarankan)</option><option value="false"' + (settings.CAPTCHA_AKTIF === 'false' ? ' selected' : '') + '>Nonaktif</option></select></div>';
      } else if (section === 'opac') {
        formHtml = '<h3 style="margin-bottom:14px">H. Manajemen Konten Halaman Depan OPAC</h3>' +
          '<div class="field"><label>Judul Hero Banner</label><input class="input st-in" data-k="OPAC_HERO_JUDUL" value="' + UI.esc(settings.OPAC_HERO_JUDUL || '') + '"/></div>' +
          '<div class="field"><label>Sub-judul Hero</label><textarea class="textarea st-in" data-k="OPAC_HERO_SUBJUDUL">' + UI.esc(settings.OPAC_HERO_SUBJUDUL || '') + '</textarea></div>' +
          '<div class="field"><label>Judul Pengumuman Utama</label><input class="input st-in" data-k="OPAC_PENGUMUMAN_JUDUL" value="' + UI.esc(settings.OPAC_PENGUMUMAN_JUDUL || '') + '"/></div>' +
          '<div class="field"><label>Isi Pengumuman</label><textarea class="textarea st-in" data-k="OPAC_PENGUMUMAN_ISI">' + UI.esc(settings.OPAC_PENGUMUMAN_ISI || '') + '</textarea></div>' +
          '<div class="grid-3">' +
            '<div class="field"><label>Jam Senin–Jumat</label><input class="input st-in" data-k="OPAC_JAM_SENIN_JUMAT" value="' + UI.esc(settings.OPAC_JAM_SENIN_JUMAT || '') + '"/></div>' +
            '<div class="field"><label>Jam Sabtu</label><input class="input st-in" data-k="OPAC_JAM_SABTU" value="' + UI.esc(settings.OPAC_JAM_SABTU || '') + '"/></div>' +
            '<div class="field"><label>Jam Minggu/Libur</label><input class="input st-in" data-k="OPAC_JAM_MINGGU" value="' + UI.esc(settings.OPAC_JAM_MINGGU || '') + '"/></div>' +
          '</div>';
      } else {
        // Tab Rahasia Script Properties (Aturan R1, R5, R6)
        formHtml = '<h3 style="margin-bottom:6px">🔒 Brankas Rahasia Script Properties (Aturan R1–R13)</h3>' +
          '<p class="card-sub" style="margin-bottom:16px">Rahasia Kelas A (Token Fonnte, OAuth Client ID, UCS Key, dll.) <strong>HANYA</strong> disimpan di Script Properties GAS, tidak pernah masuk ke Google Sheets/Git/Log, dan hanya tampil tersamar di sini. Kosongkan input jika tidak ingin mengubah; ketik <code>__HAPUS__</code> untuk menghapus.</p>' +
          '<form id="secrets-form">' +
            secrets.map(function (sc) {
              return '<div class="field"><label style="display:flex;justify-content:space-between"><span>' + UI.esc(sc.key) + '</span>' +
                (sc.ada ? '<span class="badge badge-green mono">Tersimpan: ' + UI.esc(sc.masked) + '</span>' : '<span class="badge badge-gray">Belum Diatur</span>') +
              '</label><input type="password" autocomplete="new-password" class="input sec-in" data-k="' + UI.esc(sc.key) + '" placeholder="Masukkan nilai baru (biarkan kosong agar tetap)..."/></div>';
            }).join('') +
            '<button type="submit" class="btn btn-primary">Simpan ke Script Properties</button>' +
          '</form>';
      }

      const body = '<div class="card-head"><div><h1 style="font-size:24px">Pengaturan Sistem (Modul 6A–H & Rahasia)</h1></div></div>' +
        '<div class="grid-reports">' +
          '<aside class="card card-compact">' +
            menu.map(function (m) {
              return '<button type="button" class="sidebar-item ' + (section === m[0] ? 'active' : '') + '" data-ss="' + m[0] + '">' + m[1] + '</button>';
            }).join('') +
          '</aside>' +
          '<div class="card">' + formHtml +
            (section !== 'secrets' ? '<div style="margin-top:16px;padding-top:14px;border-top:1px solid var(--border-color)"><button type="button" class="btn btn-primary" id="btn-save-st">Simpan Pengaturan</button></div>' : '') +
          '</div>' +
        '</div>';

      window.ViewsAdminCore.renderShell(root, '/admin/sistem', 'Pengaturan Sistem', body);
      document.querySelectorAll('[data-ss]').forEach(function (b) { b.onclick = function () { section = b.dataset.ss; paint(); }; });

      const saveSt = document.getElementById('btn-save-st');
      if (saveSt) saveSt.onclick = async function () {
        const patch = {};
        document.querySelectorAll('.st-in').forEach(function (el) { patch[el.dataset.k] = el.value; });
        const r = await window.Api.call('system.saveSettings', { settings: patch });
        UI.toast(r.message, r.success ? 'success' : 'error');
        if (r.success) { Object.assign(settings, patch); await App.refreshOpac(); }
      };

      const secF = document.getElementById('secrets-form');
      if (secF) secF.onsubmit = async function (e) {
        e.preventDefault();
        const payload = {};
        document.querySelectorAll('.sec-in').forEach(function (el) {
          if (el.value.trim()) payload[el.dataset.k] = el.value.trim();
        });
        const r = await window.Api.call('system.saveSecrets', payload);
        UI.toast(r.message, r.success ? 'success' : 'error');
        if (r.success) renderSettings(root);
      };
    }
    paint();
  }

  // ==========================================================================
  // 2. ADMINISTRASI SISTEM (I–M): RBAC, LIBUR, LOG, BACKUP & MIGRASI (#/admin/rbac)
  // ==========================================================================
  async function renderAdminGovernance(root) {
    let tab = 'rbac';
    let migReport = null;
    window.ViewsAdminCore.renderShell(root, '/admin/rbac', 'Tata Kelola & Migrasi', '<div class="skeleton" style="height:360px"></div>');
    const r = await window.Api.call('system.adminData', {});
    const data = (r && r.data) || { staff: [], holidays: [], weeklyOff: [0], logs: [], lastBackup: '' };

    const ALL_MODS = [
      ['dashboard','Dash'], ['biblio','Biblio'], ['sirkulasi','Sirk'], ['anggota','Angg'],
      ['laporan','Lap'], ['surat','Surat'], ['notifikasi','WA'], ['tagihan','Denda'], ['struk','Struk'], ['sistem','Sistem']
    ];

    function paint() {
      let content = '';
      if (tab === 'rbac') {
        content = '<div class="card card-flush">' +
          '<div style="padding:16px 20px;border-bottom:1px solid var(--border-color);display:flex;justify-content:space-between;align-items:center">' +
            '<div><strong>Pengguna Backoffice & Matriks Hak Akses RBAC</strong><div class="card-sub">Atur izin per modul untuk setiap pustakawan secara instan.</div></div>' +
            '<button type="button" class="btn btn-primary btn-sm" id="btn-add-staff">+ Tambah Staf Backoffice</button></div>' +
          '<div class="table-wrap"><table class="table"><thead><tr><th>Staf</th><th>Peran</th>' +
            ALL_MODS.map(function (m) { return '<th style="text-align:center">' + m[1] + '</th>'; }).join('') +
            '<th>Status</th></tr></thead><tbody>' +
            data.staff.map(function (s, idx) {
              const isSA = s.peran === 'SUPER_ADMIN';
              return '<tr><td><strong>' + UI.esc(s.nama_staf) + '</strong><div style="font-size:11.5px;color:var(--text-secondary)">' + UI.esc(s.username) + ' • ' + UI.esc(s.email) + '</div></td>' +
                '<td><span class="badge ' + (isSA ? 'badge-purple' : 'badge-cyan') + '">' + UI.esc(s.peran) + '</span></td>' +
                ALL_MODS.map(function (m) {
                  const checked = isSA || (s.izin_modul || []).indexOf(m[0]) > -1;
                  return '<td style="text-align:center"><input type="checkbox" ' + (checked ? 'checked' : '') + (isSA ? ' disabled' : '') + ' onchange="ViewsAdminSystem.toggleMod(' + idx + ', \'' + m[0] + '\', this.checked)"/></td>';
                }).join('') +
                '<td>' + UI.badgeStatus(s.status_aktif) + '</td></tr>';
            }).join('') +
          '</tbody></table></div></div>';
      } else if (tab === 'holidays') {
        const days = ['Min','Sen','Sel','Rab','Kam','Jum','Sab'];
        content = '<div class="grid-split">' +
          '<div class="card"><h3 style="margin-bottom:10px">Hari Libur Rutin Mingguan</h3><p class="card-sub" style="margin-bottom:14px">Sirkulasi otomatis melompati hari terpilih saat menghitung jatuh tempo & denda.</p>' +
            '<div style="display:flex;gap:8px;flex-wrap:wrap;margin-bottom:20px">' +
              days.map(function (d, i) {
                const on = (data.weeklyOff || []).indexOf(i) > -1;
                return '<button type="button" class="btn btn-sm btn-pill ' + (on ? 'btn-primary' : 'btn-secondary') + '" onclick="ViewsAdminSystem.toggleWeekly(' + i + ')">' + d + '</button>';
              }).join('') +
            '</div>' +
            '<h4 style="margin-bottom:10px">Tambah Tanggal Merah Khusus</h4>' +
            '<form id="hol-f"><div class="grid-2"><div class="field"><label>Tanggal</label><input id="hf-dt" type="date" class="input" required/></div><div class="field"><label>Tipe</label><select id="hf-tp" class="select"><option>Libur Nasional</option><option>Cuti Bersama</option></select></div></div>' +
            '<div class="field"><label>Keterangan</label><input id="hf-kt" class="input" placeholder="Hari Raya / Stock Opname" required/></div>' +
            '<button type="submit" class="btn btn-primary btn-sm">Tambah Hari Libur</button></form></div>' +
          '<div class="card"><h3 style="margin-bottom:12px">Daftar Hari Libur Terdaftar (' + data.holidays.length + ')</h3>' +
            data.holidays.map(function (h) {
              return '<div style="display:flex;justify-content:space-between;align-items:center;padding:10px 12px;background:var(--bg-subtle);border-radius:10px;margin-bottom:8px">' +
                '<div><strong>' + UI.esc(h.keterangan) + '</strong><div style="font-size:12px;color:var(--text-secondary)">' + UI.fmtDate(h.tanggal_libur) + ' • ' + UI.esc(h.tipe_libur) + '</div></div>' +
                '<button class="btn btn-ghost btn-xs" style="color:var(--red-dark)" onclick="ViewsAdminSystem.delHoliday(\'' + UI.esc(h.id_libur) + '\')">' + Icons.get('trash', 14) + '</button></div>';
            }).join('') +
          '</div></div>';
      } else if (tab === 'logs') {
        content = '<div class="card card-flush"><div style="padding:16px 20px;border-bottom:1px solid var(--border-color)"><strong>Log Sistem & Audit Trail (Redaksi Otomatis Rahasia Aktif)</strong></div>' +
          '<div class="table-wrap"><table class="table"><thead><tr><th>Waktu</th><th>Aktor</th><th>Modul</th><th>Aksi</th><th>Detail Aktivitas</th></tr></thead><tbody>' +
            data.logs.map(function (l) {
              return '<tr><td class="mono" style="font-size:11.5px">' + UI.esc(String(l.timestamp).slice(0, 19).replace('T', ' ')) + '</td><td><strong>' + UI.esc(l.aktor_id) + '</strong></td><td><span class="badge badge-purple">' + UI.esc(l.modul) + '</span></td><td>' + UI.badgeStatus(l.aksi) + '</td><td style="font-size:12.5px">' + UI.esc(l.detail_aktivitas) + '</td></tr>';
            }).join('') +
          '</tbody></table></div></div>';
      } else if (tab === 'backup') {
        content = '<div class="card" style="max-width:600px">' +
          '<div style="display:flex;align-items:center;gap:12px;margin-bottom:14px"><div class="kpi-icon" style="background:var(--green-bg);color:var(--green-text)">' + Icons.get('database', 22) + '</div>' +
          '<div><h3>Salinan Database Google Sheets (Backup Drive)</h3><div class="card-sub">Salinan penuh dengan stempel waktu ke folder Database_Backups di Google Drive.</div></div></div>' +
          '<div style="background:var(--bg-subtle);padding:14px;border-radius:12px;margin-bottom:16px;font-size:13.5px">' +
            'Backup Terakhir: <strong>' + (data.lastBackup ? new Date(data.lastBackup).toLocaleString('id-ID') : 'Belum pernah') + '</strong><br/>' +
            'Tujuan: <code>Google Drive / SIMPerpus_Storage / Database_Backups</code>' +
          '</div>' +
          '<button type="button" class="btn btn-primary" onclick="ViewsAdminCore.quickBackup()">' + Icons.get('cloud', 16) + ' Buat Salinan Database Sekarang</button>' +
        '</div>';
      } else {
        // Wizard Migrasi Database Aman (/gas-migrasi-database)
        const sheetsList = ['Tipe_Anggota', 'Biblio', 'Eksemplar', 'Anggota', 'Sirkulasi', 'Pengunjung', 'Log_Sistem'];
        content = '<div class="card">' +
          '<span class="badge badge-purple" style="margin-bottom:6px">GAS MIGRASI DATABASE • 8 PRINSIP WAJIB</span>' +
          '<h3 style="margin-bottom:6px">Migrasi & Delta-Sync Antar-Spreadsheet Tanpa Menyentuh App Lama</h3>' +
          '<p class="card-sub" style="margin-bottom:16px">Spreadsheet lama hanya dibaca (read-only), dicocokkan berdasarkan nama header, upsert idempoten anti-duplikat, dan mendukung Dry-Run (Pindai) sebelum eksekusi nyata.</p>' +
          '<div class="field"><label>ID atau URL Spreadsheet Sumber (Versi Lama)</label><input id="mig-src" class="input" placeholder="https://docs.google.com/spreadsheets/d/1ABC... atau ID Spreadsheet lama"/></div>' +
          '<div class="field"><label>Pilih Sheet yang Akan Disinkronkan</label><div style="display:flex;gap:10px;flex-wrap:wrap;margin-top:4px">' +
            sheetsList.map(function (s) { return '<label style="display:inline-flex;align-items:center;gap:5px;padding:6px 10px;background:var(--bg-subtle);border-radius:8px;font-size:13px"><input type="checkbox" class="mig-sh" value="' + s + '" checked/> ' + s + '</label>'; }).join('') +
          '</div></div>' +
          '<div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:18px">' +
            '<button type="button" class="btn btn-secondary" id="btn-mig-dry">' + Icons.get('search', 15) + ' 1. Pindai (Dry-Run — Tanpa Menulis)</button>' +
            '<button type="button" class="btn btn-primary" id="btn-mig-run">' + Icons.get('database', 15) + ' 2. Eksekusi Migrasi / Delta-Sync</button>' +
          '</div>' +
          (migReport ? '<div style="border-top:1px solid var(--border-color);padding-top:16px">' +
            '<h4 style="margin-bottom:10px">Hasil ' + (migReport.dryRun ? 'Pemindaian Dry-Run' : 'Eksekusi Delta-Sync') + ' — Sumber: ' + UI.esc(migReport.sourceName) + '</h4>' +
            '<div class="table-wrap"><table class="table"><thead><tr><th>Sheet Target</th><th>Baris Sumber</th><th>Ditambah (Insert)</th><th>Diperbarui (Update)</th><th>Dilewati (Skip)</th></tr></thead><tbody>' +
              migReport.summary.map(function (s) {
                return '<tr><td><strong>' + UI.esc(s.sheet) + '</strong></td><td class="tabular">' + s.sourceCount + '</td><td><span class="badge badge-green">+' + s.inserted + '</span></td><td><span class="badge badge-blue">~' + s.updated + '</span></td><td><span class="badge badge-gray">' + s.skipped + '</span></td></tr>';
              }).join('') +
            '</tbody></table></div></div>' : '') +
        '</div>';
      }

      const html = '<div class="card-head"><div><h1 style="font-size:24px">Administrasi Sistem, RBAC, Backup & Migrasi</h1></div></div>' +
        '<div class="tabs" style="margin-bottom:18px">' +
          [['rbac','Staf & Matriks RBAC'],['holidays','Hari Libur'],['logs','Log Sistem'],['backup','Backup Drive'],['migration','Migrasi Database']].map(function (t) {
            return '<button type="button" class="tab-btn ' + (tab === t[0] ? 'active' : '') + '" data-gv="' + t[0] + '">' + t[1] + '</button>';
          }).join('') +
        '</div>' + content;

      window.ViewsAdminCore.renderShell(root, '/admin/rbac', 'Tata Kelola & Migrasi', html);
      window._govData = data;
      document.querySelectorAll('[data-gv]').forEach(function (b) { b.onclick = function () { tab = b.dataset.gv; paint(); }; });

      const addStf = document.getElementById('btn-add-staff');
      if (addStf) addStf.onclick = function () {
        UI.openModal('Tambah Pengguna Backoffice', '<form id="stf-f">' +
          '<div class="grid-2"><div class="field"><label>Username</label><input id="sf-u" class="input" required/></div><div class="field"><label>Nama Lengkap</label><input id="sf-n" class="input" required/></div></div>' +
          '<div class="grid-2"><div class="field"><label>Email</label><input id="sf-e" type="email" class="input" required/></div><div class="field"><label>Peran</label><select id="sf-r" class="select"><option value="PUSTAKAWAN">Pustakawan (Admin Biasa)</option><option value="SUPER_ADMIN">Super Admin</option></select></div></div>' +
          '<div class="field"><label>Kata Sandi Awal</label><input id="sf-p" type="password" class="input" required/></div>' +
          '<button type="submit" class="btn btn-primary btn-block">Simpan Staf</button></form>');
        document.getElementById('stf-f').onsubmit = async function (e) {
          e.preventDefault();
          const res = await window.Api.call('system.saveStaff', { username: document.getElementById('sf-u').value, nama_staf: document.getElementById('sf-n').value, email: document.getElementById('sf-e').value, peran: document.getElementById('sf-r').value, password: document.getElementById('sf-p').value, izin_modul: ['dashboard','biblio','sirkulasi','anggota','laporan'] });
          UI.closeModal(); UI.toast(res.message, res.success ? 'success' : 'error'); renderAdminGovernance(root);
        };
      };

      const holF = document.getElementById('hol-f');
      if (holF) holF.onsubmit = async function (e) {
        e.preventDefault();
        const res = await window.Api.call('system.saveHoliday', { tanggal_libur: document.getElementById('hf-dt').value, tipe_libur: document.getElementById('hf-tp').value, keterangan: document.getElementById('hf-kt').value });
        UI.toast(res.message, res.success ? 'success' : 'error'); renderAdminGovernance(root);
      };

      async function runMig(dryRun) {
        const src = document.getElementById('mig-src').value.trim();
        const sheets = Array.from(document.querySelectorAll('.mig-sh:checked')).map(function (c) { return c.value; });
        const res = await window.Api.call('system.migrationRun', { sourceSpreadsheetId: src || 'DEMO_OLD_SPREADSHEET', sheets: sheets, dryRun: dryRun });
        if (res.success) { migReport = res.data; UI.toast(res.message, 'success'); paint(); }
        else UI.toast(res.message, 'error');
      }
      const bDry = document.getElementById('btn-mig-dry');
      const bRun = document.getElementById('btn-mig-run');
      if (bDry) bDry.onclick = function () { runMig(true); };
      if (bRun) bRun.onclick = function () { if (confirm('Jalankan Delta-Sync migrasi ke database baru? Spreadsheet lama tetap aman tidak diubah.')) runMig(false); };
    }
    paint();
  }

  async function toggleMod(staffIdx, mod, checked) {
    const s = window._govData && window._govData.staff[staffIdx];
    if (!s) return;
    const mods = new Set(s.izin_modul || []);
    if (checked) mods.add(mod); else mods.delete(mod);
    s.izin_modul = Array.from(mods);
    const r = await window.Api.call('system.saveStaff', s);
    UI.toast(r.success ? ('Izin modul ' + mod + ' untuk ' + s.nama_staf + ' diperbarui.') : r.message, r.success ? 'success' : 'error');
  }

  async function toggleWeekly(dayIdx) {
    const cur = new Set((window._govData && window._govData.weeklyOff) || [0]);
    if (cur.has(dayIdx)) cur.delete(dayIdx); else cur.add(dayIdx);
    const arr = Array.from(cur);
    const r = await window.Api.call('system.saveHoliday', { weeklyOff: arr });
    UI.toast(r.message, r.success ? 'success' : 'error');
    renderAdminGovernance(document.getElementById('app'));
  }

  async function delHoliday(id) {
    const r = await window.Api.call('system.saveHoliday', { deleteId: id });
    UI.toast(r.message, r.success ? 'success' : 'error');
    renderAdminGovernance(document.getElementById('app'));
  }

  return { renderSettings: renderSettings, renderAdminGovernance: renderAdminGovernance, toggleMod: toggleMod, toggleWeekly: toggleWeekly, delHoliday: delHoliday };
})();
