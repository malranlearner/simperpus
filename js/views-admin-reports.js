/**
 * ============================================================================
 * SIMPerpus — Modul 5: Hub 21 Laporan & Statistik Analitik
 * File: js/views-admin-reports.js
 * Fitur: Seluruh 21 jenis laporan PRD, panel filter dinamis, pratinjau grafik
 *        Chart.js interaktif (Doughnut, Line, Bar, Horizontal Bar, Grouped Column),
 *        Export Spreadsheet, & Export PDF.
 * ============================================================================
 */
window.ViewsAdminReports = (function () {
  const UI = window.UI;
  const Icons = window.Icons;
  let activeChart = null;
  let activeReportId = 'R20';
  let viewMode = 'both'; // 'both' | 'table'
  let filters = { from: '2023-01-01', to: '2026-12-31', ddc: '', memberType: '', collectionType: '', keyword: '' };

  const REPORT_GROUPS = [
    {
      group: 'KOLEKSI (7)',
      items: [
        ['R01', '1. Statistik Koleksi'],
        ['R04', '4. Rekap Klasifikasi DDC'],
        ['R05', '5. Daftar Judul'],
        ['R06', '6. Daftar Judul Eksemplar'],
        ['R07', '7. Penggunaan Koleksi'],
        ['R20', '20. Perolehan Pertahun (DDC)'],
        ['R21', '21. Unduhan E-Book']
      ]
    },
    {
      group: 'SIRKULASI (5)',
      items: [
        ['R02', '2. Laporan Peminjaman'],
        ['R08', '8. Peminjaman per DDC'],
        ['R11', '11. Sejarah Peminjaman'],
        ['R12', '12. Peringatan Jatuh Tempo'],
        ['R13', '13. Daftar Keterlambatan']
      ]
    },
    {
      group: 'ANGGOTA & PENGUNJUNG (6)',
      items: [
        ['R03', '3. Laporan Anggota'],
        ['R09', '9. Daftar Anggota'],
        ['R10', '10. Peminjaman Anggota'],
        ['R15', '15. Statistik Pengunjung'],
        ['R16', '16. Pengunjung Perhari'],
        ['R17', '17. Daftar Pengunjung']
      ]
    },
    {
      group: 'DENDA & STAF (3)',
      items: [
        ['R18', '18. Laporan Denda'],
        ['R19', '19. Daftar Denda Anggota'],
        ['R14', '14. Aktivitas Staf']
      ]
    }
  ];

  async function render(root) {
    const menuHtml = REPORT_GROUPS.map(function (g) {
      return '<div class="nav-group-label" style="padding-top:10px">' + g.group + '</div>' +
        g.items.map(function (it) {
          const act = activeReportId === it[0];
          return '<button type="button" class="sidebar-item ' + (act ? 'active' : '') + '" style="padding:7px 10px;font-size:12.5px" data-rep="' + it[0] + '">' + it[1] + '</button>';
        }).join('');
    }).join('');

    const html = '<div class="grid-reports">' +
      '<aside class="card card-compact" style="max-height:calc(100vh - 110px);overflow-y:auto">' +
        '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px"><strong>21 Laporan</strong><span class="badge badge-purple">Hub</span></div>' +
        menuHtml +
      '</aside>' +
      '<div id="rep-viewer"><div class="skeleton" style="height:420px"></div></div>' +
    '</div>';

    window.ViewsAdminCore.renderShell(root, '/admin/laporan', '21 Laporan & Analitik', html);
    document.querySelectorAll('[data-rep]').forEach(function (b) {
      b.onclick = function () { activeReportId = b.dataset.rep; render(root); };
    });

    await loadAndPaintReport();
  }

  async function loadAndPaintReport() {
    const viewer = document.getElementById('rep-viewer');
    if (!viewer) return;
    const res = await window.Api.call('reports.run', { reportId: activeReportId, filters: filters });
    if (!res || !res.success) {
      viewer.innerHTML = '<div class="card empty-state"><p>Gagal memuat laporan.</p></div>';
      return;
    }
    const rep = res.data;
    const hasChart = Array.isArray(rep.labels) && rep.labels.length > 0 && Array.isArray(rep.datasets) && rep.datasets.length > 0;

    viewer.innerHTML =
      '<div class="card" style="margin-bottom:18px">' +
        '<div class="card-head" style="margin-bottom:14px">' +
          '<div><span class="badge badge-purple">ANALITIK SIMPERPUS</span><h2 style="font-size:21px;margin-top:4px">' + UI.esc(rep.title) + '</h2></div>' +
          '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
            (hasChart ? '<div class="tabs"><button type="button" class="tab-btn ' + (viewMode === 'both' ? 'active' : '') + '" id="rm-both">Grafik & Tabel</button><button type="button" class="tab-btn ' + (viewMode === 'table' ? 'active' : '') + '" id="rm-tbl">Tabel Saja</button></div>' : '') +
            '<button type="button" class="btn btn-success btn-sm" id="rep-exp-ss">' + Icons.get('download', 14) + ' Export Spreadsheet</button>' +
            '<button type="button" class="btn btn-danger-soft btn-sm" id="rep-exp-pdf">' + Icons.get('fileText', 14) + ' Export PDF</button>' +
          '</div>' +
        '</div>' +
        '<form id="rep-filter-form" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px;background:var(--bg-subtle);padding:12px;border-radius:12px">' +
          '<input id="rf-from" type="date" class="input input-sm" value="' + UI.esc(filters.from) + '" title="Dari Tanggal"/>' +
          '<input id="rf-to" type="date" class="input input-sm" value="' + UI.esc(filters.to) + '" title="Sampai Tanggal"/>' +
          '<select id="rf-ddc" class="select select-sm"><option value="">Semua DDC</option>' +
            ['000','100','200','300','400','500','600','700','800','900'].map(function (c) { return '<option value="' + c + '"' + (filters.ddc === c ? ' selected' : '') + '>DDC ' + c + '</option>'; }).join('') +
          '</select>' +
          '<input id="rf-kw" class="input input-sm" placeholder="Kata kunci..." value="' + UI.esc(filters.keyword) + '"/>' +
          '<button type="submit" class="btn btn-primary btn-sm">Terapkan Filter</button>' +
        '</form>' +
      '</div>' +

      (hasChart && viewMode === 'both'
        ? '<div class="card" style="margin-bottom:18px"><div style="height:290px;position:relative"><canvas id="rep-chart-canvas"></canvas></div></div>'
        : '') +

      '<div class="card card-flush">' +
        '<div style="padding:14px 18px;border-bottom:1px solid var(--border-color);display:flex;justify-content:space-between;font-size:13px">' +
          '<strong>Tabel Data (' + (rep.rows || []).length + ' baris)</strong>' +
          '<span style="color:var(--text-secondary)">Diperbarui: ' + new Date(rep.generatedAt).toLocaleTimeString('id-ID') + '</span>' +
        '</div>' +
        '<div class="table-wrap"><table class="table"><thead><tr>' +
          (rep.columns || []).map(function (c) { return '<th>' + UI.esc(c) + '</th>'; }).join('') +
        '</tr></thead><tbody>' +
          ((rep.rows || []).length ? rep.rows.map(function (row) {
            return '<tr>' + row.map(function (cell) { return '<td class="tabular">' + UI.esc(cell) + '</td>'; }).join('') + '</tr>';
          }).join('') : '<tr><td colspan="' + Math.max(1, (rep.columns || []).length) + '" style="text-align:center;padding:28px;color:var(--text-secondary)">Tidak ada data untuk filter terpilih.</td></tr>') +
        '</tbody></table></div>' +
      '</div>';

    // Chart.js render
    if (hasChart && viewMode === 'both' && typeof window.Chart === 'function') {
      const ctx = document.getElementById('rep-chart-canvas');
      if (ctx) {
        if (activeChart) activeChart.destroy();
        const palette = ['#635BFF', '#38BDF8', '#10B981', '#F59E0B', '#FF6B6B', '#8B5CF6'];
        const isHoriz = rep.chartType === 'horizontalBar';
        const cType = isHoriz ? 'bar' : (rep.chartType || 'bar');
        activeChart = new window.Chart(ctx, {
          type: cType,
          data: {
            labels: rep.labels,
            datasets: rep.datasets.map(function (ds, idx) {
              return {
                label: ds.label,
                data: ds.data,
                backgroundColor: cType === 'doughnut' ? palette : palette[idx % palette.length],
                borderColor: palette[idx % palette.length],
                borderRadius: cType === 'bar' ? 6 : 0,
                tension: 0.35,
                fill: cType === 'line'
              };
            })
          },
          options: {
            responsive: true,
            maintainAspectRatio: false,
            indexAxis: isHoriz ? 'y' : 'x',
            plugins: { legend: { position: 'top' } },
            scales: cType === 'doughnut' ? {} : { y: { beginAtZero: true } }
          }
        });
      }
    }

    const bBoth = document.getElementById('rm-both');
    const bTbl = document.getElementById('rm-tbl');
    if (bBoth) bBoth.onclick = function () { viewMode = 'both'; loadAndPaintReport(); };
    if (bTbl) bTbl.onclick = function () { viewMode = 'table'; loadAndPaintReport(); };

    document.getElementById('rep-filter-form').onsubmit = function (e) {
      e.preventDefault();
      filters.from = document.getElementById('rf-from').value;
      filters.to = document.getElementById('rf-to').value;
      filters.ddc = document.getElementById('rf-ddc').value;
      filters.keyword = document.getElementById('rf-kw').value.trim();
      loadAndPaintReport();
    };

    document.getElementById('rep-exp-ss').onclick = async function () {
      const r = await window.Api.call('reports.exportSheet', { reportId: activeReportId, filters: filters });
      if (r.success && r.data && r.data.url) {
        UI.toast('Spreadsheet laporan siap dibuka!', 'success');
        window.open(r.data.url, '_blank');
      } else {
        UI.downloadCsv('Laporan_' + rep.reportId + '.csv', rep.columns || [], rep.rows || []);
        UI.toast('CSV Spreadsheet laporan berhasil diunduh!', 'success');
      }
    };

    document.getElementById('rep-exp-pdf').onclick = function () {
      window.PdfGen.generateReportPdf(rep);
    };
  }

  return { render: render };
})();
