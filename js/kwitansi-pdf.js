/**
 * ============================================================================
 * SIMPerpus — Generator Kwitansi PDF & Surat Resmi PDF di Browser (jsPDF + QR HMAC)
 * File: js/kwitansi-pdf.js
 * Skills: /gas-tagihan-pembayaran (Prinsip 9: 0 Kuota Drive) & /gas-doc-engine
 * ============================================================================
 */
window.PdfGen = (function () {
  function qrToDataUrl(text) {
    if (typeof window.qrcode !== 'function' || !text) return '';
    try {
      const qr = window.qrcode(0, 'M');
      qr.addData(text);
      qr.make();
      const count = qr.getModuleCount();
      const scale = 4;
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = (count + 4) * scale;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.fillStyle = '#0F172A';
      for (let r = 0; r < count; r++) {
        for (let c = 0; c < count; c++) {
          if (qr.isDark(r, c)) ctx.fillRect((c + 2) * scale, (r + 2) * scale, scale, scale);
        }
      }
      return canvas.toDataURL('image/png');
    } catch (e) { return ''; }
  }

  /**
   * Cetak Kwitansi Pembayaran Denda PDF resmi lengkap QR verifikasi HMAC (0 kuota Drive)
   */
  function generateKwitansiPdf(rec) {
    if (!window.jspdf || !window.jspdf.jsPDF) {
      window.UI.toast('Pustaka jsPDF sedang dimuat, coba sesaat lagi.', 'warning');
      return;
    }
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a5' });

    // Header gradient bar
    doc.setFillColor(99, 91, 255);
    doc.rect(0, 0, 210, 26, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(15);
    doc.text((rec.institusi && rec.institusi.nama) || 'SIMPerpus Nusantara', 14, 12);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.text(((rec.institusi && rec.institusi.alamat) || '') + ' • ' + ((rec.institusi && rec.institusi.telepon) || ''), 14, 18);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(14);
    doc.text('KWITANSI PEMBAYARAN', 196, 12, { align: 'right' });
    doc.setFontSize(10);
    doc.text('No: ' + rec.noKwitansi, 196, 18, { align: 'right' });

    // Info Pemustaka
    doc.setTextColor(15, 23, 42);
    doc.setFontSize(10);
    doc.text('Telah terima dari : ' + ((rec.subjek && rec.subjek.nama) || '-') + ' (' + ((rec.subjek && rec.subjek.id) || '-') + ')', 14, 36);
    doc.text('Tanggal Bayar     : ' + window.UI.fmtDate(rec.tanggalBayar) + '   |   Metode: ' + (rec.metode || 'Tunai'), 14, 42);

    // Tabel Rincian
    doc.setFillColor(241, 245, 249);
    doc.rect(14, 48, 182, 8, 'F');
    doc.setFont('helvetica', 'bold');
    doc.text('Uraian Tagihan / Denda', 17, 53.5);
    doc.text('Jumlah', 192, 53.5, { align: 'right' });

    doc.setFont('helvetica', 'normal');
    let y = 62;
    (rec.items || []).forEach(function (it) {
      doc.text(String(it.nama || '').slice(0, 66), 17, y);
      doc.text(window.UI.fmtRp(it.jumlah), 192, y, { align: 'right' });
      y += 7;
    });

    doc.setDrawColor(203, 213, 225);
    doc.line(14, y, 196, y);
    y += 7;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.text('TOTAL DIBAYAR', 17, y);
    doc.setTextColor(16, 185, 129);
    doc.text(window.UI.fmtRp(rec.total), 192, y, { align: 'right' });

    doc.setTextColor(71, 85, 105);
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(9);
    doc.text('Terbilang: ' + window.UI.terbilang(rec.total).toUpperCase() + ' RUPIAH', 17, y + 7);

    // Stempel LUNAS & QR Verifikasi HMAC
    doc.setDrawColor(16, 185, 129);
    doc.setLineWidth(0.8);
    doc.roundedRect(14, 106, 46, 14, 2, 2);
    doc.setTextColor(16, 185, 129);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.text('LUNAS SAH', 37, 115, { align: 'center' });

    const qrUri = qrToDataUrl(rec.verifyUrl || rec.verifyToken);
    if (qrUri) {
      doc.addImage(qrUri, 'PNG', 166, 98, 28, 28);
      doc.setTextColor(100, 116, 139);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.text('Pindai QR untuk validasi', 180, 130, { align: 'center' });
    }

    doc.setTextColor(100, 116, 139);
    doc.setFontSize(8);
    doc.text('Dokumen sah diterbitkan elektronik oleh SIMPerpus. Kode: ' + (rec.verifyToken || rec.noKwitansi), 14, 136);
    doc.save('Kwitansi_' + rec.noKwitansi + '.pdf');
    window.UI.toast('Kwitansi PDF (' + rec.noKwitansi + ') berhasil diunduh!', 'success');
  }

  /**
   * Cetak Dokumen Resmi Surat Menyurat (Doc Engine) ber-QR & Hash SHA-256 ke PDF di Browser
   */
  function generateOfficialDocPdf(docObj, tplObj, pejabatObj) {
    if (!window.jspdf || !window.jspdf.jsPDF) {
      window.UI.toast('Pustaka jsPDF belum siap.', 'warning');
      return;
    }
    const { jsPDF } = window.jspdf;
    const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const s = (window.AppState.admin && window.AppState.admin.settings) || {};

    // Kop Surat
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(16);
    pdf.setTextColor(30, 27, 75);
    pdf.text((s.NAMA_PERPUSTAKAAN || 'SIMPERPUS NUSANTARA').toUpperCase(), 105, 22, { align: 'center' });
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(10);
    pdf.text(s.ALAMAT_PERPUSTAKAAN || 'Jl. Merdeka Pendidikan No. 45, Jakarta', 105, 28, { align: 'center' });
    pdf.setDrawColor(30, 27, 75);
    pdf.setLineWidth(0.8);
    pdf.line(20, 33, 190, 33);
    pdf.setLineWidth(0.3);
    pdf.line(20, 34.5, 190, 34.5);

    // Judul & Nomor Surat
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(13);
    pdf.text(((tplObj && tplObj.nama) || 'SURAT RESMI PERPUSTAKAAN').toUpperCase(), 105, 48, { align: 'center' });
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(10.5);
    pdf.text('Nomor: ' + (docObj.nomor || '(DRAF BELUM TERBIT)'), 105, 55, { align: 'center' });

    // Isi dinamis dari dataIsianObj
    let y = 70;
    pdf.setFontSize(11);
    pdf.text('Yang bertanda tangan di bawah ini menerangkan bahwa:', 22, y);
    y += 10;

    const isian = docObj.dataIsianObj || {};
    Object.keys(isian).forEach(function (k) {
      const lbl = k.replace(/_/g, ' ');
      pdf.setFont('helvetica', 'bold');
      pdf.text(lbl, 26, y);
      pdf.setFont('helvetica', 'normal');
      const lines = pdf.splitTextToSize(': ' + String(isian[k] || '-'), 112);
      pdf.text(lines, 76, y);
      y += Math.max(8, lines.length * 6);
    });

    y += 10;
    pdf.text('Demikian surat resmi ini diterbitkan secara elektronik dan dapat dipergunakan sebagaimana mestinya.', 22, y, { maxWidth: 166 });

    // Blok Tanda Tangan & QR Verifikasi HMAC
    const signY = Math.max(y + 24, 195);
    pdf.text('Diterbitkan pada: ' + window.UI.fmtDate(docObj.terbit || docObj.dibuat), 125, signY);
    pdf.setFont('helvetica', 'bold');
    pdf.text((pejabatObj && pejabatObj.jabatan) || 'Kepala Perpustakaan', 125, signY + 6);

    const verUrl = location.origin + location.pathname + '#verifikasi-doc=' + (docObj.kodeVerifikasi || docObj.id);
    const qrUri = qrToDataUrl(verUrl);
    if (qrUri) pdf.addImage(qrUri, 'PNG', 125, signY + 10, 26, 26);

    pdf.text(((pejabatObj && pejabatObj.nama) || 'Dr. Ratna Kusuma') + (pejabatObj && pejabatObj.gelar ? ', ' + pejabatObj.gelar : ''), 125, signY + 42);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(9.5);
    if (pejabatObj && pejabatObj.nip) pdf.text('NIP. ' + pejabatObj.nip, 125, signY + 47);

    // Footer Integritas Hash SHA-256
    pdf.setFontSize(8);
    pdf.setTextColor(100, 116, 139);
    pdf.text('Verifikasi QR: ' + (docObj.kodeVerifikasi || '-'), 20, 280);
    pdf.text('SHA-256 Integrity: ' + String(docObj.hashPdf || '-').slice(0, 48), 20, 285);

    pdf.save(((docObj.nomor || docObj.id).replace(/\//g, '-')) + '.pdf');
    window.UI.toast('PDF Dokumen Resmi ber-QR berhasil diunduh!', 'success');
  }

  /**
   * Ekspor Tabel Laporan 21-Report Hub ke PDF langsung di browser
   */
  function generateReportPdf(rep) {
    if (!window.jspdf || !window.jspdf.jsPDF) {
      window.UI.toast('Pustaka jsPDF belum siap.', 'warning');
      return;
    }
    const { jsPDF } = window.jspdf;
    const pdf = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(14);
    pdf.text('SIMPerpus — ' + rep.title, 14, 16);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(9);
    pdf.text('Dicetak pada: ' + new Date().toLocaleString('id-ID') + ' • Total baris: ' + (rep.rows || []).length, 14, 22);

    const cols = rep.columns || [];
    const colW = Math.floor(268 / Math.max(1, cols.length));
    let y = 32;
    pdf.setFillColor(99, 91, 255);
    pdf.rect(14, y - 5, 269, 8, 'F');
    pdf.setTextColor(255, 255, 255);
    pdf.setFont('helvetica', 'bold');
    cols.forEach(function (c, idx) { pdf.text(String(c).slice(0, 22), 16 + idx * colW, y); });

    pdf.setTextColor(15, 23, 42);
    pdf.setFont('helvetica', 'normal');
    y += 8;
    (rep.rows || []).slice(0, 60).forEach(function (row) {
      if (y > 190) { pdf.addPage(); y = 20; }
      row.forEach(function (cell, idx) { pdf.text(String(cell === undefined ? '' : cell).slice(0, 26), 16 + idx * colW, y); });
      y += 6.5;
    });
    pdf.save('Laporan_' + rep.reportId + '_' + new Date().toISOString().slice(0, 10) + '.pdf');
    window.UI.toast('Laporan PDF berhasil diunduh!', 'success');
  }

  return { generateKwitansiPdf: generateKwitansiPdf, generateOfficialDocPdf: generateOfficialDocPdf, generateReportPdf: generateReportPdf, qrToDataUrl: qrToDataUrl };
})();
