/**
 * ============================================================================
 * SIMPerpus — 4 Modul Tambahan Backoffice
 * File: js/views-admin-addons.js
 * Modul:
 *   1. Tagihan & Pembayaran Denda (/gas-tagihan-pembayaran)
 *   2. Notifikasi WA Fonnte, Email & CRM Kontak (/gas-notifikasi-wa-crm)
 *   3. Surat Menyurat Terintegrasi (/gas-doc-engine)
 *   4. Editor Template Struk & Printer Thermal (/gas-struk-resi-printer)
 * ============================================================================
 */
window.ViewsAdminAddons = (function () {
  const UI = window.UI;
  const Icons = window.Icons;

  // ==========================================================================
  // 1. TAGIHAN & PEMBAYARAN DENDA (#/admin/tagihan)
  // ==========================================================================
  async function renderBilling(root) {
    let tab = 'pending';
    window.ViewsAdminCore.renderShell(root, '/admin/tagihan', 'Tagihan & Denda', '<div class="skeleton" style="height:340px"></div>');
    const [rList, rPend, rDisc] = await Promise.all([
      window.Api.batchCall('billing.list', {}),
      window.Api.batchCall('billing.pending', {}),
      window.Api.batchCall('discount.list', {})
    ]);
    const bills = (rList && rList.data) || [];
    const pending = (rPend && rPend.data) || [];
    const discounts = (rDisc && rDisc.data) || [];

    function paint() {
      let content = '';
      if (tab === 'pending') {
        content = '<div class="card"><div class="card-head"><div><div class="card-title">Antrean Verifikasi Bukti Pembayaran (' + pending.length + ' Bukti Unik)</div>' +
          '<div class="card-sub">Prinsip Semua-atau-Tidak: 1 klik verifikasi melunasi seluruh tagihan dalam grup bukti dan menerbitkan 1 nomor kwitansi ber-QR HMAC.</div></div></div>' +
          (pending.length ? pending.map(function (g) {
            return '<div style="border:1px solid var(--border-color);border-radius:14px;padding:16px;margin-bottom:14px;display:flex;justify-content:space-between;gap:16px;flex-wrap:wrap;align-items:center">' +
              '<div style="display:flex;gap:14px;align-items:center">' +
                (g.BuktiID ? '<img src="' + UI.esc(g.BuktiID) + '" alt="Bukti" style="width:72px;height:72px;object-fit:cover;border-radius:10px;cursor:zoom-in;border:1px solid var(--border-color)" onclick="UI.openBuktiLightbox(\'' + UI.esc(g.BuktiID) + '\', \'Bukti ' + UI.esc(g.NamaSubjek) + ' — ' + UI.fmtRp(g.TotalJumlah) + '\')"/>' : '<div style="width:72px;height:72px;border-radius:10px;background:var(--bg-subtle);display:grid;place-items:center;font-size:11px;color:var(--text-muted)">Tanpa Foto</div>') +
                '<div><div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><strong>' + UI.esc(g.NamaSubjek) + '</strong><span class="badge badge-purple">' + UI.esc(g.Metode) + '</span><span class="badge badge-cyan">' + g.Items.length + ' Tagihan</span></div>' +
                '<div style="font-size:18px;font-weight:800;color:var(--indigo-primary);margin:4px 0">' + UI.fmtRp(g.TotalJumlah) + '</div>' +
                '<div style="font-size:12.5px;color:var(--text-secondary)">Ref: ' + UI.esc(g.NoReferensi || '-') + ' • Tgl: ' + UI.fmtDate(g.TanggalBayar) + '<br/>' +
                  g.Items.map(function (it) { return '• ' + UI.esc(it.NamaTagihan) + ' (' + UI.fmtRp(it.Jumlah) + ')'; }).join('<br/>') +
                '</div></div>' +
              '</div>' +
              '<div style="display:flex;gap:8px">' +
                '<button type="button" class="btn btn-success btn-sm" onclick="ViewsAdminAddons.verifyPay(\'' + UI.esc(g.GrupBayar) + '\', \'TERIMA\')">' + Icons.get('check', 15) + ' Verifikasi & Kwitansi</button>' +
                '<button type="button" class="btn btn-danger-soft btn-sm" onclick="ViewsAdminAddons.verifyPay(\'' + UI.esc(g.GrupBayar) + '\', \'TOLAK\')">' + Icons.get('x', 15) + ' Tolak</button>' +
              '</div>' +
            '</div>';
          }).join('') : '<div class="empty-state">' + Icons.get('check', 40) + '<h3>Semua Antrean Verifikasi Bersih!</h3><p>Tidak ada bukti transfer yang menunggu verifikasi saat ini.</p></div>') +
        '</div>';
      } else if (tab === 'bills') {
        content = '<div class="card card-flush"><div class="table-wrap"><table class="table"><thead><tr><th>Anggota</th><th>Tagihan / Denda</th><th>Jatuh Tempo</th><th>Nominal</th><th>Status</th><th>Aksi</th></tr></thead><tbody>' +
          bills.map(function (b) {
            const canCancel = b.Status === 'Belum Bayar' || b.Status === 'Terlambat' || b.Status === 'Gratis';
            return '<tr><td><strong>' + UI.esc(b.NamaSubjek) + '</strong><div class="mono" style="font-size:11.5px;color:var(--text-secondary)">' + UI.esc(b.SubjekID) + '</div></td>' +
              '<td><strong>' + UI.esc(b.NamaTagihan) + '</strong><div class="mono" style="font-size:11px;color:var(--text-secondary)">' + UI.esc(b.KodeTagihan) + (b.Potongan > 0 ? ' (Diskon ' + UI.fmtRp(b.Potongan) + ')' : '') + '</div></td>' +
              '<td class="tabular">' + UI.fmtDate(b.JatuhTempo) + '</td>' +
              '<td class="tabular" style="font-weight:700">' + UI.fmtRp(b.Jumlah) + '</td>' +
              '<td>' + UI.badgeStatus(b.Status) + '</td>' +
              '<td style="white-space:nowrap;display:flex;gap:6px">' +
                (b.NoKwitansi ? '<button type="button" class="btn btn-soft btn-xs" onclick="ViewsAdminAddons.cetakKwitansi(\'' + UI.esc(b.NoKwitansi) + '\')">PDF Kwitansi</button>' : '') +
                (b.NoKwitansi ? '<button type="button" class="btn btn-secondary btn-xs" onclick="ViewsAdminAddons.cetakStrukDenda(\'' + UI.esc(b.NoKwitansi) + '\')">' + Icons.get('printer', 13) + '</button>' : '') +
                (canCancel ? '<button type="button" class="btn btn-danger-soft btn-xs" onclick="ViewsAdminAddons.cancelBill(\'' + UI.esc(b.TagihanID) + '\')">Batal</button>' : '') +
              '</td></tr>';
          }).join('') +
        '</tbody></table></div></div>';
      } else {
        content = '<div class="card card-flush">' +
          '<div style="padding:16px 20px;border-bottom:1px solid var(--border-color);display:flex;justify-content:space-between;align-items:center"><strong>Master Potongan / Bebas Denda & Beasiswa</strong>' +
          '<button type="button" class="btn btn-primary btn-sm" id="btn-add-disc">+ Tambah Aturan Potongan</button></div>' +
          '<div class="table-wrap"><table class="table"><thead><tr><th>Subjek</th><th>Tipe</th><th>Nilai</th><th>Berlaku</th><th>Alasan</th><th>Status</th><th>Aksi</th></tr></thead><tbody>' +
            (discounts.map(function (d) {
              return '<tr><td class="mono">' + UI.esc(d.SubjekID === '*' ? 'Semua Anggota (*)' : d.SubjekID) + '</td><td>' + UI.esc(d.Tipe) + '</td><td class="tabular">' + (d.Tipe === 'Persen' ? d.Nilai + '%' : (d.Tipe === 'Gratis' ? '100%' : UI.fmtRp(d.Nilai))) + '</td><td>' + UI.esc(d.Berlaku) + '</td><td>' + UI.esc(d.Alasan) + '</td><td>' + UI.badgeStatus(d.Aktif === 'YA' ? 'Aktif' : 'Nonaktif') + '</td>' +
                '<td><button class="btn btn-ghost btn-xs" style="color:var(--red-dark)" onclick="ViewsAdminAddons.delDisc(\'' + UI.esc(d.PotonganID) + '\')">' + Icons.get('trash', 14) + '</button></td></tr>';
            }).join('') || '<tr><td colspan="7" style="text-align:center;padding:24px">Belum ada aturan potongan.</td></tr>') +
          '</tbody></table></div></div>';
      }

      const html = '<div class="card-head"><div><span class="badge badge-purple">MODUL TAGIHAN & KWITANSI HMAC</span><h1 style="font-size:24px;margin-top:4px">Tagihan & Pembayaran Denda</h1></div>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
          '<button type="button" class="btn btn-primary btn-sm" id="btn-gen-bill">' + Icons.get('plus', 15) + ' Terbitkan Tagihan / Denda</button>' +
          '<button type="button" class="btn btn-secondary btn-sm" id="btn-rem-bill">' + Icons.get('bell', 15) + ' Kirim Reminder H-3 / H-0</button>' +
        '</div></div>' +
        '<div class="tabs" style="margin-bottom:18px">' +
          '<button type="button" class="tab-btn ' + (tab === 'pending' ? 'active' : '') + '" id="bt-pend">Antrean Verifikasi (' + pending.length + ')</button>' +
          '<button type="button" class="tab-btn ' + (tab === 'bills' ? 'active' : '') + '" id="bt-all">Semua Tagihan (' + bills.length + ')</button>' +
          '<button type="button" class="tab-btn ' + (tab === 'disc' ? 'active' : '') + '" id="bt-disc">Potongan & Bebas Denda (' + discounts.length + ')</button>' +
        '</div>' + content;

      window.ViewsAdminCore.renderShell(root, '/admin/tagihan', 'Tagihan & Denda', html);
      document.getElementById('bt-pend').onclick = function () { tab = 'pending'; paint(); };
      document.getElementById('bt-all').onclick = function () { tab = 'bills'; paint(); };
      document.getElementById('bt-disc').onclick = function () { tab = 'disc'; paint(); };
      document.getElementById('btn-gen-bill').onclick = openGenBillModal;
      document.getElementById('btn-rem-bill').onclick = async function () {
        const res = await window.Api.call('reminder.run', { mode: 'MANUAL' });
        UI.toast(res.message, res.success ? 'success' : 'error');
      };
      const ad = document.getElementById('btn-add-disc');
      if (ad) ad.onclick = openDiscModal;
    }
    paint();
  }

  function openGenBillModal() {
    const html = '<form id="gbill-f">' +
      '<div class="grid-2"><div class="field"><label>Jenis Tagihan</label><select id="gb-jenis" class="select"><option value="Sekali">Sekali Bayar (Denda / Buku Hilang / Kartu)</option><option value="Bulanan">Iuran Bulanan (Multi-Bulan 1 Klik)</option></select></div>' +
      '<div class="field"><label>Nominal (Rp)</label><input id="gb-amt" type="number" class="input" value="15000" required/></div></div>' +
      '<div class="field"><label>Nama Tagihan / Denda</label><input id="gb-nama" class="input" value="Denda Keterlambatan / Biaya Perpustakaan" required/></div>' +
      '<div class="grid-2"><div class="field"><label>Kode Tagihan / Periode (pisahkan koma untuk multi-bulan)</label><input id="gb-kode" class="input" value="' + new Date().toISOString().slice(0, 7) + '"/></div>' +
      '<div class="field"><label>Jatuh Tempo</label><input id="gb-due" type="date" class="input" value="' + new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10) + '"/></div></div>' +
      '<div class="field"><label>Sasaran Anggota</label><input id="gb-sub" class="input" placeholder="Kosongkan = Semua Anggota Aktif, atau ketik ID (misal: ANG-2025-001)"/></div>' +
      '<button type="submit" class="btn btn-primary btn-block">Terbitkan Tagihan Sekarang</button></form>';
    UI.openModal('Terbitkan Tagihan / Invoice Denda', html);
    document.getElementById('gbill-f').onsubmit = async function (e) {
      e.preventDefault();
      const sub = document.getElementById('gb-sub').value.trim();
      const jenis = document.getElementById('gb-jenis').value;
      const kodeRaw = document.getElementById('gb-kode').value.trim();
      const payload = {
        jenis: jenis,
        jumlah: Number(document.getElementById('gb-amt').value),
        namaTagihan: document.getElementById('gb-nama').value.trim(),
        kodeTagihan: kodeRaw,
        periodes: kodeRaw.split(',').map(function (s) { return s.trim(); }).filter(Boolean),
        jatuhTempo: document.getElementById('gb-due').value,
        subjekIds: sub ? sub.split(',').map(function (s) { return s.trim(); }) : []
      };
      const act = sub ? 'billing.genForSelected' : 'billing.genBatch';
      const r = await window.Api.call(act, payload);
      UI.closeModal(); UI.toast(r.message, r.success ? 'success' : 'error');
      renderBilling(document.getElementById('app'));
    };
  }

  function openDiscModal() {
    UI.openModal('Tambah Aturan Potongan / Bebas Denda', '<form id="dc-f">' +
      '<div class="grid-2"><div class="field"><label>ID Anggota (* = Semua)</label><input id="dc-sub" class="input" value="*"/></div>' +
      '<div class="field"><label>Tipe Potongan</label><select id="dc-tp" class="select"><option>Persen</option><option>Nominal</option><option>Gratis</option></select></div></div>' +
      '<div class="grid-2"><div class="field"><label>Nilai (% atau Rp)</label><input id="dc-val" type="number" class="input" value="50"/></div>' +
      '<div class="field"><label>Berlaku Untuk</label><select id="dc-br" class="select"><option>Semua</option><option>Sekali</option><option>Bulanan</option></select></div></div>' +
      '<div class="field"><label>Alasan / Program</label><input id="dc-al" class="input" value="Bebas Denda / Keringanan Khusus" required/></div>' +
      '<button type="submit" class="btn btn-primary btn-block">Simpan Potongan</button></form>');
    document.getElementById('dc-f').onsubmit = async function (e) {
      e.preventDefault();
      const r = await window.Api.call('discount.save', { SubjekID: document.getElementById('dc-sub').value.trim() || '*', Tipe: document.getElementById('dc-tp').value, Nilai: document.getElementById('dc-val').value, Berlaku: document.getElementById('dc-br').value, Alasan: document.getElementById('dc-al').value.trim() });
      UI.closeModal(); UI.toast(r.message, r.success ? 'success' : 'error'); renderBilling(document.getElementById('app'));
    };
  }

  async function verifyPay(grupBayar, keputusan) {
    const r = await window.Api.call('billing.verifyPayment', { grupBayar: grupBayar, keputusan: keputusan });
    UI.toast(r.message, r.success ? 'success' : 'error');
    await App.refreshAdmin();
    renderBilling(document.getElementById('app'));
  }

  async function cancelBill(tagihanId) {
    if (!confirm('Batalkan tagihan ini? (Hanya tagihan belum dibayar yang aman dibatalkan)')) return;
    const r = await window.Api.call('billing.cancel', { tagihanId: tagihanId });
    UI.toast(r.message, r.success ? 'success' : 'error');
    renderBilling(document.getElementById('app'));
  }

  async function delDisc(id) {
    const r = await window.Api.call('discount.delete', { potonganId: id });
    UI.toast(r.message, r.success ? 'success' : 'error');
    renderBilling(document.getElementById('app'));
  }

  async function cetakKwitansi(noKw) {
    const r = await window.Api.call('billing.receipt', { noKwitansi: noKw });
    if (r.success && r.data) window.PdfGen.generateKwitansiPdf(r.data);
    else UI.toast(r.message || 'Gagal memuat kwitansi', 'error');
  }

  async function cetakStrukDenda(noKw) {
    const r = await window.Api.call('billing.receipt', { noKwitansi: noKw });
    if (r.success && r.data) {
      window.StrukUI.pratinjau({ jenis: 'STRUK_DENDA', data: window.StrukUI.dataStrukDenda(r.data), nomor: noKw });
    }
  }

  // ==========================================================================
  // 2. NOTIFIKASI WA (FONNTE), EMAIL & CRM KONTAK (#/admin/notifikasi)
  // ==========================================================================
  async function renderNotifCrm(root) {
    let tab = 'matriks';
    window.ViewsAdminCore.renderShell(root, '/admin/notifikasi', 'Notifikasi WA & CRM', '<div class="skeleton" style="height:340px"></div>');
    const [rNotif, rCrm] = await Promise.all([
      window.Api.batchCall('notif.overview', {}),
      window.Api.batchCall('crm.list', {})
    ]);
    const notif = (rNotif && rNotif.data) || { matriks: {}, antrian: [], blasts: [] };
    const crm = (rCrm && rCrm.data) || { kontak: [], interaksi: [] };

    function paint() {
      let content = '';
      if (tab === 'matriks') {
        const m = notif.matriks || {};
        content = '<div class="card" style="margin-bottom:18px">' +
          '<div class="card-head"><div><div class="card-title">Saklar Utama 2 Lapis (Kanal Global + Matriks Kejadian)</div>' +
            '<div class="card-sub">Token Fonnte tersimpan aman di Script Properties: <code class="mono">' + UI.esc(notif.fonnteMasked || 'Belum diatur') + '</code> • Kuota Email: <strong>' + (notif.emailQuotaLeft || 95) + '/100</strong></div></div>' +
            '<button type="button" class="btn btn-primary btn-sm" id="btn-save-notif">Simpan Konfigurasi</button></div>' +
          '<div style="display:flex;gap:24px;flex-wrap:wrap;margin-bottom:18px;padding:12px 16px;background:var(--bg-subtle);border-radius:12px">' +
            '<label class="switch"><input type="checkbox" id="sw-wa"' + (notif.waAktif ? ' checked' : '') + '/><span class="switch-track"></span><strong>Aktifkan Kanal WhatsApp (Fonnte)</strong></label>' +
            '<label class="switch"><input type="checkbox" id="sw-em"' + (notif.emailAktif ? ' checked' : '') + '/><span class="switch-track"></span><strong>Aktifkan Kanal Email (MailApp)</strong></label>' +
          '</div>' +
          '<div class="table-wrap"><table class="table"><thead><tr><th>Kejadian (Event)</th><th>WA</th><th>Email</th><th>Ringkasan Template Pesan</th></tr></thead><tbody>' +
            Object.keys(m).map(function (k) {
              const ev = m[k];
              return '<tr><td><strong>' + UI.esc(ev.label || k) + '</strong><div class="mono" style="font-size:11px;color:var(--text-muted)">' + UI.esc(k) + '</div></td>' +
                '<td><input type="checkbox" class="ev-wa" data-k="' + UI.esc(k) + '"' + (ev.wa ? ' checked' : '') + '/></td>' +
                '<td><input type="checkbox" class="ev-em" data-k="' + UI.esc(k) + '"' + (ev.email ? ' checked' : '') + '/></td>' +
                '<td style="font-size:12px;color:var(--text-secondary);max-width:360px">' + UI.esc(ev.pesan || '') + '</td></tr>';
            }).join('') +
          '</tbody></table></div></div>';
      } else if (tab === 'queue') {
        content = '<div class="card card-flush">' +
          '<div style="padding:16px 20px;border-bottom:1px solid var(--border-color);display:flex;justify-content:space-between;align-items:center">' +
            '<strong>Antrean Notifikasi Non-Blocking (' + notif.antrian.length + ')</strong>' +
            '<button type="button" class="btn btn-primary btn-sm" id="btn-drain-q">' + Icons.get('send', 14) + ' Proses Antrean Sekarang</button></div>' +
          '<div class="table-wrap"><table class="table"><thead><tr><th>Kanal</th><th>Penerima</th><th>Event</th><th>Status</th><th>Respon</th></tr></thead><tbody>' +
            notif.antrian.map(function (a) {
              return '<tr><td><span class="badge ' + (a.Kanal === 'WA' ? 'badge-green' : 'badge-blue') + '">' + UI.esc(a.Kanal) + '</span></td>' +
                '<td><strong>' + UI.esc(a.NamaPenerima) + '</strong><div class="mono" style="font-size:11.5px;color:var(--text-secondary)">' + UI.esc(a.Tujuan) + '</div></td>' +
                '<td class="mono" style="font-size:12px">' + UI.esc(a.Event) + '</td>' +
                '<td>' + UI.badgeStatus(a.Status) + '</td>' +
                '<td style="font-size:12px;color:var(--text-secondary)">' + UI.esc(a.Respon || '-') + '</td></tr>';
            }).join('') +
          '</tbody></table></div></div>';
      } else if (tab === 'blast') {
        content = '<div class="grid-split">' +
          '<div class="card"><h3 style="margin-bottom:12px">Blast WhatsApp Massal Ber-Batch (Anti-Banned)</h3>' +
            '<form id="blast-form">' +
              '<div class="field"><label>Judul Kampanye / Pengumuman</label><input id="bl-jdl" class="input" value="Pengingat Pengembalian & Info Perpustakaan" required/></div>' +
              '<div class="grid-3">' +
                '<div class="field"><label>Sasaran Segmen</label><select id="bl-seg" class="select"><option>Semua</option><option>Anggota</option><option>Pustakawan</option></select></div>' +
                '<div class="field"><label>Ukuran Batch</label><select id="bl-b" class="select"><option value="10">10 / batch</option><option value="20" selected>20 / batch</option><option value="50">50 / batch</option></select></div>' +
                '<div class="field"><label>Jeda Acak (dtk)</label><input id="bl-j" type="number" class="input" value="5" min="3" max="15"/></div>' +
              '</div>' +
              '<div class="field"><label>Pesan (gunakan {nama} & {institusi})</label><textarea id="bl-msg" class="textarea" required>Halo {nama},\nKami informasikan jam layanan baru dan pengingat pengembalian buku tepat waktu.\n— {institusi}</textarea>' +
                '<span class="field-hint">Kontak dengan tanda Opt-Out = YA otomatis dikecualikan dari daftar blast.</span></div>' +
              '<button type="submit" class="btn btn-success btn-block">' + Icons.get('send', 15) + ' Jalankan Blast WA Ber-Batch</button>' +
            '</form></div>' +
          '<div class="card"><h3 style="margin-bottom:12px">Riwayat Blast WA (' + notif.blasts.length + ')</h3>' +
            (notif.blasts.map(function (b) {
              return '<div style="padding:12px;border:1px solid var(--border-color);border-radius:10px;margin-bottom:10px">' +
                '<div style="display:flex;justify-content:space-between"><strong>' + UI.esc(b.Judul) + '</strong>' + UI.badgeStatus(b.Status) + '</div>' +
                '<div style="font-size:12.5px;color:var(--text-secondary);margin-top:4px">Terkirim: ' + b.Terkirim + '/' + b.Total + ' • Batch ' + b.UkuranBatch + ' • Jeda ' + b.JedaDetik + ' dtk</div></div>';
            }).join('') || '<p style="color:var(--text-secondary)">Belum ada riwayat blast WA.</p>') +
          '</div></div>';
      } else {
        content = '<div class="card card-flush">' +
          '<div style="padding:16px 20px;border-bottom:1px solid var(--border-color);display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">' +
            '<strong>CRM Kontak Pemustaka (' + crm.kontak.length + ')</strong>' +
            '<div style="display:flex;gap:8px">' +
              '<button type="button" class="btn btn-secondary btn-sm" id="crm-sync">' + Icons.get('refresh', 14) + ' Sinkron dari Anggota</button>' +
              '<button type="button" class="btn btn-success btn-sm" id="crm-val">' + Icons.get('check', 14) + ' Validasi WA (/validate)</button>' +
            '</div></div>' +
          '<div class="table-wrap"><table class="table"><thead><tr><th>Nama & Info</th><th>No. WA</th><th>Status WA</th><th>Tag</th><th>Opt-Out</th></tr></thead><tbody>' +
            crm.kontak.map(function (k) {
              return '<tr><td><strong>' + UI.esc(k.Nama) + '</strong><div style="font-size:12px;color:var(--text-secondary)">' + UI.esc(k.Email) + ' • ' + UI.esc(k.Info || k.Segmen) + '</div></td>' +
                '<td class="mono">' + UI.esc(k.NoWA || '-') + '</td>' +
                '<td>' + UI.badgeStatus(k.StatusWA) + '</td>' +
                '<td><span class="badge badge-purple">' + UI.esc(k.Tag || 'Umum') + '</span></td>' +
                '<td><label class="switch"><input type="checkbox" ' + (k.OptOut === 'YA' ? 'checked' : '') + ' onchange="ViewsAdminAddons.toggleOptOut(\'' + UI.esc(k.KontakID) + '\', this.checked)"/><span class="switch-track"></span></label></td></tr>';
            }).join('') +
          '</tbody></table></div></div>';
      }

      const html = '<div class="card-head"><div><span class="badge badge-green">FONNTE WA + EMAIL + CRM</span><h1 style="font-size:24px;margin-top:4px">Notifikasi Pengembalian Buku & CRM Kontak</h1></div></div>' +
        '<div class="tabs" style="margin-bottom:18px">' +
          [['matriks','Saklar & Matriks Event'],['queue','Antrean (' + notif.antrian.length + ')'],['blast','Blast WA Massal'],['crm','CRM Kontak (' + crm.kontak.length + ')']].map(function (t) {
            return '<button type="button" class="tab-btn ' + (tab === t[0] ? 'active' : '') + '" data-nt="' + t[0] + '">' + t[1] + '</button>';
          }).join('') +
        '</div>' + content;

      window.ViewsAdminCore.renderShell(root, '/admin/notifikasi', 'Notifikasi WA & CRM', html);
      document.querySelectorAll('[data-nt]').forEach(function (b) { b.onclick = function () { tab = b.dataset.nt; paint(); }; });

      const saveBtn = document.getElementById('btn-save-notif');
      if (saveBtn) saveBtn.onclick = async function () {
        const nextM = Object.assign({}, notif.matriks);
        document.querySelectorAll('.ev-wa').forEach(function (c) { if (nextM[c.dataset.k]) nextM[c.dataset.k].wa = c.checked; });
        document.querySelectorAll('.ev-em').forEach(function (c) { if (nextM[c.dataset.k]) nextM[c.dataset.k].email = c.checked; });
        const r = await window.Api.call('notif.saveConfig', { waAktif: document.getElementById('sw-wa').checked, emailAktif: document.getElementById('sw-em').checked, matriks: nextM });
        UI.toast(r.message, r.success ? 'success' : 'error');
      };
      const drainBtn = document.getElementById('btn-drain-q');
      if (drainBtn) drainBtn.onclick = async function () {
        const r = await window.Api.call('notif.drainNow', {});
        UI.toast(r.message, r.success ? 'success' : 'error');
        renderNotifCrm(root);
      };
      const blForm = document.getElementById('blast-form');
      if (blForm) blForm.onsubmit = async function (e) {
        e.preventDefault();
        const r = await window.Api.call('notif.blastStart', { judul: document.getElementById('bl-jdl').value, sasaran: document.getElementById('bl-seg').value, ukuranBatch: document.getElementById('bl-b').value, jedaDetik: document.getElementById('bl-j').value, pesan: document.getElementById('bl-msg').value });
        UI.toast(r.message, r.success ? 'success' : 'error');
        renderNotifCrm(root);
      };
      const syncBtn = document.getElementById('crm-sync');
      if (syncBtn) syncBtn.onclick = async function () {
        const r = await window.Api.call('crm.sync', {});
        UI.toast(r.message, r.success ? 'success' : 'error'); renderNotifCrm(root);
      };
      const valBtn = document.getElementById('crm-val');
      if (valBtn) valBtn.onclick = async function () {
        const r = await window.Api.call('crm.validateWA', { onlyUnchecked: true });
        UI.toast(r.message, r.success ? 'success' : 'error'); renderNotifCrm(root);
      };
    }
    paint();
  }

  async function toggleOptOut(kontakId, checked) {
    const r = await window.Api.call('crm.save', { KontakID: kontakId, OptOut: checked ? 'YA' : 'TIDAK' });
    UI.toast(checked ? 'Kontak ditandai Opt-Out (dikecualikan dari blast).' : 'Kontak diaktifkan kembali untuk broadcast.', r.success ? 'info' : 'error');
  }

  // ==========================================================================
  // 3. SURAT MENYURAT TERINTEGRASI / GAS DOC ENGINE (#/admin/surat)
  // ==========================================================================
  async function renderDocEngine(root) {
    let tab = 'docs';
    window.ViewsAdminCore.renderShell(root, '/admin/surat', 'Surat Menyurat (Doc Engine)', '<div class="skeleton" style="height:340px"></div>');
    const r = await window.Api.call('doc.overview', {});
    const data = (r && r.data) || { templates: [], pejabat: [], dokumen: [] };

    function paint() {
      const tplMap = {};
      data.templates.forEach(function (t) { tplMap[t.id] = t; });
      const pjbMap = {};
      data.pejabat.forEach(function (p) { pjbMap[p.id] = p; });

      let content = '';
      if (tab === 'docs') {
        content = '<div class="card card-flush">' +
          '<div style="padding:16px 20px;border-bottom:1px solid var(--border-color);display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px">' +
            '<strong>Daftar Dokumen & Surat Resmi (' + data.dokumen.length + ')</strong>' +
            '<button type="button" class="btn btn-primary btn-sm" id="btn-new-doc">' + Icons.get('plus', 15) + ' Buat Surat Baru (Auto-Form)</button></div>' +
          '<div class="table-wrap"><table class="table"><thead><tr><th>Nomor Surat</th><th>Jenis Template</th><th>Isian Utama</th><th>Status</th><th>Verifikasi QR</th><th>Aksi</th></tr></thead><tbody>' +
            data.dokumen.map(function (d) {
              const tpl = tplMap[d.templateId] || { nama: d.templateId };
              const isian = d.dataIsianObj || {};
              const summary = Object.keys(isian).slice(0, 2).map(function (k) { return k + ': ' + isian[k]; }).join(' • ');
              return '<tr><td class="mono" style="font-weight:700">' + UI.esc(d.nomor || '(Menunggu TTD)') + '</td>' +
                '<td><strong>' + UI.esc(tpl.nama) + '</strong></td>' +
                '<td style="font-size:12.5px;color:var(--text-secondary)">' + UI.esc(summary || '-') + '</td>' +
                '<td>' + UI.badgeStatus(d.status) + '</td>' +
                '<td class="mono" style="font-size:11.5px">' + (d.kodeVerifikasi ? '<a href="#verifikasi-doc=' + encodeURIComponent(d.kodeVerifikasi) + '">' + UI.esc(d.kodeVerifikasi.slice(0, 16)) + '...</a>' : '-') + '</td>' +
                '<td style="white-space:nowrap;display:flex;gap:6px">' +
                  (d.status !== 'TERBIT' && d.status !== 'DITARIK' ? '<button type="button" class="btn btn-success btn-xs" onclick="ViewsAdminAddons.openApproveDoc(\'' + UI.esc(d.id) + '\')">Setujui (PIN)</button>' : '') +
                  '<button type="button" class="btn btn-soft btn-xs" onclick="ViewsAdminAddons.downloadDocPdf(\'' + UI.esc(d.id) + '\')">PDF Ber-QR</button>' +
                  (d.status === 'TERBIT' ? '<button type="button" class="btn btn-danger-soft btn-xs" onclick="ViewsAdminAddons.retractDoc(\'' + UI.esc(d.id) + '\')">Tarik</button>' : '') +
                '</td></tr>';
            }).join('') +
          '</tbody></table></div></div>';
      } else if (tab === 'templates') {
        content = '<div class="grid-split">' +
          '<div class="card"><h3 style="margin-bottom:10px">Pindai Template Baru (Google Docs / Sheets / Slides)</h3>' +
            '<p class="card-sub" style="margin-bottom:12px">Prinsip Template = Skema: Pindai placeholder <code>{{KUNCI}}</code> untuk membangun form isian otomatis tanpa ubah kode.</p>' +
            '<form id="tpl-scan-f">' +
              '<div class="grid-2"><div class="field"><label>Nama Template</label><input id="ts-nm" class="input" placeholder="Surat Pengantar Kunjungan" required/></div>' +
              '<div class="field"><label>Kode Penomoran</label><input id="ts-kd" class="input" placeholder="SKET / SPKB" required/></div></div>' +
              '<div class="grid-2"><div class="field"><label>Engine Template</label><select id="ts-en" class="select"><option value="docs">Google Docs</option><option value="sheets">Google Sheets</option><option value="slides">Google Slides</option></select></div>' +
              '<div class="field"><label>File ID / URL Google Drive</label><input id="ts-fid" class="input" placeholder="Opsional saat preview"/></div></div>' +
              '<div class="field"><label>Placeholder Uji / Manual (bila tanpa File ID Drive)</label><textarea id="ts-txt" class="textarea">{{NAMA_ANGGOTA}} {{ID_ANGGOTA}} {{PERIHAL}} {{TANGGAL_ACARA}} {{ISI}} {{NAMA_PEJABAT_1}}</textarea></div>' +
              '<button type="submit" class="btn btn-primary btn-block">' + Icons.get('sparkle', 15) + ' Pindai Placeholder & Bangun Form</button>' +
            '</form></div>' +
          '<div class="card"><h3 style="margin-bottom:12px">Template Terdaftar (' + data.templates.length + ')</h3>' +
            data.templates.map(function (t) {
              return '<div style="border:1px solid var(--border-color);border-radius:12px;padding:12px;margin-bottom:10px">' +
                '<div style="display:flex;justify-content:space-between"><strong>' + UI.esc(t.nama) + '</strong><span class="badge badge-purple">' + UI.esc(t.kode) + ' v' + t.versi + '</span></div>' +
                '<div style="font-size:12px;color:var(--text-secondary);margin-top:6px">Engine: <strong>' + UI.esc(t.engine) + '</strong> • Bidang Terdeteksi (' + (t.bidangArr || []).length + '): ' +
                (t.bidangArr || []).map(function (b) { return '<code>' + UI.esc(b.kunci) + '</code>'; }).join(', ') + '</div></div>';
            }).join('') +
          '</div></div>';
      } else {
        content = '<div class="card card-flush">' +
          '<div style="padding:16px 20px;border-bottom:1px solid var(--border-color);display:flex;justify-content:space-between;align-items:center"><strong>Daftar Pejabat Penanda Tangan (Google Auth + PIN 6 Digit)</strong>' +
          '<button type="button" class="btn btn-primary btn-sm" id="btn-add-pjb">+ Tambah Pejabat</button></div>' +
          '<div class="table-wrap"><table class="table"><thead><tr><th>Nama & Gelar</th><th>NIP</th><th>Jabatan</th><th>Email</th><th>PIN 6 Digit</th><th>Status</th></tr></thead><tbody>' +
            data.pejabat.map(function (p) {
              return '<tr><td><strong>' + UI.esc(p.nama) + (p.gelar ? ', ' + UI.esc(p.gelar) : '') + '</strong></td><td class="mono">' + UI.esc(p.nip || '-') + '</td><td>' + UI.esc(p.jabatan) + '</td><td>' + UI.esc(p.email) + '</td><td>' + (p.hasPin ? '<span class="badge badge-green">✓ Terpasang</span>' : '<span class="badge badge-amber">Belum</span>') + '</td><td>' + UI.badgeStatus(p.aktif === 'YA' ? 'Aktif' : 'Nonaktif') + '</td></tr>';
            }).join('') +
          '</tbody></table></div></div>';
      }

      const html = '<div class="card-head"><div><span class="badge badge-purple">GAS DOC ENGINE • TEMPLATE = SKEMA</span><h1 style="font-size:24px;margin-top:4px">Surat Menyurat Resmi Ber-QR & HMAC</h1></div></div>' +
        '<div class="tabs" style="margin-bottom:18px">' +
          [['docs','Dokumen & Surat (' + data.dokumen.length + ')'],['templates','Template & Scanner (' + data.templates.length + ')'],['pejabat','Pejabat Penanda Tangan (' + data.pejabat.length + ')']].map(function (t) {
            return '<button type="button" class="tab-btn ' + (tab === t[0] ? 'active' : '') + '" data-de="' + t[0] + '">' + t[1] + '</button>';
          }).join('') +
        '</div>' + content;

      window.ViewsAdminCore.renderShell(root, '/admin/surat', 'Doc Engine Surat', html);
      window._deCache = data;
      document.querySelectorAll('[data-de]').forEach(function (b) { b.onclick = function () { tab = b.dataset.de; paint(); }; });

      const nd = document.getElementById('btn-new-doc');
      if (nd) nd.onclick = function () { openCreateDocModal(data); };
      const sf = document.getElementById('tpl-scan-f');
      if (sf) sf.onsubmit = async function (e) {
        e.preventDefault();
        const res = await window.Api.call('doc.scanTemplate', { nama: document.getElementById('ts-nm').value, kode: document.getElementById('ts-kd').value, engine: document.getElementById('ts-en').value, fileId: document.getElementById('ts-fid').value, manualText: document.getElementById('ts-txt').value });
        UI.toast(res.message, res.success ? 'success' : 'error');
        renderDocEngine(root);
      };
      const ap = document.getElementById('btn-add-pjb');
      if (ap) ap.onclick = function () {
        UI.openModal('Tambah Pejabat Penanda Tangan', '<form id="pj-f">' +
          '<div class="grid-2"><div class="field"><label>Nama Pejabat</label><input id="pj-nm" class="input" required/></div><div class="field"><label>Gelar</label><input id="pj-gl" class="input"/></div></div>' +
          '<div class="grid-2"><div class="field"><label>NIP</label><input id="pj-nip" class="input"/></div><div class="field"><label>Jabatan</label><input id="pj-jb" class="input" required/></div></div>' +
          '<div class="grid-2"><div class="field"><label>Email Google</label><input id="pj-em" type="email" class="input" required/></div><div class="field"><label>PIN Tanda Tangan (6 Digit)</label><input id="pj-pin" type="password" pattern="\\d{6}" maxlength="6" class="input" placeholder="123456" required/></div></div>' +
          '<button type="submit" class="btn btn-primary btn-block">Simpan Pejabat</button></form>');
        document.getElementById('pj-f').onsubmit = async function (e) {
          e.preventDefault();
          const res = await window.Api.call('doc.savePejabat', { nama: document.getElementById('pj-nm').value, gelar: document.getElementById('pj-gl').value, nip: document.getElementById('pj-nip').value, jabatan: document.getElementById('pj-jb').value, email: document.getElementById('pj-em').value, pin: document.getElementById('pj-pin').value });
          UI.closeModal(); UI.toast(res.message, res.success ? 'success' : 'error'); renderDocEngine(root);
        };
      };
    }
    paint();
  }

  function openCreateDocModal(data) {
    const tpls = data.templates || [];
    if (!tpls.length) { UI.toast('Pindai minimal 1 template surat terlebih dahulu.', 'warning'); return; }
    let selTpl = tpls[0];

    function paintForm() {
      const fields = selTpl.bidangArr || [];
      const html = '<form id="cdoc-f">' +
        '<div class="field"><label>Pilih Template Surat</label><select id="cd-tpl" class="select">' +
          tpls.map(function (t) { return '<option value="' + t.id + '"' + (t.id === selTpl.id ? ' selected' : '') + '>' + UI.esc(t.nama) + ' (' + UI.esc(t.kode) + ')</option>'; }).join('') +
        '</select></div>' +
        '<div class="field"><label>Pejabat Penanda Tangan (Slot #1)</label><select id="cd-pjb" class="select">' +
          (data.pejabat || []).map(function (p) { return '<option value="' + p.id + '">' + UI.esc(p.nama) + ' — ' + UI.esc(p.jabatan) + '</option>'; }).join('') +
        '</select></div>' +
        '<hr style="border:0;border-top:1px solid var(--border-color);margin:14px 0"/>' +
        '<div style="font-size:12px;font-weight:700;color:var(--indigo-primary);margin-bottom:10px">FORM OTOMATIS DARI HASIL PEMINDAIAN PLACEHOLDER</div>' +
        fields.map(function (f) {
          return '<div class="field"><label>' + UI.esc(f.label) + ' <code class="mono" style="font-weight:400">{{' + UI.esc(f.kunci) + '}}</code></label>' +
            (f.tipe === 'textarea'
              ? '<textarea class="textarea cd-val" data-k="' + UI.esc(f.kunci) + '" required></textarea>'
              : '<input type="' + (f.tipe || 'text') + '" class="input cd-val" data-k="' + UI.esc(f.kunci) + '" required/>') +
          '</div>';
        }).join('') +
        '<button type="submit" class="btn btn-primary btn-block">Simpan Draf & Ajukan Persetujuan</button>' +
      '</form>';
      UI.openModal('Buat Dokumen Resmi — Auto Form Builder', html);
      document.getElementById('cd-tpl').onchange = function (e) {
        selTpl = tpls.find(function (t) { return t.id === e.target.value; }) || tpls[0];
        paintForm();
      };
      document.getElementById('cdoc-f').onsubmit = async function (e) {
        e.preventDefault();
        const isian = {};
        document.querySelectorAll('.cd-val').forEach(function (inp) { isian[inp.dataset.k] = inp.value; });
        const r = await window.Api.call('doc.createDraft', { templateId: selTpl.id, penandatangan: [document.getElementById('cd-pjb').value], dataIsian: isian });
        if (r.success && r.data && r.data.id && window.Api.isLiveMode()) {
          await window.Api.call('doc.submitApproval', { dokumenId: r.data.id });
        }
        UI.closeModal(); UI.toast(r.message, r.success ? 'success' : 'error');
        renderDocEngine(document.getElementById('app'));
      };
    }
    paintForm();
  }

  function openApproveDoc(docId) {
    const pjb = (window._deCache && window._deCache.pejabat) || [];
    UI.openModal('Persetujuan & Penerbitan Dokumen Resmi', '<form id="apv-f">' +
      '<div class="field"><label>Pejabat Penanda Tangan</label><select id="ap-pjb" class="select">' +
        pjb.map(function (p) { return '<option value="' + p.id + '">' + UI.esc(p.nama) + ' (' + UI.esc(p.jabatan) + ')</option>'; }).join('') +
      '</select></div>' +
      '<div class="field"><label>PIN Pejabat 6 Digit (Preview: 123456)</label><input id="ap-pin" type="password" maxlength="6" class="input" placeholder="Masukkan 6 digit PIN"/></div>' +
      '<label class="switch" style="margin-bottom:12px"><input type="checkbox" id="ap-byp"/><span class="switch-track"></span><span>Bypass Super Admin (Wajib isi alasan audit)</span></label>' +
      '<div class="field"><label>Catatan / Alasan Bypass</label><input id="ap-cat" class="input" placeholder="Disetujui untuk diterbitkan"/></div>' +
      '<button type="submit" class="btn btn-success btn-block">' + Icons.get('check', 16) + ' Setujui & Terbitkan Dokumen Ber-QR</button>' +
    '</form>');
    document.getElementById('apv-f').onsubmit = async function (e) {
      e.preventDefault();
      const bypass = document.getElementById('ap-byp').checked;
      const r = await window.Api.call('doc.approve', { dokumenId: docId, slot: 1, pejabatId: document.getElementById('ap-pjb').value, pin: document.getElementById('ap-pin').value, bypass: bypass, catatan: document.getElementById('ap-cat').value });
      if (r.success && window.Api.isLiveMode()) {
        const pub = await window.Api.call('doc.publish', { dokumenId: docId });
        UI.toast(pub.message, pub.success ? 'success' : 'error');
      } else {
        UI.toast(r.message, r.success ? 'success' : 'error');
      }
      if (r.success) { UI.closeModal(); renderDocEngine(document.getElementById('app')); }
    };
  }

  function downloadDocPdf(docId) {
    const cache = window._deCache || { dokumen: [], templates: [], pejabat: [] };
    const doc = cache.dokumen.find(function (d) { return d.id === docId; });
    if (!doc) return;
    if (doc.berkasObj && doc.berkasObj.pdfUrl) { window.open(doc.berkasObj.pdfUrl, '_blank'); return; }
    const tpl = cache.templates.find(function (t) { return t.id === doc.templateId; });
    const pjb = cache.pejabat.find(function (p) { return p.id === (doc.penandatanganArr && doc.penandatanganArr[0]); }) || cache.pejabat[0];
    window.PdfGen.generateOfficialDocPdf(doc, tpl, pjb);
  }

  async function retractDoc(docId) {
    if (!confirm('Tarik dokumen resmi ini dari peredaran? Status berubah menjadi DITARIK.')) return;
    const r = await window.Api.call('doc.retract', { dokumenId: docId });
    UI.toast(r.message, r.success ? 'success' : 'error');
    renderDocEngine(document.getElementById('app'));
  }

  // ==========================================================================
  // 4. EDITOR TEMPLATE STRUK & PRINTER THERMAL (#/admin/struk)
  // ==========================================================================
  async function renderStrukEditor(root) {
    const [rTpl, rPrn] = await Promise.all([
      window.Api.batchCall('struk.semua', {}),
      window.Api.batchCall('printer.get', {})
    ]);
    const templates = (rTpl && rTpl.data) || window.StrukPrinter.getTemplates();
    const printer = (rPrn && rPrn.data) || window.StrukPrinter.getConfig();
    let activeId = templates[0] ? templates[0].id : 'ST-PINJAM';

    function sampleDataFor(jenis) {
      if (jenis === 'RESI_KEMBALI') {
        return window.StrukUI.dataResiKembali({ id_transaksi: 'TRX-2026-001', kode_eksemplar: 'BK-2024-0001', judul: 'Designing Data-Intensive Applications', id_anggota: 'ANG-2025-001', nama_anggota: 'Budi Santoso', hari_terlambat: 3, total_denda: 3000, status_denda: 'LUNAS' });
      }
      if (jenis === 'STRUK_DENDA') {
        return window.StrukUI.dataStrukDenda({ noKwitansi: 'KW-2026-000001', tanggalBayar: new Date().toISOString().slice(0, 10), subjek: { nama: 'Budi Santoso' }, metode: 'QRIS', items: [{ nama: 'Denda Keterlambatan (3 hr)', jumlah: 3000 }], total: 3000, verifyUrl: location.origin + '/#kwitansi=KW-2026-000001.DEMO' });
      }
      return window.StrukUI.dataResiPinjam({ id_transaksi: 'TRX-2026-009', kode_eksemplar: 'BK-2025-0012', judul: 'Clean Architecture', id_anggota: 'ANG-2025-001', nama_anggota: 'Budi Santoso', tanggal_jatuh_tempo: '2026-12-10' });
    }

    function paint() {
      const tpl = templates.find(function (t) { return t.id === activeId; }) || templates[0];
      const html = '<div class="card-head"><div><span class="badge badge-purple">THERMAL 58mm / 80mm • ESC/POS • RAWBT</span><h1 style="font-size:24px;margin-top:4px">Editor Template Resi & Pengaturan Printer</h1></div></div>' +
        '<div class="grid-split">' +
          '<div class="card">' +
            '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:14px">' +
              '<select id="se-sel" class="select select-sm" style="flex:1">' +
                templates.map(function (t) { return '<option value="' + t.id + '"' + (t.id === tpl.id ? ' selected' : '') + '>' + UI.esc(t.nama) + ' (v' + (t.versi || 1) + ')</option>'; }).join('') +
              '</select>' +
              '<select id="se-w" class="select select-sm" style="width:110px"><option value="58"' + (Number(tpl.lebar) !== 80 ? ' selected' : '') + '>58 mm</option><option value="80"' + (Number(tpl.lebar) === 80 ? ' selected' : '') + '>80 mm</option></select>' +
            '</div>' +
            '<div style="font-size:11.5px;color:var(--text-secondary);margin-bottom:8px">Direktif: <code>[C]</code> <code>[L]</code> <code>[R]</code> <code>[B]</code> <code>[2]</code> <code>[LR]kiri||kanan</code> <code>[-]</code> <code>[=]</code> <code>[BOX]</code> <code>[QR]</code> <code>[BAR]</code> <code>[CUT]</code></div>' +
            '<textarea id="se-code" class="textarea mono" style="min-height:280px;font-size:12px">' + UI.esc(tpl.isi) + '</textarea>' +
            '<div style="display:flex;gap:8px;margin-top:12px">' +
              '<button type="button" class="btn btn-primary btn-sm" id="se-save">Simpan Template (Versi Baru)</button>' +
              '<button type="button" class="btn btn-secondary btn-sm" id="se-test">' + Icons.get('printer', 15) + ' Uji Cetak</button>' +
            '</div>' +
            '<hr style="border:0;border-top:1px solid var(--border-color);margin:18px 0"/>' +
            '<h4 style="margin-bottom:10px">Pengaturan Default Printer Perpustakaan</h4>' +
            '<div class="grid-2">' +
              '<div class="field"><label>Metode Bawaan</label><select id="pr-met" class="select select-sm"><option value="BROWSER"' + (printer.metode === 'BROWSER' ? ' selected' : '') + '>Dialog Browser</option><option value="BLUETOOTH"' + (printer.metode === 'BLUETOOTH' ? ' selected' : '') + '>Web Bluetooth</option><option value="RAWBT"' + (printer.metode === 'RAWBT' ? ' selected' : '') + '>RawBT Android</option></select></div>' +
              '<div class="field"><label>Lebar Kertas</label><select id="pr-leb" class="select select-sm"><option value="58"' + (Number(printer.lebar) !== 80 ? ' selected' : '') + '>58 mm</option><option value="80"' + (Number(printer.lebar) === 80 ? ' selected' : '') + '>80 mm</option></select></div>' +
            '</div>' +
            '<button type="button" class="btn btn-soft btn-sm" id="pr-save">Simpan Default Printer</button>' +
          '</div>' +
          '<div class="card" style="background:var(--bg-subtle);display:flex;flex-direction:column;align-items:center">' +
            '<h4 style="margin-bottom:14px">Pratinjau Live 1:1 (Update Real-Time)</h4>' +
            '<div id="se-preview"></div>' +
          '</div>' +
        '</div>';

      window.ViewsAdminCore.renderShell(root, '/admin/struk', 'Editor Struk Thermal', html);

      function updatePreview() {
        const text = document.getElementById('se-code').value;
        const w = Number(document.getElementById('se-w').value);
        const ast = window.StrukEngine.parseLines(text, sampleDataFor(tpl.jenis), w);
        const ren = window.StrukEngine.renderHtml(ast, { lebar: w });
        document.getElementById('se-preview').innerHTML = ren.html;
        ren.hydrate();
      }
      updatePreview();
      document.getElementById('se-code').oninput = UI.debounce(updatePreview, 120);
      document.getElementById('se-w').onchange = updatePreview;
      document.getElementById('se-sel').onchange = function (e) { activeId = e.target.value; paint(); };
      document.getElementById('se-save').onclick = async function () {
        const isi = document.getElementById('se-code').value;
        const lebar = Number(document.getElementById('se-w').value);
        const res = await window.Api.call('struk.simpan', { id: tpl.id, kode: tpl.kode, nama: tpl.nama, jenis: tpl.jenis, lebar: lebar, isi: isi });
        UI.toast(res.message, res.success ? 'success' : 'error');
        if (res.success) { tpl.isi = isi; tpl.lebar = lebar; await App.refreshAdmin(); }
      };
      document.getElementById('se-test').onclick = function () {
        window.StrukUI.pratinjau({ jenis: tpl.jenis, data: sampleDataFor(tpl.jenis), nomor: 'UJI-CETAK' });
      };
      document.getElementById('pr-save').onclick = async function () {
        const res = await window.Api.call('printer.simpan', { metode: document.getElementById('pr-met').value, lebar: Number(document.getElementById('pr-leb').value) });
        UI.toast(res.message, res.success ? 'success' : 'error');
      };
    }
    paint();
  }

  return {
    renderBilling: renderBilling, verifyPay: verifyPay, cancelBill: cancelBill, delDisc: delDisc,
    cetakKwitansi: cetakKwitansi, cetakStrukDenda: cetakStrukDenda,
    renderNotifCrm: renderNotifCrm, toggleOptOut: toggleOptOut,
    renderDocEngine: renderDocEngine, openApproveDoc: openApproveDoc, downloadDocPdf: downloadDocPdf, retractDoc: retractDoc,
    renderStrukEditor: renderStrukEditor
  };
})();
