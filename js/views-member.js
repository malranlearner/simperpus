/**
 * ============================================================================
 * SIMPerpus — Portal Area Anggota (Member Dashboard)
 * File: js/views-member.js
 * Fitur: Ringkasan Pinjaman, Perpanjangan Mandiri, Reservasi, Unduhan E-Book,
 *        Tagihan Denda (1 Bukti Banyak Tagihan + Kwitansi PDF HMAC), & Kartu Digital.
 * ============================================================================
 */
window.ViewsMember = (function () {
  const UI = window.UI;
  const Icons = window.Icons;
  let currentTab = 'dashboard';

  function render(root, subTab) {
    currentTab = subTab || 'dashboard';
    const data = window.AppState.member;
    if (!data) {
      root.innerHTML = '<div class="boot-splash"><div class="boot-spinner"></div><p>Memuat Area Anggota...</p></div>';
      return;
    }

    const p = data.profile || {};
    const activeLoans = (data.loans || []).filter(function (l) { return l.status_transaksi !== 'Kembali'; });
    const bills = (data.billing && data.billing.bills) || [];
    const unpaidBills = bills.filter(function (b) { return b.Status === 'Belum Bayar' || b.Status === 'Terlambat'; });
    const totalUnpaid = unpaidBills.reduce(function (s, b) { return s + Number(b.Jumlah || 0); }, 0);

    const navItems = [
      { id: 'dashboard', icon: 'grid', label: 'Dashboard' },
      { id: 'loans', icon: 'book', label: 'Pinjaman & Riwayat', count: activeLoans.length },
      { id: 'reservations', icon: 'bookmark', label: 'Reservasi', count: (data.reservations || []).filter(function (r) { return r.status_reservasi !== 'Selesai' && r.status_reservasi !== 'Dibatalkan'; }).length },
      { id: 'ebooks', icon: 'download', label: 'Unduhan E-Book' },
      { id: 'fines', icon: 'wallet', label: 'Tagihan & Denda', count: unpaidBills.length },
      { id: 'profile', icon: 'card', label: 'Profil & Kartu' }
    ];

    root.innerHTML = '<div class="member-shell">' +
      '<div class="sidebar-backdrop ' + (window.AppState.sidebarOpen ? 'open' : '') + '" onclick="window.AppState.sidebarOpen=false;ViewsMember.render(document.getElementById(\'app\'), \'' + currentTab + '\')"></div>' +
      '<aside class="member-sidebar ' + (window.AppState.sidebarOpen ? 'open' : '') + '">' +
        '<div class="brand-mark" style="margin-bottom:24px;padding:4px 8px" onclick="UI.go(\'#/opac\')">' +
          '<span class="brand-icon">' + Icons.get('books', 18) + '</span><span>SIMPerpus</span>' +
        '</div>' +
        '<div style="flex:1">' +
          navItems.map(function (it) {
            return '<button type="button" class="sidebar-item ' + (currentTab === it.id ? 'active' : '') + '" onclick="window.AppState.sidebarOpen=false;UI.go(\'#/member/' + it.id + '\')">' +
              Icons.get(it.icon, 18) + '<span>' + it.label + '</span>' +
              (it.count ? '<span class="nav-pill ' + (it.id === 'fines' ? '' : 'info') + '">' + it.count + '</span>' : '') +
            '</button>';
          }).join('') +
        '</div>' +
        '<div style="border-top:1px solid var(--border-color);padding-top:12px;display:flex;flex-direction:column;gap:6px">' +
          '<button type="button" class="sidebar-item" onclick="UI.go(\'#/opac\')">' + Icons.get('arrowLeft', 17) + '<span>Kembali ke OPAC</span></button>' +
          '<button type="button" class="sidebar-item" style="color:var(--red-dark)" onclick="App.logout()">' + Icons.get('logout', 17) + '<span>Keluar</span></button>' +
        '</div>' +
      '</aside>' +

      '<div class="member-main">' +
        '<header class="member-topbar">' +
          '<div style="display:flex;align-items:center;gap:10px">' +
            '<button type="button" class="btn-icon mobile-only" onclick="window.AppState.sidebarOpen=true;ViewsMember.render(document.getElementById(\'app\'), \'' + currentTab + '\')">' + Icons.get('menu', 19) + '</button>' +
            '<h2 style="font-size:18px">Portal Anggota — ' + UI.esc(p.nama_lengkap || 'Pemustaka') + '</h2>' +
          '</div>' +
          '<div style="display:flex;align-items:center;gap:10px">' +
            '<button type="button" class="btn btn-secondary btn-sm desktop-only" onclick="UI.go(\'#/katalog\')">' + Icons.get('search', 15) + ' Cari Buku</button>' +
            '<button type="button" class="btn-icon" onclick="UI.toggleTheme();App.renderRoute()">' + Icons.get(window.AppState.theme === 'dark' ? 'sun' : 'moon', 17) + '</button>' +
            '<span class="badge badge-cyan mono">' + UI.esc(p.id_anggota || '') + '</span>' +
          '</div>' +
        '</header>' +
        '<main class="member-content" id="member-tab-body"></main>' +
      '</div>' +
    '</div>';

    const body = document.getElementById('member-tab-body');
    if (currentTab === 'dashboard') paintDashboard(body, data, activeLoans, unpaidBills, totalUnpaid);
    else if (currentTab === 'loans') paintLoans(body, data.loans || []);
    else if (currentTab === 'reservations') paintReservations(body, data.reservations || []);
    else if (currentTab === 'ebooks') paintEbooks(body, data.downloads || []);
    else if (currentTab === 'fines') paintFines(body, bills);
    else paintProfile(body, p);
  }

  function paintDashboard(body, data, activeLoans, unpaidBills, totalUnpaid) {
    const p = data.profile || {};
    const maks = Number(p.maks_pinjaman || 5);
    const pct = Math.min(100, Math.round((activeLoans.length / maks) * 100));
    const today = new Date().toISOString().slice(0, 10);
    const dueSoon = activeLoans.filter(function (l) {
      const diff = Math.round((new Date(String(l.tanggal_jatuh_tempo).slice(0, 10)) - new Date(today)) / 86400000);
      return diff <= 3;
    }).length;

    body.innerHTML =
      '<div class="grid-4" style="margin-bottom:24px">' +
        '<div class="kpi-card"><div class="kpi-top"><span class="kpi-label">PINJAMAN AKTIF</span><span class="kpi-icon" style="background:var(--sky-surface);color:var(--sky-primary)">' + Icons.get('book', 19) + '</span></div>' +
          '<div class="kpi-val tabular">' + activeLoans.length + ' <span style="font-size:15px;color:var(--text-muted)">/ ' + maks + '</span></div>' +
          '<div class="progress-track"><div class="progress-fill" style="width:' + pct + '%;background:var(--sky-primary)"></div></div>' +
          '<div style="font-size:12px;color:var(--text-secondary)">Sisa kuota ' + Math.max(0, maks - activeLoans.length) + ' buku</div></div>' +

        '<div class="kpi-card"><div class="kpi-top"><span class="kpi-label">SEGERA JATUH TEMPO</span><span class="kpi-icon" style="background:var(--amber-bg);color:var(--amber-text)">' + Icons.get('clock', 19) + '</span></div>' +
          '<div class="kpi-val tabular">' + dueSoon + ' <span style="font-size:15px;color:var(--text-muted)">buku</span></div>' +
          '<div>' + (dueSoon > 0 ? '<span class="badge badge-amber">Perlu perhatian</span>' : '<span class="badge badge-green">Semua aman</span>') + '</div></div>' +

        '<div class="kpi-card" style="cursor:pointer" onclick="UI.go(\'#/member/fines\')"><div class="kpi-top"><span class="kpi-label">TAGIHAN DENDA AKTIF</span><span class="kpi-icon" style="background:' + (totalUnpaid > 0 ? 'var(--red-bg)' : 'var(--green-bg)') + ';color:' + (totalUnpaid > 0 ? 'var(--red-text)' : 'var(--green-text)') + '">' + Icons.get('wallet', 19) + '</span></div>' +
          '<div class="kpi-val tabular">' + UI.fmtRp(totalUnpaid) + '</div>' +
          '<div style="font-size:12px;color:var(--text-secondary)">' + (unpaidBills.length ? (unpaidBills.length + ' tagihan belum dibayar →') : 'Bebas tunggakan denda ✓') + '</div></div>' +

        '<div class="kpi-card"><div class="kpi-top"><span class="kpi-label">E-BOOK DIUNDUH</span><span class="kpi-icon" style="background:var(--cyan-bg);color:var(--cyan-text)">' + Icons.get('download', 19) + '</span></div>' +
          '<div class="kpi-val tabular">' + (data.downloads || []).length + '</div>' +
          '<div style="font-size:12px;color:var(--text-secondary)">Akses repositori digital 24/7</div></div>' +
      '</div>' +

      // Tabel Pinjaman Aktif
      '<div class="card card-flush" style="margin-bottom:24px">' +
        '<div style="padding:18px 20px;border-bottom:1px solid var(--border-color);display:flex;justify-content:space-between;align-items:center">' +
          '<div><h3 style="font-size:16px">Buku Sedang Dipinjam</h3><p class="card-sub">Ajukan perpanjangan mandiri sebelum batas jatuh tempo.</p></div>' +
          '<span class="badge badge-blue">' + activeLoans.length + ' Aktif</span>' +
        '</div>' +
        '<div class="table-wrap"><table class="table"><thead><tr><th>Koleksi</th><th>Tgl Pinjam</th><th>Jatuh Tempo</th><th>Perpanjangan</th><th>Aksi</th></tr></thead><tbody>' +
          (activeLoans.length ? activeLoans.map(function (l) {
            const overdue = String(l.tanggal_jatuh_tempo).slice(0, 10) < today;
            return '<tr><td><strong>' + UI.esc(l.judul) + '</strong><div class="mono" style="font-size:12px;color:var(--text-secondary)">' + UI.esc(l.kode_eksemplar) + '</div></td>' +
              '<td class="tabular">' + UI.fmtDate(l.tanggal_pinjam) + '</td>' +
              '<td class="tabular"><span class="badge ' + (overdue ? 'badge-red' : 'badge-blue') + '">' + UI.fmtDate(l.tanggal_jatuh_tempo) + (overdue ? ' (Terlambat)' : '') + '</span></td>' +
              '<td class="tabular">' + (l.jumlah_perpanjangan || 0) + 'x</td>' +
              '<td><button type="button" class="btn btn-soft btn-xs" onclick="ViewsMember.renew(\'' + UI.esc(l.id_transaksi) + '\')">' + Icons.get('refresh', 13) + ' Perpanjang</button></td></tr>';
          }).join('') : '<tr><td colspan="5" style="text-align:center;color:var(--text-secondary);padding:28px">Tidak ada pinjaman aktif. <a href="#/katalog">Jelajahi katalog sekarang →</a></td></tr>') +
        '</tbody></table></div>' +
      '</div>' +

      // Split Reservasi & E-Book
      '<div class="grid-2">' +
        '<div class="card"><div class="card-head"><div class="card-title">' + Icons.get('bookmark', 17) + ' Reservasi Aktif</div><a href="#/member/reservations" style="font-size:13px">Lihat semua</a></div>' +
          ((data.reservations || []).slice(0, 3).map(function (r) {
            return '<div style="display:flex;justify-content:space-between;align-items:center;padding:10px 12px;background:var(--bg-subtle);border-radius:10px;margin-bottom:8px">' +
              '<div><div style="font-weight:600">' + UI.esc(r.judul) + '</div><div style="font-size:12px;color:var(--text-secondary)">Batas ambil: ' + UI.fmtDate(r.batas_ambil) + '</div></div>' +
              UI.badgeStatus(r.status_reservasi) + '</div>';
          }).join('') || '<p style="color:var(--text-secondary);margin:0">Belum ada reservasi buku.</p>') +
        '</div>' +
        '<div class="card"><div class="card-head"><div class="card-title">' + Icons.get('download', 17) + ' Unduhan E-Book Terbaru</div><a href="#/member/ebooks" style="font-size:13px">Lihat semua</a></div>' +
          ((data.downloads || []).slice(0, 3).map(function (d) {
            return '<div style="display:flex;justify-content:space-between;align-items:center;padding:10px 12px;background:var(--bg-subtle);border-radius:10px;margin-bottom:8px">' +
              '<div style="min-width:0"><div style="font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">' + UI.esc(d.judul) + '</div><div style="font-size:12px;color:var(--text-secondary)">' + UI.fmtDate(d.waktu_unduh) + '</div></div>' +
              '<button type="button" class="btn btn-soft btn-xs" onclick="ViewsMember.download(\'' + UI.esc(d.id_biblio) + '\')">PDF</button></div>';
          }).join('') || '<p style="color:var(--text-secondary);margin:0">Belum ada riwayat unduhan e-book.</p>') +
        '</div>' +
      '</div>';
  }

  function paintLoans(body, loans) {
    body.innerHTML = '<div class="card card-flush">' +
      '<div style="padding:18px 20px;border-bottom:1px solid var(--border-color)"><h3 style="font-size:17px">Seluruh Riwayat Peminjaman (' + loans.length + ')</h3></div>' +
      '<div class="table-wrap"><table class="table"><thead><tr><th>No Trx</th><th>Judul & Kode</th><th>Pinjam</th><th>Jatuh Tempo</th><th>Kembali</th><th>Status</th><th>Denda</th></tr></thead><tbody>' +
        loans.map(function (l) {
          return '<tr><td class="mono">' + UI.esc(l.id_transaksi) + '</td><td><strong>' + UI.esc(l.judul) + '</strong><div class="mono" style="font-size:11.5px;color:var(--text-secondary)">' + UI.esc(l.kode_eksemplar) + '</div></td>' +
            '<td class="tabular">' + UI.fmtDate(l.tanggal_pinjam) + '</td><td class="tabular">' + UI.fmtDate(l.tanggal_jatuh_tempo) + '</td><td class="tabular">' + UI.fmtDate(l.tanggal_kembali) + '</td>' +
            '<td>' + UI.badgeStatus(l.status_transaksi) + '</td><td class="tabular">' + (l.total_denda > 0 ? UI.fmtRp(l.total_denda) : '-') + '</td></tr>';
        }).join('') +
      '</tbody></table></div></div>';
  }

  function paintReservations(body, list) {
    body.innerHTML = '<div class="card card-flush">' +
      '<div style="padding:18px 20px;border-bottom:1px solid var(--border-color);display:flex;justify-content:space-between;align-items:center"><h3 style="font-size:17px">Daftar Reservasi Koleksi</h3><button class="btn btn-primary btn-sm" onclick="UI.go(\'#/katalog\')">+ Reservasi Buku Baru</button></div>' +
      '<div class="table-wrap"><table class="table"><thead><tr><th>ID</th><th>Judul Koleksi</th><th>Tgl Reservasi</th><th>Batas Ambil</th><th>Status</th><th>Aksi</th></tr></thead><tbody>' +
        (list.length ? list.map(function (r) {
          return '<tr><td class="mono">' + UI.esc(r.id_reservasi) + '</td><td><strong>' + UI.esc(r.judul) + '</strong></td><td>' + UI.fmtDate(r.tanggal_reservasi) + '</td><td>' + UI.fmtDate(r.batas_ambil) + '</td><td>' + UI.badgeStatus(r.status_reservasi) + '</td>' +
            '<td>' + (r.status_reservasi === 'Menunggu' ? '<button class="btn btn-danger-soft btn-xs" onclick="ViewsMember.cancelRes(\'' + UI.esc(r.id_reservasi) + '\')">Batalkan</button>' : '-') + '</td></tr>';
        }).join('') : '<tr><td colspan="6" style="text-align:center;padding:28px;color:var(--text-secondary)">Belum ada data reservasi.</td></tr>') +
      '</tbody></table></div></div>';
  }

  function paintEbooks(body, list) {
    body.innerHTML = '<div class="card card-flush">' +
      '<div style="padding:18px 20px;border-bottom:1px solid var(--border-color)"><h3 style="font-size:17px">Riwayat Unduhan E-Book</h3></div>' +
      '<div class="table-wrap"><table class="table"><thead><tr><th>Judul E-Book</th><th>Waktu Unduh</th><th>Aksi</th></tr></thead><tbody>' +
        (list.length ? list.map(function (d) {
          return '<tr><td><strong>' + UI.esc(d.judul) + '</strong></td><td>' + UI.fmtDate(d.waktu_unduh) + '</td><td><button class="btn btn-soft btn-xs" onclick="ViewsMember.download(\'' + UI.esc(d.id_biblio) + '\')">' + Icons.get('download', 14) + ' Unduh Ulang</button></td></tr>';
        }).join('') : '<tr><td colspan="3" style="text-align:center;padding:28px;color:var(--text-secondary)">Belum ada e-book diunduh.</td></tr>') +
      '</tbody></table></div></div>';
  }

  /**
   * Integrasi /gas-tagihan-pembayaran sisi Anggota:
   * Centang 1 atau banyak tagihan denda -> Unggah 1 Bukti Transfer (GrupBayar) -> Cetak Kwitansi PDF HMAC!
   */
  function paintFines(body, bills) {
    const unpaid = bills.filter(function (b) { return b.Status === 'Belum Bayar' || b.Status === 'Terlambat'; });
    body.innerHTML = '<div class="card card-flush" style="margin-bottom:20px">' +
      '<div style="padding:18px 20px;border-bottom:1px solid var(--border-color);display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px">' +
        '<div><h3 style="font-size:17px">Tagihan Denda & Pembayaran</h3><p class="card-sub">Anda dapat mencentang beberapa tagihan sekaligus dan melunasinya dengan 1 bukti transfer.</p></div>' +
        (unpaid.length ? '<button type="button" class="btn btn-primary btn-sm" id="btn-pay-selected">' + Icons.get('upload', 15) + ' Bayar Tagihan Terpilih (<span id="sel-cnt">0</span>)</button>' : '') +
      '</div>' +
      '<div class="table-wrap"><table class="table"><thead><tr><th style="width:36px"><input type="checkbox" id="chk-all-bills"/></th><th>Nama Tagihan</th><th>Jatuh Tempo</th><th>Nominal</th><th>Status</th><th>Kwitansi</th></tr></thead><tbody>' +
        (bills.length ? bills.map(function (b) {
          const canPay = b.Status === 'Belum Bayar' || b.Status === 'Terlambat';
          return '<tr><td>' + (canPay ? '<input type="checkbox" class="bill-chk" value="' + UI.esc(b.TagihanID) + '" data-amt="' + Number(b.Jumlah || 0) + '"/>' : '') + '</td>' +
            '<td><strong>' + UI.esc(b.NamaTagihan) + '</strong><div class="mono" style="font-size:11.5px;color:var(--text-secondary)">' + UI.esc(b.KodeTagihan) + (b.Potongan > 0 ? (' • Potongan ' + UI.fmtRp(b.Potongan)) : '') + '</div></td>' +
            '<td class="tabular">' + UI.fmtDate(b.JatuhTempo) + '</td>' +
            '<td class="tabular" style="font-weight:700">' + UI.fmtRp(b.Jumlah) + '</td>' +
            '<td>' + UI.badgeStatus(b.Status) + '</td>' +
            '<td>' + (b.NoKwitansi ? '<button type="button" class="btn btn-soft btn-xs" onclick="ViewsMember.downloadKwitansi(\'' + UI.esc(b.NoKwitansi) + '\')">' + Icons.get('fileText', 13) + ' PDF ' + UI.esc(b.NoKwitansi) + '</button>' : '-') + '</td></tr>';
        }).join('') : '<tr><td colspan="6" style="text-align:center;padding:30px;color:var(--text-secondary)">Tidak ada tagihan atau denda.</td></tr>') +
      '</tbody></table></div></div>';

    const chkAll = document.getElementById('chk-all-bills');
    function updateCnt() {
      const chks = Array.from(document.querySelectorAll('.bill-chk:checked'));
      const el = document.getElementById('sel-cnt');
      if (el) el.textContent = chks.length;
    }
    if (chkAll) {
      chkAll.onchange = function () {
        document.querySelectorAll('.bill-chk').forEach(function (c) { c.checked = chkAll.checked; });
        updateCnt();
      };
      document.querySelectorAll('.bill-chk').forEach(function (c) { c.onchange = updateCnt; });
    }
    const payBtn = document.getElementById('btn-pay-selected');
    if (payBtn) {
      payBtn.onclick = function () {
        const chks = Array.from(document.querySelectorAll('.bill-chk:checked'));
        if (!chks.length) { UI.toast('Centang minimal 1 tagihan yang ingin dibayar.', 'warning'); return; }
        const ids = chks.map(function (c) { return c.value; });
        const total = chks.reduce(function (s, c) { return s + Number(c.dataset.amt || 0); }, 0);
        openSubmitProofModal(ids, total);
      };
    }
  }

  function openSubmitProofModal(tagihanIds, total) {
    const html = '<form id="proof-form">' +
      '<div style="background:var(--sky-surface);border:1px solid var(--sky-border);padding:12px 14px;border-radius:12px;margin-bottom:14px">' +
        '<div>Melunasi <strong>' + tagihanIds.length + ' tagihan</strong> dengan 1 bukti transfer (GrupBayar).</div>' +
        '<div style="font-size:18px;font-weight:800;margin-top:4px">Total: ' + UI.fmtRp(total) + '</div>' +
      '</div>' +
      '<div class="grid-2">' +
        '<div class="field"><label>Metode Pembayaran</label><select id="pf-metode" class="select"><option>Transfer Bank</option><option>QRIS</option><option>E-Wallet (GoPay/OVO/DANA)</option></select></div>' +
        '<div class="field"><label>Nominal Ditransfer (Rp)</label><input id="pf-amt" type="number" class="input" value="' + total + '" required /></div>' +
      '</div>' +
      '<div class="field"><label>Nomor Referensi / Catatan</label><input id="pf-ref" class="input" placeholder="Contoh: TRF-982716" /></div>' +
      '<div class="field"><label>Unggah Foto Bukti Transfer (JPG/PNG)</label><input id="pf-file" type="file" accept="image/*" class="input" style="padding:7px" /></div>' +
      '<button type="submit" class="btn btn-primary btn-block">Kirim Bukti Pembayaran</button>' +
    '</form>';
    UI.openModal('Unggah Bukti Pembayaran Denda', html);
    document.getElementById('proof-form').onsubmit = async function (e) {
      e.preventDefault();
      const fileInp = document.getElementById('pf-file');
      let b64 = '', fname = '';
      if (fileInp.files && fileInp.files[0]) {
        b64 = await UI.readFileAsBase64(fileInp.files[0]);
        fname = fileInp.files[0].name;
      }
      const res = await window.Api.call('billing.submitProof', {
        tagihanIds: tagihanIds,
        metode: document.getElementById('pf-metode').value,
        jumlahBayar: Number(document.getElementById('pf-amt').value),
        noReferensi: document.getElementById('pf-ref').value.trim(),
        buktiBase64: b64,
        buktiName: fname
      });
      if (res.success) {
        UI.closeModal();
        UI.toast(res.message, 'success');
        await App.refreshMember();
      } else UI.toast(res.message || 'Gagal mengirim bukti', 'error');
    };
  }

  function paintProfile(body, p) {
    body.innerHTML = '<div class="grid-split">' +
      '<div class="card"><h3 style="margin-bottom:14px">Biodata Anggota</h3>' +
        '<div style="display:flex;flex-direction:column;gap:10px;font-size:14px">' +
          rowMeta('ID Anggota', p.id_anggota) + rowMeta('Nama Lengkap', p.nama_lengkap) +
          rowMeta('Tipe Keanggotaan', p.tipe_anggota) + rowMeta('Email', p.email) +
          rowMeta('No. WhatsApp', p.no_telepon) + rowMeta('Instansi', p.instansi) +
          rowMeta('Masa Berlaku s/d', UI.fmtDate(p.tanggal_kadaluarsa)) +
        '</div></div>' +
      '<div class="card" style="display:flex;flex-direction:column;align-items:center">' +
        '<h3 style="margin-bottom:16px">Kartu Anggota Digital</h3>' +
        '<div class="id-card-preview">' +
          '<div class="id-card-head"><strong>SIMPerpus</strong><span style="font-size:11px;opacity:0.9">KARTU ANGGOTA</span></div>' +
          '<div class="id-card-body">' +
            '<div class="id-card-photo" style="display:grid;place-items:center;font-weight:800;font-size:22px;color:#0284C7">' + UI.esc((p.nama_lengkap || 'A').charAt(0)) + '</div>' +
            '<div><div style="font-weight:800;font-size:15px">' + UI.esc(p.nama_lengkap) + '</div>' +
            '<div class="mono" style="color:#0284C7;font-weight:700">' + UI.esc(p.id_anggota) + '</div>' +
            '<div style="font-size:12px;color:#64748B;margin-top:4px">' + UI.esc(p.tipe_anggota) + ' • Exp ' + UI.fmtDate(p.tanggal_kadaluarsa) + '</div></div>' +
          '</div>' +
          '<div style="padding:8px 16px 14px;text-align:center;border-top:1px dashed #E2E8F0"><svg id="member-card-barcode" style="max-width:100%;height:42px"></svg></div>' +
        '</div>' +
      '</div></div>';

    if (typeof window.JsBarcode === 'function' && p.id_anggota) {
      try { window.JsBarcode('#member-card-barcode', p.id_anggota, { format: 'CODE128', height: 34, width: 1.5, fontSize: 11, margin: 2 }); } catch (e) {}
    }
  }

  function rowMeta(k, v) {
    return '<div style="display:flex;justify-content:space-between;padding-bottom:8px;border-bottom:1px solid var(--border-color)"><span style="color:var(--text-secondary)">' + k + '</span><strong>' + UI.esc(v || '-') + '</strong></div>';
  }

  async function renew(trxId) {
    const r = await window.Api.call('circulation.renew', { id_transaksi: trxId });
    UI.toast(r.message || (r.success ? 'Diperpanjang!' : 'Gagal'), r.success ? 'success' : 'error');
    if (r.success) await App.refreshMember();
  }

  async function cancelRes(id) {
    const r = await window.Api.call('circulation.updRes', { id_reservasi: id, status_reservasi: 'Dibatalkan' });
    UI.toast(r.message, r.success ? 'success' : 'error');
    if (r.success) await App.refreshMember();
  }

  async function download(idBiblio) {
    const r = await window.Api.call('opac.downloadEbook', { id_biblio: idBiblio });
    if (r.success && r.data) { UI.toast('Membuka e-book PDF...', 'success'); window.open(r.data.url, '_blank'); }
    else UI.toast(r.message || 'Gagal', 'error');
  }

  async function downloadKwitansi(noKw) {
    const r = await window.Api.call('billing.receipt', { noKwitansi: noKw });
    if (r.success && r.data) window.PdfGen.generateKwitansiPdf(r.data);
    else UI.toast(r.message || 'Kwitansi tidak tersedia', 'error');
  }

  return { render: render, renew: renew, cancelRes: cancelRes, download: download, downloadKwitansi: downloadKwitansi };
})();
