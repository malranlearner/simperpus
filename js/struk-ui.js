/**
 * ============================================================================
 * SIMPerpus — Jendela Pratinjau & Cetak Struk / Resi Perpustakaan
 * File: js/struk-ui.js
 * Skill: /gas-struk-resi-printer
 * ============================================================================
 */
window.StrukUI = (function () {
  function getPerpusInfo() {
    const s = (window.AppState.admin && window.AppState.admin.settings) ||
              (window.AppState.opac && window.AppState.opac.settings) || {};
    return {
      PERPUS_NAMA: s.NAMA_PERPUSTAKAAN || 'SIMPerpus Nusantara',
      PERPUS_ALAMAT: s.ALAMAT_PERPUSTAKAAN || 'Jl. Merdeka Pendidikan No. 45',
      PERPUS_WA: s.TELEPON_PERPUSTAKAAN || '021-5550192'
    };
  }

  /**
   * Pemetaan Kamus Data: Resi Bukti Peminjaman Buku
   */
  function dataResiPinjam(trx) {
    const base = getPerpusInfo();
    const now = new Date();
    const appBase = location.origin + location.pathname;
    const items = Array.isArray(trx.items) ? trx.items : [{
      JUDUL: trx.judul || trx.kode_eksemplar,
      KODE: trx.kode_eksemplar,
      JATUH_TEMPO: trx.tanggal_jatuh_tempo
    }];
    return Object.assign({}, base, {
      NOTA: trx.id_transaksi,
      TANGGAL: trx.tanggal_pinjam || now.toISOString().slice(0, 10),
      JAM: now.toTimeString().slice(0, 5),
      PETUGAS: trx.petugas_nama || (window.AppState.user && window.AppState.user.nama) || 'Pustakawan',
      ANGGOTA: trx.nama_anggota || trx.id_anggota,
      ID_ANGGOTA: trx.id_anggota,
      ITEM: items,
      JUMLAH_ITEM: items.length,
      URL_VERIFIKASI: appBase + '#verifikasi-struk=' + (trx.verify_token || trx.id_transaksi)
    });
  }

  /**
   * Pemetaan Kamus Data: Resi Bukti Pengembalian Buku
   */
  function dataResiKembali(trx) {
    const base = getPerpusInfo();
    const now = new Date();
    const appBase = location.origin + location.pathname;
    return Object.assign({}, base, {
      NOTA: trx.id_transaksi,
      TANGGAL: trx.tanggal_kembali || now.toISOString().slice(0, 10),
      JAM: now.toTimeString().slice(0, 5),
      PETUGAS: trx.petugas_nama || (window.AppState.user && window.AppState.user.nama) || 'Pustakawan',
      ANGGOTA: trx.nama_anggota || trx.id_anggota,
      ITEM: [{ JUDUL: trx.judul || trx.kode_eksemplar, KODE: trx.kode_eksemplar, TERLAMBAT: trx.hari_terlambat || 0 }],
      TOTAL_DENDA: Number(trx.total_denda || 0),
      STATUS_DENDA: trx.status_denda || 'BEBAS DENDA',
      URL_VERIFIKASI: appBase + '#verifikasi-struk=' + (trx.verify_token || trx.id_transaksi)
    });
  }

  /**
   * Pemetaan Kamus Data: Struk Pembayaran Denda
   */
  function dataStrukDenda(rec) {
    const base = getPerpusInfo();
    return Object.assign({}, base, {
      NOTA: rec.noKwitansi,
      TANGGAL: rec.tanggalBayar,
      ANGGOTA: (rec.subjek && rec.subjek.nama) || '-',
      METODE: rec.metode || 'Tunai',
      ITEM: (rec.items || []).map(function (i) { return { NAMA: i.nama, JUMLAH: i.jumlah }; }),
      TOTAL: rec.total || 0,
      URL_VERIFIKASI: rec.verifyUrl || ''
    });
  }

  /**
   * Buka Modal Pratinjau 1:1 & Cetak Struk/Resi
   */
  function pratinjau(opts) {
    opts = opts || {};
    const cfg = window.StrukPrinter.getConfig();
    const tpl = window.StrukPrinter.getTemplate(opts.jenis || 'RESI_PINJAM');
    const state = {
      lebar: opts.lebar || cfg.lebar || tpl.lebar || 58,
      metode: cfg.metode || 'BROWSER',
      rangkap: cfg.rangkap || 1,
      autoCut: cfg.autoCut !== false
    };

    function renderBody() {
      const ast = window.StrukEngine.parseLines(tpl.isi, opts.data || {}, state.lebar);
      const rendered = window.StrukEngine.renderHtml(ast, { lebar: state.lebar, logoUrl: window.StrukPrinter.getMeta().logoUrl });

      const html = '<div class="grid-split" style="align-items:start">' +
        '<div style="background:var(--bg-subtle);padding:20px;border-radius:14px;display:flex;justify-content:center;overflow-x:auto">' +
          rendered.html +
        '</div>' +
        '<div>' +
          '<h4 style="margin-bottom:12px">' + window.UI.esc(tpl.nama) + '</h4>' +
          '<div class="field"><label>Lebar Kertas Thermal</label>' +
            '<div class="tabs"><button type="button" class="tab-btn ' + (state.lebar === 58 ? 'active' : '') + '" id="st-w58">58 mm (32 kol)</button>' +
            '<button type="button" class="tab-btn ' + (state.lebar === 80 ? 'active' : '') + '" id="st-w80">80 mm (48 kol)</button></div>' +
          '</div>' +
          '<div class="field"><label>Metode Cetak</label>' +
            '<select id="st-metode" class="select">' +
              '<option value="BROWSER"' + (state.metode === 'BROWSER' ? ' selected' : '') + '>Dialog Cetak Browser (USB / LAN / PDF)</option>' +
              '<option value="BLUETOOTH"' + (state.metode === 'BLUETOOTH' ? ' selected' : '') + '>Web Bluetooth ESC/POS (Langsung)</option>' +
              '<option value="RAWBT"' + (state.metode === 'RAWBT' ? ' selected' : '') + '>RawBT Android (Bluetooth SPP)</option>' +
            '</select>' +
          '</div>' +
          '<div class="grid-2">' +
            '<div class="field"><label>Rangkap</label><select id="st-rangkap" class="select">' +
              '<option value="1"' + (state.rangkap === 1 ? ' selected' : '') + '>1 Rangkap</option>' +
              '<option value="2"' + (state.rangkap === 2 ? ' selected' : '') + '>2 Rangkap</option>' +
              '<option value="3"' + (state.rangkap === 3 ? ' selected' : '') + '>3 Rangkap</option>' +
            '</select></div>' +
            '<div class="field"><label>Auto Cut</label><label class="switch" style="margin-top:8px"><input type="checkbox" id="st-cut"' + (state.autoCut ? ' checked' : '') + '><span class="switch-track"></span><span>Potong Otomatis</span></label></div>' +
          '</div>' +
          '<div style="display:flex;flex-direction:column;gap:8px;margin-top:10px">' +
            '<button type="button" class="btn btn-primary btn-block" id="st-btn-print">' + window.Icons.get('printer', 17) + ' Cetak Resi Sekarang</button>' +
            '<div class="grid-2">' +
              '<button type="button" class="btn btn-secondary btn-sm" id="st-btn-png">' + window.Icons.get('download', 15) + ' Unduh PNG</button>' +
              '<button type="button" class="btn btn-success btn-sm" id="st-btn-wa">' + window.Icons.get('message', 15) + ' Kirim WA</button>' +
            '</div>' +
          '</div>' +
        '</div>' +
      '</div>';

      window.UI.openModal('Pratinjau & Cetak Thermal — ' + (opts.nomor || tpl.kode), html, '', 'modal-lg');
      rendered.hydrate();

      document.getElementById('st-w58').onclick = function () { state.lebar = 58; renderBody(); };
      document.getElementById('st-w80').onclick = function () { state.lebar = 80; renderBody(); };
      document.getElementById('st-metode').onchange = function (e) { state.metode = e.target.value; window.StrukPrinter.saveLocalConfig({ metode: state.metode }); };
      document.getElementById('st-rangkap').onchange = function (e) { state.rangkap = Number(e.target.value); };
      document.getElementById('st-cut').onchange = function (e) { state.autoCut = e.target.checked; };

      document.getElementById('st-btn-print').onclick = function () {
        window.StrukPrinter.saveLocalConfig(state);
        window.StrukPrinter.cetak(ast, state);
      };
      document.getElementById('st-btn-png').onclick = function () {
        window.StrukPrinter.downloadPng(ast, 'resi-' + (opts.nomor || tpl.kode), state.lebar);
      };
      document.getElementById('st-btn-wa').onclick = function () {
        const txt = window.StrukEngine.renderTextWA(ast);
        const hp = String(opts.waNomor || '').replace(/[^\d]/g, '').replace(/^0/, '62');
        window.open('https://wa.me/' + hp + '?text=' + encodeURIComponent(txt), '_blank');
      };
    }

    renderBody();
  }

  return { pratinjau: pratinjau, dataResiPinjam: dataResiPinjam, dataResiKembali: dataResiKembali, dataStrukDenda: dataStrukDenda };
})();
