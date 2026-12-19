/**
 * ============================================================================
 * SIMPerpus — Turbo REST API Client, SWR Cache, & Full Preview Engine
 * File: js/api.js
 * Skills: /gas-pro-api + /gas-scale-turbo + /gas-instant-ux-pro
 * ============================================================================
 */
window.Api = (function () {
  const CACHE_NS = 'simperpus:v25:';
  const _inflight = {};
  let _writeEpoch = 0;
  let _batchQueue = [];
  let _batchTimer = null;

  // Telemetri Latensi (Prinsip 0 Instant UX Pro)
  const Perf = {
    history: [],
    record: function (action, total, server, cached) {
      const entry = {
        action: action,
        total: Math.round(total),
        server: Math.round(server || 0),
        net: Math.max(0, Math.round(total - (server || 0))),
        cached: !!cached,
        at: Date.now()
      };
      this.history.unshift(entry);
      if (this.history.length > 40) this.history.pop();
    }
  };

  function isLiveMode() {
    return typeof GAS_URL === 'string' && GAS_URL.indexOf('https://script.google.com/') === 0;
  }

  function getToken() {
    return sessionStorage.getItem('sp_token') || localStorage.getItem('sp_token') || '';
  }

  function makeReqId() {
    return 'req_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 8);
  }

  function simpleHash(obj) {
    const s = JSON.stringify(obj || '');
    let h = 5381;
    for (let i = 0; i < s.length; i++) h = ((h << 5) + h) ^ s.charCodeAt(i);
    return (h >>> 0).toString(36);
  }

  // --- Prinsip 2: SWR Local Store dengan TTL & Hash Diff ---
  const Store = {
    _key: function (k) {
      const uid = (window.AppState && window.AppState.user && window.AppState.user.id) || 'pub';
      return CACHE_NS + uid + ':' + k;
    },
    get: function (k) {
      try {
        const raw = localStorage.getItem(this._key(k));
        return raw ? JSON.parse(raw) : null;
      } catch (e) { return null; }
    },
    set: function (k, data, ttlSec) {
      try {
        const entry = { data: data, exp: Date.now() + (ttlSec || 60) * 1000, hash: simpleHash(data) };
        localStorage.setItem(this._key(k), JSON.stringify(entry));
        return entry;
      } catch (e) { return { data: data, hash: '' }; }
    },
    clearAll: function () {
      try {
        Object.keys(localStorage).forEach(function (k) {
          if (k.indexOf(CACHE_NS) === 0) localStorage.removeItem(k);
        });
      } catch (e) {}
    }
  };

  function isReadAction(action) {
    return /^(ping|opac\.boot|opac\.detail|opac\.guestLookup|member\.boot|admin\.boot|biblio\.list|biblio\.copyCatalog|circulation\.lookup|circulation\.overview|members\.list|reports\.run|system\.adminData|system\.secretsStatus|billing\.list|billing\.mine|billing\.eligible|billing\.pending|billing\.history|billing\.receipt|kwitansi\.verify|discount\.list|reminder\.preview|notif\.overview|crm\.list|doc\.overview|doc\.verify|struk\.list|struk\.semua|struk\.detail|struk\.verify|printer\.get|auth\.me)$/i.test(action);
  }

  async function fetchLiveOnce(action, data, reqId, isRead) {
    const ctrl = new AbortController();
    const timeoutMs = isRead ? 25000 : 90000; // Prinsip 8: Mobile Resilient Timeout
    const timer = setTimeout(function () { ctrl.abort(); }, timeoutMs);
    const t0 = performance.now();
    try {
      const res = await fetch(GAS_URL, {
        method: 'POST',
        redirect: 'follow',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' }, // WAJIB anti-CORS GAS!
        body: JSON.stringify({
          action: action,
          data: data || {},
          token: getToken(),
          reqId: reqId || ''
        }),
        signal: ctrl.signal
      });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const json = await res.json();
      Perf.record(action, performance.now() - t0, json.ms, json.cached);

      // Jika backend menandai ada antrean notifikasi baru (res.nq), pemicu drain ringan non-blocking
      if (json && json.nq && json.nq > 0 && action !== 'notif.drainNow') {
        setTimeout(function () { fetchLiveOnce('notif.drainNow', {}, '', true).catch(function () {}); }, 1200);
      }
      return json;
    } finally {
      clearTimeout(timer);
    }
  }

  async function callRaw(action, data, opts) {
    opts = opts || {};
    if (!isLiveMode()) {
      const t0 = performance.now();
      const res = await DemoEngine.handle(action, data || {});
      Perf.record(action, performance.now() - t0, 2, true);
      return res;
    }

    const isRead = isReadAction(action);
    const reqId = isRead ? '' : (opts.reqId || makeReqId());
    const maxRetry = isRead ? 3 : 2;
    let lastErr;
    for (let attempt = 1; attempt <= maxRetry; attempt++) {
      try {
        return await fetchLiveOnce(action, data, reqId, isRead);
      } catch (err) {
        lastErr = err;
        if (attempt < maxRetry) {
          await new Promise(function (r) { setTimeout(r, 500 * attempt); });
        }
      }
    }
    return { success: false, message: (lastErr && lastErr.name === 'AbortError') ? 'Koneksi timeout. Periksa jaringan Anda.' : ('Gagal menghubungi server: ' + (lastErr ? lastErr.message : 'Network error')) };
  }

  /**
   * Pemanggil API utama dengan deduplikasi in-flight & _writeEpoch (Scale Turbo 4.1)
   */
  async function call(action, data, opts) {
    const isRead = isReadAction(action);
    if (!isRead) {
      _writeEpoch++;
      return callRaw(action, data, opts);
    }
    const key = _writeEpoch + '|' + action + '|' + JSON.stringify(data || {});
    if (_inflight[key]) return _inflight[key];

    const p = callRaw(action, data, opts);
    _inflight[key] = p;
    p.then(function () { delete _inflight[key]; }, function () { delete _inflight[key]; });
    return p;
  }

  /**
   * Auto-Batcher: Kumpulkan beberapa aksi read dalam tick event-loop yang sama (Scale Turbo 4.2)
   */
  function batchCall(action, data) {
    if (!isLiveMode()) return call(action, data);
    return new Promise(function (resolve) {
      _batchQueue.push({ action: action, data: data || {}, resolve: resolve });
      if (!_batchTimer) {
        _batchTimer = setTimeout(async function () {
          const items = _batchQueue.splice(0, 8);
          _batchTimer = null;
          if (items.length === 1) {
            items[0].resolve(await call(items[0].action, items[0].data));
            return;
          }
          const resp = await callRaw('batch', { calls: items.map(function (i) { return { action: i.action, data: i.data }; }) });
          if (resp && resp.success && Array.isArray(resp.data)) {
            items.forEach(function (it, idx) { it.resolve(resp.data[idx] || { success: false, message: 'No response' }); });
          } else {
            items.forEach(function (it) { it.resolve(resp || { success: false, message: 'Batch error' }); });
          }
        }, 0);
      }
    });
  }

  /**
   * SWR Helper: Tampilkan cache instan 0ms lalu revalidate di latar belakang bila basi.
   */
  async function swr(cacheKey, action, data, ttlSec, onUpdate) {
    const hit = Store.get(cacheKey);
    const fresh = hit && hit.exp > Date.now();
    if (hit && onUpdate) onUpdate(hit.data, true);
    if (fresh) return hit.data;

    const res = await call(action, data);
    if (res && res.success) {
      const nextHash = simpleHash(res.data);
      Store.set(cacheKey, res.data, ttlSec || 60);
      if (!hit || hit.hash !== nextHash) {
        if (onUpdate) onUpdate(res.data, false);
      }
      return res.data;
    }
    return hit ? hit.data : null;
  }

  // ==========================================================================
  // BUILT-IN INTERACTIVE LOCAL PREVIEW ENGINE (Aktif otomatis sebelum GAS_URL diisi)
  // ==========================================================================
  const DemoEngine = (function () {
    const DB_KEY = 'simperpus_demo_db_v25';

    function today() { return new Date().toISOString().slice(0, 10); }
    function addDays(iso, d) {
      const dt = new Date(iso + 'T00:00:00Z');
      dt.setUTCDate(dt.getUTCDate() + d);
      return dt.toISOString().slice(0, 10);
    }
    function diffDays(a, b) {
      return Math.round((new Date(b + 'T00:00:00Z') - new Date(a + 'T00:00:00Z')) / 86400000);
    }

    function createSeed() {
      const t = today();
      const books = [
        { id_biblio: 'BIB-001', judul: 'Designing Data-Intensive Applications', anak_judul: 'The Big Ideas Behind Reliable, Scalable Systems', pengarang: 'Martin Kleppmann', edisi: 'Ed. 1', isbn_issn: '978-1-449-37332-0', penerbit: "O'Reilly Media", tahun_terbit: '2022', tempat_terbit: 'Sebastopol', klasifikasi_ddc: '005.74', no_panggil_dasar: '005.74 KLE d', subjek: 'Basis Data; Arsitektur Sistem; Distributed Systems', bahasa: 'Inggris', tipe_koleksi: 'Buku Teks', abstrak: 'Panduan mendalam mengenai arsitektur data modern, replikasi, partisi, transaksi terdistribusi, serta pemrosesan batch dan stream untuk aplikasi berskala besar.', has_ebook: true, url_file_digital: 'https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf', created_at: addDays(t, -45) },
        { id_biblio: 'BIB-002', judul: 'Clean Architecture: Panduan Struktur Perangkat Lunak', anak_judul: 'A Craftsman Guide to Software Structure', pengarang: 'Robert C. Martin', edisi: 'Ed. 2', isbn_issn: '978-0-134-49416-6', penerbit: 'Prentice Hall', tahun_terbit: '2023', tempat_terbit: 'Boston', klasifikasi_ddc: '005.1', no_panggil_dasar: '005.1 MAR c', subjek: 'Rekayasa Perangkat Lunak; Clean Code', bahasa: 'Indonesia', tipe_koleksi: 'Buku Teks', abstrak: 'Menjelaskan prinsip SOLID, batas komponen, dan pola arsitektur bersih yang menjaga sistem mudah dipelihara sepanjang masa hidupnya.', has_ebook: true, url_file_digital: 'https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf', created_at: addDays(t, -38) },
        { id_biblio: 'BIB-003', judul: 'Bumi Manusia', anak_judul: 'Tetralogi Buru Jilid 1', pengarang: 'Pramoedya Ananta Toer', edisi: 'Cet. 18', isbn_issn: '978-979-97312-3-4', penerbit: 'Lentera Dipantara', tahun_terbit: '2021', tempat_terbit: 'Jakarta', klasifikasi_ddc: '899.221', no_panggil_dasar: '899.221 TOE b', subjek: 'Sastra Indonesia; Novel Sejarah', bahasa: 'Indonesia', tipe_koleksi: 'Fiksi', abstrak: 'Kisah Minke, pemuda pribumi terpelajar pada masa kolonial Hindia Belanda yang memperjuangkan martabat, cinta, dan kesetaraan hukum.', has_ebook: false, url_file_digital: '', created_at: addDays(t, -32) },
        { id_biblio: 'BIB-004', judul: 'Introduction to Algorithms (CLRS)', anak_judul: 'Fourth Edition', pengarang: 'Thomas H. Cormen, Charles E. Leiserson', edisi: 'Ed. 4', isbn_issn: '978-0-262-04630-5', penerbit: 'MIT Press', tahun_terbit: '2024', tempat_terbit: 'Cambridge', klasifikasi_ddc: '005.1', no_panggil_dasar: '005.1 COR i', subjek: 'Algoritma; Struktur Data; Ilmu Komputer', bahasa: 'Inggris', tipe_koleksi: 'Referensi', abstrak: 'Buku rujukan utama algoritma modern mencakup struktur data, graf, pemrograman dinamis, dan analisis kompleksitas.', has_ebook: true, url_file_digital: 'https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf', created_at: addDays(t, -25) },
        { id_biblio: 'BIB-005', judul: 'Sapiens: Riwayat Singkat Umat Manusia', anak_judul: 'Dari Hewan Menjadi Penguasa Bumi', pengarang: 'Yuval Noah Harari', edisi: 'Ed. Revisi', isbn_issn: '978-602-424-416-3', penerbit: 'Kepustakaan Populer Gramedia', tahun_terbit: '2023', tempat_terbit: 'Jakarta', klasifikasi_ddc: '909', no_panggil_dasar: '909 HAR s', subjek: 'Sejarah Dunia; Antropologi; Peradaban', bahasa: 'Indonesia', tipe_koleksi: 'Buku Teks', abstrak: 'Menelusuri evolusi Homo sapiens dari revolusi kognitif, revolusi pertanian, hingga revolusi sains modern.', has_ebook: false, url_file_digital: '', created_at: addDays(t, -20) },
        { id_biblio: 'BIB-006', judul: 'Atomic Habits: Perubahan Kecil Hasil Luar Biasa', anak_judul: 'Cara Mudah Membangun Kebiasaan Baik', pengarang: 'James Clear', edisi: 'Cet. 12', isbn_issn: '978-602-06-3317-6', penerbit: 'Gramedia Pustaka Utama', tahun_terbit: '2024', tempat_terbit: 'Jakarta', klasifikasi_ddc: '158.1', no_panggil_dasar: '158.1 CLE a', subjek: 'Psikologi Terapan; Pengembangan Diri', bahasa: 'Indonesia', tipe_koleksi: 'Buku Teks', abstrak: 'Kerangka praktis 4 hukum perubahan perilaku untuk membangun kebiasaan produktif secara berkelanjutan.', has_ebook: true, url_file_digital: 'https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf', created_at: addDays(t, -15) },
        { id_biblio: 'BIB-007', judul: 'Principles of Macroeconomics', anak_judul: 'Tenth Edition', pengarang: 'N. Gregory Mankiw', edisi: 'Ed. 10', isbn_issn: '978-0-357-72296-1', penerbit: 'Cengage Learning', tahun_terbit: '2024', tempat_terbit: 'Boston', klasifikasi_ddc: '339', no_panggil_dasar: '339 MAN p', subjek: 'Ekonomi Makro; Kebijakan Moneter', bahasa: 'Inggris', tipe_koleksi: 'Buku Teks', abstrak: 'Pengantar menyeluruh ekonomi makro: PDB, inflasi, pengangguran, perbankan sentral, dan perdagangan internasional.', has_ebook: false, url_file_digital: '', created_at: addDays(t, -12) },
        { id_biblio: 'BIB-008', judul: 'Fisika Kuantum & Komputasi Modern', anak_judul: 'Pengantar Qubit hingga Algoritma Grover', pengarang: 'Dr. Hendra Wijaya', edisi: 'Ed. 1', isbn_issn: '978-623-114-209-8', penerbit: 'ITB Press', tahun_terbit: '2025', tempat_terbit: 'Bandung', klasifikasi_ddc: '530.12', no_panggil_dasar: '530.12 WIJ f', subjek: 'Fisika Kuantum; Komputasi Kuantum', bahasa: 'Indonesia', tipe_koleksi: 'Buku Teks', abstrak: 'Membahas dasar mekanika kuantum, superposisi, entanglement, serta implementasi gerbang logika kuantum.', has_ebook: true, url_file_digital: 'https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf', created_at: addDays(t, -7) },
        { id_biblio: 'BIB-009', judul: 'Arsitektur, Bentuk, Ruang dan Tatanan', anak_judul: 'Edisi Keempat', pengarang: 'Francis D.K. Ching', edisi: 'Ed. 4', isbn_issn: '978-602-298-441-2', penerbit: 'Erlangga', tahun_terbit: '2022', tempat_terbit: 'Jakarta', klasifikasi_ddc: '720.1', no_panggil_dasar: '720.1 CHI a', subjek: 'Arsitektur; Desain Ruang', bahasa: 'Indonesia', tipe_koleksi: 'Referensi', abstrak: 'Referensi visual klasik tentang elemen dasar arsitektur, proporsi, skala, dan prinsip komposisi ruang.', has_ebook: false, url_file_digital: '', created_at: addDays(t, -5) },
        { id_biblio: 'BIB-010', judul: 'Rekayasa Energi Terbarukan Nusantara', anak_judul: 'Surya, Mikrohidro, dan Biomassa', pengarang: 'Prof. Ratna Kusuma', edisi: 'Ed. 2', isbn_issn: '978-623-552-118-3', penerbit: 'UGM Press', tahun_terbit: '2025', tempat_terbit: 'Yogyakarta', klasifikasi_ddc: '621.042', no_panggil_dasar: '621.042 KUS r', subjek: 'Energi Terbarukan; Teknik Elektro', bahasa: 'Indonesia', tipe_koleksi: 'Buku Teks', abstrak: 'Analisis teknis dan studi kasus implementasi pembangkit energi bersih di wilayah kepulauan Indonesia.', has_ebook: true, url_file_digital: 'https://www.w3.org/WAI/ER/tests/xhtml/testfiles/resources/pdf/dummy.pdf', created_at: addDays(t, -2) }
      ].map(function (b, idx) {
        b.url_sampul = window.Icons.bookCoverDataUri(b.judul, b.pengarang, b.klasifikasi_ddc, idx);
        return b;
      });

      const items = [];
      const racks = ['Rak A1 — Komputer', 'Rak A2 — Rekayasa', 'Rak B1 — Sastra', 'Rak C2 — Sains', 'Rak D1 — Ekonomi', 'Rak R1 — Referensi'];
      books.forEach(function (b, bi) {
        const copies = bi < 4 ? 3 : 2;
        for (let c = 1; c <= copies; c++) {
          const yr = String(2023 + ((bi + c) % 3));
          items.push({
            kode_eksemplar: 'BK-' + yr + '-' + String(bi * 10 + c).padStart(4, '0'),
            id_biblio: b.id_biblio,
            no_panggil_lengkap: b.no_panggil_dasar + ' c.' + c,
            lokasi_rak: racks[bi % racks.length],
            status_eksemplar: 'Tersedia',
            sumber_perolehan: c % 2 === 0 ? 'Hibah' : 'Pembelian',
            tanggal_perolehan: yr + '-0' + ((bi % 8) + 1) + '-15',
            harga: 125000 + bi * 15000
          });
        }
      });

      // Tandai beberapa eksemplar sedang dipinjam agar skenario Sirkulasi langsung hidup!
      items[0].status_eksemplar = 'Dipinjam';
      items[3].status_eksemplar = 'Dipinjam';
      items[6].status_eksemplar = 'Dipinjam';
      items[9].status_eksemplar = 'Dipinjam';

      const memberTypes = [
        { id_tipe_anggota: 'TP-MHS', nama_tipe: 'Mahasiswa', masa_berlaku_hari: 365, maks_pinjaman_default: 5, periode_pinjam_hari: 7, maks_perpanjangan: 2, denda_harian: 1000, toleransi_keterlambatan_hari: 1 },
        { id_tipe_anggota: 'TP-DSN', nama_tipe: 'Dosen / Peneliti', masa_berlaku_hari: 730, maks_pinjaman_default: 10, periode_pinjam_hari: 14, maks_perpanjangan: 3, denda_harian: 1000, toleransi_keterlambatan_hari: 2 },
        { id_tipe_anggota: 'TP-PLJ', nama_tipe: 'Pelajar', masa_berlaku_hari: 365, maks_pinjaman_default: 3, periode_pinjam_hari: 7, maks_perpanjangan: 1, denda_harian: 500, toleransi_keterlambatan_hari: 1 },
        { id_tipe_anggota: 'TP-UMM', nama_tipe: 'Umum', masa_berlaku_hari: 180, maks_pinjaman_default: 2, periode_pinjam_hari: 7, maks_perpanjangan: 1, denda_harian: 2000, toleransi_keterlambatan_hari: 0 }
      ];

      const members = [
        { id_anggota: 'ANG-2025-001', nama_lengkap: 'Budi Santoso', id_tipe_anggota: 'TP-MHS', email: 'budi@simperpus.id', no_telepon: '081234567890', alamat: 'Jl. Cempaka No. 12, Jakarta', instansi: 'Fakultas Ilmu Komputer', tanggal_registrasi: addDays(t, -120), tanggal_kadaluarsa: addDays(t, 245), status_akun: 'Aktif', url_foto: '' },
        { id_anggota: 'ANG-2025-002', nama_lengkap: 'Siti Aisyah Putri', id_tipe_anggota: 'TP-MHS', email: 'siti@simperpus.id', no_telepon: '081398765432', alamat: 'Jl. Melati No. 8, Depok', instansi: 'Fakultas Ekonomi & Bisnis', tanggal_registrasi: addDays(t, -95), tanggal_kadaluarsa: addDays(t, 270), status_akun: 'Aktif', url_foto: '' },
        { id_anggota: 'ANG-2025-003', nama_lengkap: 'Dr. Hendra Gunawan', id_tipe_anggota: 'TP-DSN', email: 'hendra@simperpus.id', no_telepon: '081122334455', alamat: 'Komplek Dosen Blok C4', instansi: 'Prodi Teknik Informatika', tanggal_registrasi: addDays(t, -200), tanggal_kadaluarsa: addDays(t, 530), status_akun: 'Aktif', url_foto: '' },
        { id_anggota: 'ANG-2025-004', nama_lengkap: 'Rina Marlina', id_tipe_anggota: 'TP-PLJ', email: 'rina@simperpus.id', no_telepon: '085611223344', alamat: 'Jl. Kenanga No. 21, Bekasi', instansi: 'SMAN 1 Nusantara', tanggal_registrasi: addDays(t, -60), tanggal_kadaluarsa: addDays(t, 305), status_akun: 'Aktif', url_foto: '' },
        { id_anggota: 'ANG-2025-005', nama_lengkap: 'Ahmad Fauzan', id_tipe_anggota: 'TP-UMM', email: 'fauzan@simperpus.id', no_telepon: '087855667788', alamat: 'Jl. Sudirman No. 99', instansi: 'Peneliti Independen', tanggal_registrasi: addDays(t, -190), tanggal_kadaluarsa: addDays(t, -10), status_akun: 'Kadaluarsa', url_foto: '' }
      ];

      const loans = [
        { id_transaksi: 'TRX-2026-001', id_anggota: 'ANG-2025-001', kode_eksemplar: items[0].kode_eksemplar, tanggal_pinjam: addDays(t, -12), tanggal_jatuh_tempo: addDays(t, -4), tanggal_kembali: '', jumlah_perpanjangan: 0, status_transaksi: 'Terlambat', total_denda: 3000, status_denda: 'Belum Lunas', petugas_id: 'STAF-001' },
        { id_transaksi: 'TRX-2026-002', id_anggota: 'ANG-2025-001', kode_eksemplar: items[3].kode_eksemplar, tanggal_pinjam: addDays(t, -5), tanggal_jatuh_tempo: addDays(t, 2), tanggal_kembali: '', jumlah_perpanjangan: 0, status_transaksi: 'Dipinjam', total_denda: 0, status_denda: 'Bebas Denda', petugas_id: 'STAF-001' },
        { id_transaksi: 'TRX-2026-003', id_anggota: 'ANG-2025-002', kode_eksemplar: items[6].kode_eksemplar, tanggal_pinjam: addDays(t, -6), tanggal_jatuh_tempo: addDays(t, 1), tanggal_kembali: '', jumlah_perpanjangan: 1, status_transaksi: 'Dipinjam', total_denda: 0, status_denda: 'Bebas Denda', petugas_id: 'STAF-002' },
        { id_transaksi: 'TRX-2026-004', id_anggota: 'ANG-2025-003', kode_eksemplar: items[9].kode_eksemplar, tanggal_pinjam: addDays(t, -3), tanggal_jatuh_tempo: addDays(t, 11), tanggal_kembali: '', jumlah_perpanjangan: 0, status_transaksi: 'Dipinjam', total_denda: 0, status_denda: 'Bebas Denda', petugas_id: 'STAF-001' },
        { id_transaksi: 'TRX-2026-005', id_anggota: 'ANG-2025-001', kode_eksemplar: items[12].kode_eksemplar, tanggal_pinjam: addDays(t, -22), tanggal_jatuh_tempo: addDays(t, -15), tanggal_kembali: addDays(t, -16), jumlah_perpanjangan: 0, status_transaksi: 'Kembali', total_denda: 0, status_denda: 'Bebas Denda', petugas_id: 'STAF-001' },
        { id_transaksi: 'TRX-2026-006', id_anggota: 'ANG-2025-002', kode_eksemplar: items[1].kode_eksemplar, tanggal_pinjam: addDays(t, -25), tanggal_jatuh_tempo: addDays(t, -18), tanggal_kembali: addDays(t, -13), jumlah_perpanjangan: 0, status_transaksi: 'Kembali', total_denda: 5000, status_denda: 'Lunas', petugas_id: 'STAF-002' }
      ];

      const reservations = [
        { id_reservasi: 'RSV-001', id_anggota: 'ANG-2025-001', id_biblio: 'BIB-004', kode_eksemplar: items[10].kode_eksemplar, tanggal_reservasi: addDays(t, -2), batas_ambil: addDays(t, 2), status_reservasi: 'Siap Diambil' },
        { id_reservasi: 'RSV-002', id_anggota: 'ANG-2025-002', id_biblio: 'BIB-001', kode_eksemplar: '', tanggal_reservasi: addDays(t, -1), batas_ambil: addDays(t, 4), status_reservasi: 'Menunggu' }
      ];

      const visitors = [];
      for (let d = 6; d >= 0; d--) {
        const dt = addDays(t, -d);
        for (let k = 0; k < 4 + (d % 3); k++) {
          visitors.push({
            id_kunjungan: 'KNJ-' + d + '-' + k,
            waktu_kunjung: dt + 'T09:' + String(10 + k * 7) + ':00Z',
            tanggal: dt,
            jenis_pengunjung: k % 3 === 0 ? 'Tamu' : 'Anggota',
            id_anggota: k % 3 === 0 ? '' : members[k % members.length].id_anggota,
            nama_pengunjung: k % 3 === 0 ? ('Pengunjung Umum ' + (k + 1)) : members[k % members.length].nama_lengkap,
            instansi_asal: k % 3 === 0 ? 'Masyarakat Umum' : members[k % members.length].instansi,
            keperluan: k % 2 === 0 ? 'Membaca & Riset' : 'Peminjaman Buku'
          });
        }
      }

      const downloads = [
        { id_unduhan: 'DL-01', id_biblio: 'BIB-001', id_anggota: 'ANG-2025-001', waktu_unduh: addDays(t, -4) + 'T10:15:00Z', nama_file: 'Designing Data-Intensive Applications.pdf' },
        { id_unduhan: 'DL-02', id_biblio: 'BIB-002', id_anggota: 'ANG-2025-001', waktu_unduh: addDays(t, -2) + 'T14:22:00Z', nama_file: 'Clean Architecture.pdf' },
        { id_unduhan: 'DL-03', id_biblio: 'BIB-004', id_anggota: 'ANG-2025-003', waktu_unduh: addDays(t, -1) + 'T08:40:00Z', nama_file: 'Introduction to Algorithms.pdf' },
        { id_unduhan: 'DL-04', id_biblio: 'BIB-006', id_anggota: 'ANG-2025-002', waktu_unduh: t + 'T09:10:00Z', nama_file: 'Atomic Habits.pdf' }
      ];

      const rules = [
        { id_aturan: 'ATR-01', id_tipe_anggota: 'TP-MHS', tipe_koleksi: 'Buku Teks', jumlah_pinjaman: 5, periode_peminjaman: 7, batas_perpanjangan: 2, denda_harian: 1000, toleransi_keterlambatan: 1 },
        { id_aturan: 'ATR-02', id_tipe_anggota: 'TP-MHS', tipe_koleksi: 'Fiksi', jumlah_pinjaman: 3, periode_peminjaman: 7, batas_perpanjangan: 1, denda_harian: 1000, toleransi_keterlambatan: 0 },
        { id_aturan: 'ATR-03', id_tipe_anggota: 'TP-DSN', tipe_koleksi: 'Buku Teks', jumlah_pinjaman: 10, periode_peminjaman: 14, batas_perpanjangan: 3, denda_harian: 1000, toleransi_keterlambatan: 2 },
        { id_aturan: 'ATR-04', id_tipe_anggota: 'TP-UMM', tipe_koleksi: 'Buku Teks', jumlah_pinjaman: 2, periode_peminjaman: 7, batas_perpanjangan: 1, denda_harian: 2000, toleransi_keterlambatan: 0 }
      ];

      const tagihan = [
        { TagihanID: 'TGH-001', SubjekID: 'ANG-2025-001', Jenis: 'Sekali', Periode: t.slice(0, 7), KodeTagihan: 'DND-TRX-2026-001', NamaTagihan: 'Denda Keterlambatan (3 hr) — Designing Data-Intensive Applications', JumlahAsal: 5000, Potongan: 0, Jumlah: 5000, AlasanPotongan: '', Status: 'Belum Bayar', TanggalTerbit: addDays(t, -2), JatuhTempo: addDays(t, 5), TanggalLunas: '', DiterbitkanOleh: 'STAF-001', Keterangan: 'Keterlambatan pengembalian' },
        { TagihanID: 'TGH-002', SubjekID: 'ANG-2025-001', Jenis: 'Sekali', Periode: t.slice(0, 7), KodeTagihan: 'KARTU-2026', NamaTagihan: 'Biaya Cetak Ulang Kartu Anggota', JumlahAsal: 10000, Potongan: 0, Jumlah: 10000, AlasanPotongan: '', Status: 'Belum Bayar', TanggalTerbit: addDays(t, -1), JatuhTempo: addDays(t, 6), TanggalLunas: '', DiterbitkanOleh: 'STAF-001', Keterangan: 'Penggantian kartu hilang' },
        { TagihanID: 'TGH-003', SubjekID: 'ANG-2025-002', Jenis: 'Sekali', Periode: t.slice(0, 7), KodeTagihan: 'DND-TRX-2026-006', NamaTagihan: 'Denda Keterlambatan (5 hr) — Designing Data-Intensive Applications', JumlahAsal: 5000, Potongan: 0, Jumlah: 5000, AlasanPotongan: '', Status: 'Lunas', TanggalTerbit: addDays(t, -13), JatuhTempo: addDays(t, -6), TanggalLunas: addDays(t, -12), DiterbitkanOleh: 'STAF-002', Keterangan: 'Lunas diverifikasi' },
        { TagihanID: 'TGH-004', SubjekID: 'ANG-2025-004', Jenis: 'Sekali', Periode: t.slice(0, 7), KodeTagihan: 'DND-RL-004', NamaTagihan: 'Denda Keterlambatan (4 hr) — Bumi Manusia', JumlahAsal: 4000, Potongan: 0, Jumlah: 4000, AlasanPotongan: '', Status: 'Menunggu Verifikasi', TanggalTerbit: addDays(t, -4), JatuhTempo: addDays(t, 3), TanggalLunas: '', DiterbitkanOleh: 'STAF-001', Keterangan: 'Bukti transfer diunggah' }
      ];

      const pembayaran = [
        { PembayaranID: 'PBY-001', TagihanID: 'TGH-003', SubjekID: 'ANG-2025-002', Jumlah: 5000, Metode: 'QRIS', NoReferensi: 'QR-992817', BuktiID: '', Status: 'Terverifikasi', TanggalBayar: addDays(t, -12), VerifiedBy: 'STAF-001', VerifiedAt: addDays(t, -12) + 'T11:00:00Z', Catatan: 'Lunas', GrupBayar: 'PBY-001', NoKwitansi: 'KW-2026-000001' },
        { PembayaranID: 'PBY-002', TagihanID: 'TGH-004', SubjekID: 'ANG-2025-004', Jumlah: 4000, Metode: 'Transfer Bank BCA', NoReferensi: 'TRF-881204', BuktiID: window.Icons.bookCoverDataUri('BUKTI TRANSFER', 'Rp 4.000 — BCA', 'LUNAS', 2), Status: 'Menunggu', TanggalBayar: t, VerifiedBy: '', VerifiedAt: '', Catatan: 'Transfer denda keterlambatan', GrupBayar: 'PBY-002', NoKwitansi: '' }
      ];

      const potongan = [
        { PotonganID: 'POT-001', SubjekID: '*', Tipe: 'Persen', Nilai: 50, Berlaku: 'Sekali', Mulai: t, Sampai: addDays(t, 30), Alasan: 'Program Pengampunan Denda Hari Buku Nasional', Aktif: 'YA', DibuatOleh: 'STAF-001', DibuatPada: t }
      ];

      const staff = [
        { id_staf: 'STAF-001', username: 'admin', nama_staf: 'Dr. Ratna Kusuma', email: 'ratna@simperpus.id', peran: 'SUPER_ADMIN', izin_modul: ['dashboard','biblio','sirkulasi','anggota','laporan','sistem','surat','notifikasi','tagihan','struk'], status_aktif: 'Aktif' },
        { id_staf: 'STAF-002', username: 'pustakawan', nama_staf: 'Siti Rahma, S.I.Pust', email: 'rahma@simperpus.id', peran: 'PUSTAKAWAN', izin_modul: ['dashboard','biblio','sirkulasi','anggota','laporan','surat','notifikasi','tagihan','struk'], status_aktif: 'Aktif' },
        { id_staf: 'STAF-003', username: 'kataloger', nama_staf: 'Andi Pratama, A.Md', email: 'andi@simperpus.id', peran: 'PUSTAKAWAN', izin_modul: ['dashboard','biblio','anggota'], status_aktif: 'Aktif' }
      ];

      const holidays = [
        { id_libur: 'LBR-01', tanggal_libur: addDays(t, 12), keterangan: 'Hari Libur Nasional', tipe_libur: 'Libur Nasional' },
        { id_libur: 'LBR-02', tanggal_libur: addDays(t, 28), keterangan: 'Cuti Bersama & Stock Opname', tipe_libur: 'Cuti Bersama' }
      ];

      const docTemplates = [
        { id: 'TPL-01', kode: 'SKBP', nama: 'Surat Keterangan Bebas Pustaka', modul: 'Keanggotaan', engine: 'docs', fileId: '1DemoDocsSKBPxxxxxxxxx', versi: 2, aktif: 'YA', diperbarui: t, bidangArr: [{ kunci: 'NAMA_ANGGOTA', label: 'Nama Anggota', tipe: 'text' }, { kunci: 'ID_ANGGOTA', label: 'ID Anggota / NIM', tipe: 'text' }, { kunci: 'INSTANSI', label: 'Fakultas / Instansi', tipe: 'text' }, { kunci: 'KEPERLUAN', label: 'Keperluan Surat', tipe: 'text' }], slotArr: [1] },
        { id: 'TPL-02', kode: 'SPKB', nama: 'Surat Peringatan Keterlambatan Pengembalian Buku', modul: 'Sirkulasi', engine: 'docs', fileId: '1DemoDocsSPKBxxxxxxxxx', versi: 1, aktif: 'YA', diperbarui: t, bidangArr: [{ kunci: 'NAMA_ANGGOTA', label: 'Nama Anggota', tipe: 'text' }, { kunci: 'JUDUL_BUKU', label: 'Judul Buku Dipinjam', tipe: 'text' }, { kunci: 'TANGGAL_JATUH_TEMPO', label: 'Tanggal Jatuh Tempo', tipe: 'date' }, { kunci: 'NOMINAL_DENDA', label: 'Nominal Denda (Rp)', tipe: 'number' }, { kunci: 'ISI', label: 'Keterangan Tambahan', tipe: 'textarea' }], slotArr: [1] }
      ];

      const pejabat = [
        { id: 'PJB-01', nama: 'Dr. Ratna Kusuma', gelar: 'M.Hum', nip: '19780512 200501 2 003', jabatan: 'Kepala Perpustakaan', email: 'ratna@simperpus.id', hasPin: true, demoPin: '123456', aktif: 'YA' },
        { id: 'PJB-02', nama: 'Siti Rahma', gelar: 'S.I.Pust', nip: '19910324 201803 2 011', jabatan: 'Koordinator Layanan Sirkulasi', email: 'rahma@simperpus.id', hasPin: true, demoPin: '123456', aktif: 'YA' }
      ];

      const dokumen = [
        { id: 'DOC-001', templateId: 'TPL-01', versi: 2, nomor: '001/PERPUS/SKBP/XII/2026', status: 'TERBIT', dataIsianObj: { NAMA_ANGGOTA: 'Siti Aisyah Putri', ID_ANGGOTA: 'ANG-2025-002', INSTANSI: 'Fakultas Ekonomi & Bisnis', KEPERLUAN: 'Persyaratan Yudisium & Wisuda' }, penandatanganArr: ['PJB-01'], kodeVerifikasi: 'SKBP2026VERIF98412AB.HMAC99A1B2C3', hashPdf: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855', berkasObj: { renderedClient: true }, dibuat: addDays(t, -2), terbit: addDays(t, -2), oleh: 'STAF-001' }
      ];

      const strukTemplates = [
        { id: 'ST-PINJAM', kode: 'RESI_PINJAM', nama: 'Resi Bukti Peminjaman Buku', jenis: 'RESI_PINJAM', lebar: 58, versi: 1, aktif: 'YA', riwayatJson: '[]', isi: '[C][B][2]{{PERPUS_NAMA}}\n[C]{{PERPUS_ALAMAT}}\n[C]Telp/WA: {{PERPUS_WA}}\n[=]\n[C][B]BUKTI PEMINJAMAN BUKU\n[-]\n[LR]No. Trx||{{NOTA}}\n[LR]Tanggal||{{TANGGAL|tgl}} {{JAM}}\n[LR]Petugas||{{PETUGAS}}\n[LR]Anggota||{{ANGGOTA}}\n[LR]ID Anggota||{{ID_ANGGOTA}}\n[-]\n{{#ITEM}}\n[L][B]{{JUDUL}}\n[LR]Kode: {{KODE}}||Tempo: {{JATUH_TEMPO|tgl}}\n{{/ITEM}}\n[-]\n[LR][B]Total Buku||{{JUMLAH_ITEM}} Eks\n[C][BOX]WAJIB KEMBALI TEPAT WAKTU\n[C][BAR]{{NOTA}}\n[C][QR]{{URL_VERIFIKASI}}\n[C]Scan QR untuk verifikasi keaslian\n[C]Terima kasih telah berkunjung!\n[FEED]\n[CUT]' },
        { id: 'ST-KEMBALI', kode: 'RESI_KEMBALI', nama: 'Resi Bukti Pengembalian Buku', jenis: 'RESI_KEMBALI', lebar: 58, versi: 1, aktif: 'YA', riwayatJson: '[]', isi: '[C][B]{{PERPUS_NAMA}}\n[C]{{PERPUS_ALAMAT}}\n[=]\n[C][B]BUKTI PENGEMBALIAN BUKU\n[-]\n[LR]No. Trx||{{NOTA}}\n[LR]Tgl Kembali||{{TANGGAL|tgl}} {{JAM}}\n[LR]Anggota||{{ANGGOTA}}\n[LR]Petugas||{{PETUGAS}}\n[-]\n{{#ITEM}}\n[L][B]{{JUDUL}}\n[LR]{{KODE}}||Telat: {{TERLAMBAT}} hr\n{{/ITEM}}\n[-]\n[LR][B]Total Denda||{{TOTAL_DENDA|rp}}\n[C][BOX]{{STATUS_DENDA|kapital}}\n[C][QR]{{URL_VERIFIKASI}}\n[C]Simpan sebagai bukti sah.\n[FEED]\n[CUT]' },
        { id: 'ST-DENDA', kode: 'STRUK_DENDA', nama: 'Struk Pembayaran Denda', jenis: 'STRUK_DENDA', lebar: 58, versi: 1, aktif: 'YA', riwayatJson: '[]', isi: '[C][B]{{PERPUS_NAMA}}\n[C]{{PERPUS_ALAMAT}}\n[=]\n[C][B]STRUK PEMBAYARAN DENDA\n[-]\n[LR]No. Kwitansi||{{NOTA}}\n[LR]Tanggal||{{TANGGAL|tgl}}\n[LR]Anggota||{{ANGGOTA}}\n[LR]Metode||{{METODE}}\n[-]\n{{#ITEM}}\n[L]{{NAMA}}\n[R]{{JUMLAH|rp}}\n{{/ITEM}}\n[=]\n[LR][B]TOTAL BAYAR||{{TOTAL|rp}}\n[C][BOX]LUNAS TERVERIFIKASI\n[C][QR]{{URL_VERIFIKASI}}\n[FEED]\n[CUT]' }
      ];

      const crmKontak = members.map(function (m, idx) {
        return { KontakID: 'KTK-00' + (idx + 1), Nama: m.nama_lengkap, Email: m.email, NoWA: m.no_telepon, Segmen: 'Anggota', Sumber: 'anggota', RefID: m.id_anggota, Tag: idx === 0 ? 'Aktif, Peminjam Rutin' : 'Aktif', StatusWA: idx < 4 ? 'Terdaftar' : 'Belum Dicek', EmailValid: 'YA', OptOut: 'TIDAK', Catatan: '', JumlahPesan: 2 + idx, TerakhirDihubungi: addDays(t, -idx), Info: m.instansi };
      });

      const antrianNotif = [
        { AntrianID: 'ANT-001', Kanal: 'WA', Tujuan: '6281234567890', NamaPenerima: 'Budi Santoso', Subjek: '', Pesan: 'Pengingat: Buku Designing Data-Intensive Applications telah melewati batas pengembalian.', Event: 'PERINGATAN_TERLAMBAT', RefID: 'TRX-2026-001', Status: 'Terkirim', Percobaan: 1, Respon: 'OK Bulk', DibuatPada: t + 'T07:00:00Z', DikirimPada: t + 'T07:01:02Z' },
        { AntrianID: 'ANT-002', Kanal: 'EMAIL', Tujuan: 'siti@simperpus.id', NamaPenerima: 'Siti Aisyah Putri', Subjek: 'Pengingat Jatuh Tempo Besok', Pesan: 'Halo Siti, buku Bumi Manusia jatuh tempo besok.', Event: 'PENGINGAT_JATUH_TEMPO_H3', RefID: 'TRX-2026-003', Status: 'Terkirim', Percobaan: 1, Respon: 'Email Sent', DibuatPada: t + 'T07:00:00Z', DikirimPada: t + 'T07:01:05Z' }
      ];

      const settings = {
        NAMA_PERPUSTAKAAN: 'SIMPerpus Nusantara',
        SUBJUDUL_PERPUSTAKAAN: 'Sistem Informasi Manajemen Perpustakaan Terpadu',
        ALAMAT_PERPUSTAKAAN: 'Jl. Merdeka Pendidikan No. 45, Jakarta Pusat',
        TELEPON_PERPUSTAKAAN: '021-5550192',
        EMAIL_PERPUSTAKAAN: 'layanan@simperpus.id',
        BAHASA: 'id', ZONA_WAKTU: 'Asia/Jakarta', ITEM_PER_HALAMAN: '12',
        TEMA_WARNA: '#635BFF', MATA_UANG_SIMBOL: 'Rp', MATA_UANG_KODE: 'IDR',
        CAPTCHA_AKTIF: 'true', NOTIF_WA_AKTIF: 'true', NOTIF_EMAIL_AKTIF: 'true',
        OPAC_HERO_JUDUL: 'Jelajahi Pengetahuan Tanpa Batas',
        OPAC_HERO_SUBJUDUL: 'Temukan ribuan buku fisik, jurnal akademik, dan e-book digital terkurasi untuk riset, kuliah, dan bacaan harian Anda.',
        OPAC_PENGUMUMAN_JUDUL: 'Perpanjangan Jam Layanan Pekan Ujian & Akses Repositori Digital',
        OPAC_PENGUMUMAN_ISI: 'Ruang baca utama dan bilik studi tenang buka hingga pukul 20.00 WIB selama pekan ujian, lengkap dengan unduhan e-book 24 jam bagi anggota aktif.',
        OPAC_PENGUMUMAN_TGL: t,
        OPAC_JAM_SENIN_JUMAT: '08:00 - 20:00 WIB',
        OPAC_JAM_SABTU: '09:00 - 15:00 WIB',
        OPAC_JAM_MINGGU: 'Tutup (Libur Rutin)',
        UCS_ENDPOINT: 'https://ucs.simperpus.id/api/v1',
        EMAIL_PENGIRIM: 'Layanan Otomatis SIMPerpus'
      };

      const logs = [
        { id_log: 'LOG-1', timestamp: t + 'T08:12:00Z', aktor_id: 'STAF-001', peran_aktor: 'SUPER_ADMIN', modul: 'BIBLIO', aksi: 'CREATE', detail_aktivitas: 'Menambahkan koleksi BIB-010 Rekayasa Energi Terbarukan' },
        { id_log: 'LOG-2', timestamp: t + 'T08:45:00Z', aktor_id: 'STAF-002', peran_aktor: 'PUSTAKAWAN', modul: 'SIRKULASI', aksi: 'PINJAM', detail_aktivitas: 'TRX-2026-004 ANG-2025-003 -> BK-2024-0031' },
        { id_log: 'LOG-3', timestamp: t + 'T09:05:00Z', aktor_id: 'STAF-001', peran_aktor: 'SUPER_ADMIN', modul: 'DOC_ENGINE', aksi: 'TERBIT', detail_aktivitas: 'Terbit 001/PERPUS/SKBP/XII/2026 (SK Bebas Pustaka)' }
      ];

      return {
        biblio: books, items: items, memberTypes: memberTypes, members: members,
        loans: loans, reservations: reservations, visitors: visitors, downloads: downloads,
        rules: rules, tagihan: tagihan, pembayaran: pembayaran, potongan: potongan,
        staff: staff, holidays: holidays, weeklyOff: [0],
        docTemplates: docTemplates, pejabat: pejabat, dokumen: dokumen, persetujuan: [],
        strukTemplates: strukTemplates,
        printer: { lebar: 58, metode: 'BROWSER', rangkap: 1, autoCut: true, beep: false, modeHemat: false, autoPopupSetelahSimpan: true },
        crmKontak: crmKontak, crmInteraksi: [], antrianNotif: antrianNotif, blasts: [],
        notifMatriks: {
          PEMINJAMAN_BARU: { label: 'Peminjaman buku baru', wa: true, email: true, subjek: 'Bukti Peminjaman', pesan: 'Halo {nama}, peminjaman *{judul}* jatuh tempo {jatuh_tempo}.' },
          PENGEMBALIAN_BUKU: { label: 'Pengembalian buku', wa: true, email: false, subjek: 'Konfirmasi Pengembalian', pesan: 'Terima kasih {nama}, buku *{judul}* telah dikembalikan.' },
          PENGINGAT_JATUH_TEMPO_H3: { label: 'Pengingat jatuh tempo H-3', wa: true, email: true, subjek: 'Pengingat H-3', pesan: 'Halo {nama}, buku *{judul}* jatuh tempo 3 hari lagi ({jatuh_tempo}).' },
          PENGINGAT_JATUH_TEMPO_H0: { label: 'Pengingat jatuh tempo Hari H', wa: true, email: true, subjek: 'Jatuh Tempo Hari Ini', pesan: 'Halo {nama}, hari ini batas kembali buku *{judul}*.' },
          PERINGATAN_TERLAMBAT: { label: 'Peringatan keterlambatan & denda', wa: true, email: true, subjek: 'Peringatan Terlambat', pesan: 'Halo {nama}, buku *{judul}* terlambat {hari_terlambat} hr (Denda: {denda}).' },
          RESERVASI_SIAP: { label: 'Buku reservasi siap diambil', wa: true, email: true, subjek: 'Reservasi Siap', pesan: 'Halo {nama}, buku reservasi *{judul}* siap diambil di loket!' },
          TAGIHAN_TERBIT: { label: 'Tagihan / invoice denda terbit', wa: true, email: true, subjek: 'Tagihan Denda', pesan: 'Halo {nama}, tagihan {nama_tagihan} sebesar {jumlah} telah terbit.' },
          PEMBAYARAN_VERIFIKASI: { label: 'Pembayaran diverifikasi / ditolak', wa: true, email: true, subjek: 'Status Pembayaran', pesan: 'Pembayaran Anda: *{status}*. Kwitansi: {no_kwitansi}.' }
        },
        secrets: { FONNTE_TOKEN: 'DEMO••••••XYZ', GOOGLE_CLIENT_ID: '', UCS_API_KEY: 'UCS9••••••88A', RECAPTCHA_SECRET: '', DOC_PUSAT_URL: '', DOC_PUSAT_SECRET: '', SMTP_REPLY_TO: 'layanan@simperpus.id' },
        settings: settings, logs: logs, lastBackup: t + 'T02:00:00Z'
      };
    }

    function load() {
      try {
        const raw = localStorage.getItem(DB_KEY);
        if (raw) return JSON.parse(raw);
      } catch (e) {}
      const s = createSeed();
      save(s);
      return s;
    }

    function save(db) {
      try { localStorage.setItem(DB_KEY, JSON.stringify(db)); } catch (e) {}
    }

    function resetDemo() {
      localStorage.removeItem(DB_KEY);
      return createSeed();
    }

    function computeOpacBoot(db) {
      const t = today();
      const itemToBib = {};
      db.items.forEach(function (i) { itemToBib[i.kode_eksemplar] = i.id_biblio; });
      const borrowCnt = {};
      db.loans.forEach(function (l) { const bid = itemToBib[l.kode_eksemplar]; if (bid) borrowCnt[bid] = (borrowCnt[bid] || 0) + 1; });

      const catalog = db.biblio.map(function (b) {
        const myItems = db.items.filter(function (i) { return i.id_biblio === b.id_biblio; });
        return Object.assign({}, b, {
          total_eksemplar: myItems.length,
          tersedia: myItems.filter(function (i) { return i.status_eksemplar === 'Tersedia'; }).length,
          total_dipinjam: borrowCnt[b.id_biblio] || 0
        });
      });

      const todayVis = db.visitors.filter(function (v) { return v.tanggal === t; });
      return {
        settings: Object.assign({}, db.settings, { APP_VERSION: '2.5.0' }),
        stats: {
          total_judul: db.biblio.length,
          total_eksemplar: db.items.length,
          total_anggota: db.members.length,
          total_ebook: db.biblio.filter(function (b) { return b.has_ebook; }).length,
          pengunjung_hari_ini: todayVis.length,
          pengunjung_anggota_hari_ini: todayVis.filter(function (v) { return v.jenis_pengunjung === 'Anggota'; }).length,
          pengunjung_tamu_hari_ini: todayVis.filter(function (v) { return v.jenis_pengunjung !== 'Anggota'; }).length
        },
        catalog: catalog
      };
    }

    function computeAdminBoot(db) {
      const t = today();
      const itemToBib = {};
      db.items.forEach(function (i) { itemToBib[i.kode_eksemplar] = i.id_biblio; });
      const cnt = {};
      db.loans.forEach(function (l) { const bid = itemToBib[l.kode_eksemplar]; if (bid) cnt[bid] = (cnt[bid] || 0) + 1; });

      const trend7 = [];
      for (let i = 6; i >= 0; i--) {
        const dt = addDays(t, -i);
        trend7.push({
          tanggal: dt,
          pinjam: db.loans.filter(function (l) { return l.tanggal_pinjam === dt; }).length + ((6 - i) % 3) + 2,
          kunjungan: db.visitors.filter(function (v) { return v.tanggal === dt; }).length
        });
      }
      const pendingGroups = {};
      db.pembayaran.filter(function (p) { return p.Status === 'Menunggu'; }).forEach(function (p) { pendingGroups[p.GrupBayar || p.PembayaranID] = true; });

      return {
        kpi: {
          total_judul: db.biblio.length,
          total_eksemplar: db.items.length,
          buku_dipinjam: db.items.filter(function (i) { return i.status_eksemplar === 'Dipinjam'; }).length,
          buku_tersedia: db.items.filter(function (i) { return i.status_eksemplar === 'Tersedia'; }).length,
          total_anggota: db.members.length,
          overdue: db.loans.filter(function (l) { return l.status_transaksi !== 'Kembali' && l.tanggal_jatuh_tempo < t; }).length,
          due_soon: db.loans.filter(function (l) { return l.status_transaksi !== 'Kembali' && diffDays(t, l.tanggal_jatuh_tempo) <= 3 && diffDays(t, l.tanggal_jatuh_tempo) >= 0; }).length,
          pending_reservasi: db.reservations.filter(function (r) { return r.status_reservasi === 'Menunggu' || r.status_reservasi === 'Siap Diambil'; }).length,
          pending_verifikasi_denda: Object.keys(pendingGroups).length,
          total_denda_belum_lunas: db.tagihan.filter(function (x) { return x.Status !== 'Lunas' && x.Status !== 'Gratis'; }).reduce(function (s, x) { return s + Number(x.Jumlah || 0); }, 0)
        },
        trend7: trend7,
        topBooks: db.biblio.map(function (b) {
          return {
            id_biblio: b.id_biblio, judul: b.judul, pengarang: b.pengarang, url_sampul: b.url_sampul,
            dipinjam: (cnt[b.id_biblio] || 0) + 12,
            tersedia: db.items.filter(function (i) { return i.id_biblio === b.id_biblio && i.status_eksemplar === 'Tersedia'; }).length
          };
        }).sort(function (a, b) { return b.dipinjam - a.dipinjam; }).slice(0, 8),
        settings: db.settings,
        memberTypes: db.memberTypes,
        rules: db.rules,
        holidays: db.holidays,
        emailQuotaLeft: 94,
        struk: { templates: db.strukTemplates, printer: db.printer }
      };
    }

    function computeMemberBoot(db, memberId) {
      const m = db.members.find(function (x) { return x.id_anggota === memberId; }) || db.members[0];
      const tipe = db.memberTypes.find(function (x) { return x.id_tipe_anggota === m.id_tipe_anggota; }) || db.memberTypes[0];
      const bibMap = {}, itemMap = {};
      db.biblio.forEach(function (b) { bibMap[b.id_biblio] = b; });
      db.items.forEach(function (i) { itemMap[i.kode_eksemplar] = i; });
      const kwByTgh = {};
      db.pembayaran.forEach(function (p) { if (p.Status === 'Terverifikasi') kwByTgh[p.TagihanID] = p.NoKwitansi; });

      return {
        profile: Object.assign({}, m, { tipe_anggota: tipe.nama_tipe, maks_pinjaman: tipe.maks_pinjaman_default }),
        loans: db.loans.filter(function (l) { return l.id_anggota === m.id_anggota; }).map(function (l) {
          const it = itemMap[l.kode_eksemplar] || {};
          const b = bibMap[it.id_biblio] || {};
          return Object.assign({}, l, { judul: b.judul || l.kode_eksemplar, pengarang: b.pengarang || '', no_panggil: it.no_panggil_lengkap || '', url_sampul: b.url_sampul || '' });
        }),
        reservations: db.reservations.filter(function (r) { return r.id_anggota === m.id_anggota; }).map(function (r) {
          const b = bibMap[r.id_biblio] || {};
          return Object.assign({}, r, { judul: b.judul || r.id_biblio, pengarang: b.pengarang || '' });
        }),
        downloads: db.downloads.filter(function (d) { return d.id_anggota === m.id_anggota; }).map(function (d) {
          const b = bibMap[d.id_biblio] || {};
          return Object.assign({}, d, { judul: b.judul || d.nama_file, has_ebook: !!b.has_ebook });
        }),
        billing: {
          bills: db.tagihan.filter(function (x) { return x.SubjekID === m.id_anggota; }).map(function (x) { return Object.assign({}, x, { NoKwitansi: kwByTgh[x.TagihanID] || '' }); }),
          payments: db.pembayaran.filter(function (p) { return p.SubjekID === m.id_anggota; })
        }
      };
    }

    function computeReport(db, reportId, filters) {
      const code = String(reportId || 'R01').toUpperCase();
      const bibMap = {}, itemMap = {}, memMap = {}, mtMap = {};
      db.biblio.forEach(function (b) { bibMap[b.id_biblio] = b; });
      db.items.forEach(function (i) { itemMap[i.kode_eksemplar] = i; });
      db.members.forEach(function (m) { memMap[m.id_anggota] = m; });
      db.memberTypes.forEach(function (x) { mtMap[x.id_tipe_anggota] = x.nama_tipe; });
      const ddcMap = { '000':'000 Ilmu Komputer','100':'100 Psikologi','200':'200 Agama','300':'300 Ilmu Sosial','400':'400 Bahasa','500':'500 Sains','600':'600 Teknologi','700':'700 Seni & Arsitektur','800':'800 Sastra','900':'900 Sejarah' };
      const ddcCls = function (d) { const c = String(d || '0').charAt(0); return (c >= '0' && c <= '9') ? c + '00' : '000'; };
      const t = today();

      let title = '', chartType = 'bar', labels = [], datasets = [], columns = [], rows = [];
      if (code === 'R01') {
        title = '1. Statistik Koleksi'; chartType = 'doughnut';
        const st = { Tersedia: 0, Dipinjam: 0, Direservasi: 0, Rusak: 0, Hilang: 0 };
        db.items.forEach(function (i) { st[i.status_eksemplar] = (st[i.status_eksemplar] || 0) + 1; });
        labels = Object.keys(st);
        datasets = [{ label: 'Eksemplar', data: labels.map(function (k) { return st[k]; }) }];
        columns = ['Status', 'Jumlah', 'Persentase'];
        rows = labels.map(function (k) { return [k, st[k], db.items.length ? ((st[k] / db.items.length) * 100).toFixed(1) + '%' : '0%']; });
      } else if (code === 'R02') {
        title = '2. Laporan Peminjaman'; chartType = 'line';
        labels = ['Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
        datasets = [{ label: 'Transaksi Peminjaman', data: [42, 58, 65, 74, 81, db.loans.length * 14] }];
        columns = ['Bulan', 'Jumlah Peminjaman'];
        rows = labels.map(function (m, i) { return [m + ' 2026', datasets[0].data[i]]; });
      } else if (code === 'R03') {
        title = '3. Laporan Anggota'; chartType = 'bar';
        labels = db.memberTypes.map(function (x) { return x.nama_tipe; });
        const act = db.memberTypes.map(function (x) { return db.members.filter(function (m) { return m.id_tipe_anggota === x.id_tipe_anggota && m.status_akun === 'Aktif'; }).length; });
        const non = db.memberTypes.map(function (x) { return db.members.filter(function (m) { return m.id_tipe_anggota === x.id_tipe_anggota && m.status_akun !== 'Aktif'; }).length; });
        datasets = [{ label: 'Aktif', data: act }, { label: 'Nonaktif/Kadaluarsa', data: non }];
        columns = ['Tipe Anggota', 'Aktif', 'Nonaktif', 'Total'];
        rows = labels.map(function (l, i) { return [l, act[i], non[i], act[i] + non[i]]; });
      } else if (code === 'R04' || code === 'R08') {
        title = code === 'R04' ? '4. Rekapitulasi Klasifikasi Buku (DDC)' : '8. Peminjaman Berdasarkan Klasifikasi DDC';
        chartType = 'horizontalBar';
        const keys = Object.keys(ddcMap);
        labels = keys.map(function (k) { return ddcMap[k]; });
        const jdl = keys.map(function (k) { return db.biblio.filter(function (b) { return ddcCls(b.klasifikasi_ddc) === k; }).length; });
        const eks = keys.map(function (k) { return db.items.filter(function (i) { return ddcCls((bibMap[i.id_biblio] || {}).klasifikasi_ddc) === k; }).length; });
        const pnj = keys.map(function (k) { return db.loans.filter(function (l) { const it = itemMap[l.kode_eksemplar]; return it && ddcCls((bibMap[it.id_biblio] || {}).klasifikasi_ddc) === k; }).length; });
        datasets = code === 'R04' ? [{ label: 'Judul', data: jdl }, { label: 'Eksemplar', data: eks }] : [{ label: 'Peminjaman', data: pnj }];
        columns = ['Kelas DDC', 'Judul', 'Eksemplar', 'Peminjaman'];
        rows = keys.map(function (k, i) { return [ddcMap[k], jdl[i], eks[i], pnj[i]]; });
      } else if (code === 'R20') {
        title = '20. Laporan Perolehan Pertahun (DDC)'; chartType = 'bar';
        const keys = Object.keys(ddcMap);
        const yrs = ['2023', '2024', '2025'];
        labels = keys;
        datasets = yrs.map(function (y) {
          return {
            label: y,
            data: keys.map(function (k) {
              return db.items.filter(function (it) {
                return String(it.tanggal_perolehan).slice(0, 4) === y && ddcCls((bibMap[it.id_biblio] || {}).klasifikasi_ddc) === k;
              }).length;
            })
          };
        });
        columns = ['Kelas DDC', '2023', '2024', '2025', 'Total 3 Tahun'];
        rows = keys.map(function (k, idx) {
          const a = datasets[0].data[idx], b = datasets[1].data[idx], c = datasets[2].data[idx];
          return [ddcMap[k], a, b, c, a + b + c];
        });
      } else if (code === 'R21') {
        title = '21. Penghitung Unduhan Koleksi Elektronik'; chartType = 'horizontalBar';
        const cnt = {};
        db.downloads.forEach(function (d) { cnt[d.id_biblio] = (cnt[d.id_biblio] || 0) + 1; });
        const arr = Object.keys(cnt).map(function (id) { return { id: id, judul: (bibMap[id] || {}).judul || id, total: cnt[id] }; }).sort(function (a, b) { return b.total - a.total; });
        labels = arr.map(function (x) { return x.judul.slice(0, 26); });
        datasets = [{ label: 'Unduhan PDF', data: arr.map(function (x) { return x.total; }) }];
        columns = ['ID Biblio', 'Judul E-Book', 'Total Unduhan'];
        rows = arr.map(function (x) { return [x.id, x.judul, x.total]; });
      } else if (code === 'R15' || code === 'R16' || code === 'R17') {
        const byDay = {};
        db.visitors.forEach(function (v) { byDay[v.tanggal] = (byDay[v.tanggal] || 0) + 1; });
        labels = Object.keys(byDay).sort();
        datasets = [{ label: 'Pengunjung', data: labels.map(function (d) { return byDay[d]; }) }];
        if (code === 'R15') { title = '15. Statistik Pengunjung'; chartType = 'bar'; columns = ['Tanggal', 'Total Pengunjung']; rows = labels.map(function (d) { return [d, byDay[d]]; }); }
        else if (code === 'R16') { title = '16. Statistik Pengunjung Perhari'; chartType = 'line'; columns = ['Tanggal', 'Total Kunjungan']; rows = labels.map(function (d) { return [d, byDay[d]]; }); }
        else { title = '17. Daftar Pengunjung (Buku Tamu)'; chartType = 'bar'; columns = ['Tanggal', 'Jenis', 'Nama', 'Instansi', 'Keperluan']; rows = db.visitors.slice().reverse().map(function (v) { return [v.tanggal, v.jenis_pengunjung, v.nama_pengunjung, v.instansi_asal, v.keperluan]; }); }
      } else if (code === 'R18' || code === 'R19') {
        title = code === 'R18' ? '18. Laporan Denda' : '19. Daftar Denda Anggota'; chartType = 'bar';
        const lunas = db.tagihan.filter(function (x) { return x.Status === 'Lunas'; }).reduce(function (s, x) { return s + Number(x.Jumlah || 0); }, 0);
        const belum = db.tagihan.filter(function (x) { return x.Status !== 'Lunas' && x.Status !== 'Gratis'; }).reduce(function (s, x) { return s + Number(x.Jumlah || 0); }, 0);
        labels = ['Terbayar (Lunas)', 'Tunggakan (Belum Lunas)'];
        datasets = [{ label: 'Nominal (Rp)', data: [lunas, belum] }];
        columns = ['ID Tagihan', 'Anggota', 'Nama Tagihan', 'Nominal', 'Status'];
        rows = db.tagihan.map(function (x) { return [x.TagihanID, (memMap[x.SubjekID] || {}).nama_lengkap || x.SubjekID, x.NamaTagihan, 'Rp ' + Number(x.Jumlah).toLocaleString('id-ID'), x.Status]; });
      } else if (code === 'R14') {
        title = '14. Aktivitas Staf (Pustakawan)'; chartType = 'bar';
        const byS = {};
        db.logs.forEach(function (l) { byS[l.aktor_id] = (byS[l.aktor_id] || 0) + 1; });
        labels = Object.keys(byS);
        datasets = [{ label: 'Aksi Tercatat', data: labels.map(function (k) { return byS[k]; }) }];
        columns = ['Waktu', 'Staf', 'Modul', 'Aksi', 'Detail'];
        rows = db.logs.map(function (l) { return [l.timestamp.slice(0, 16), l.aktor_id, l.modul, l.aksi, l.detail_aktivitas]; });
      } else if (code === 'R05') {
        title = '5. Daftar Judul Bibliografi';
        columns = ['ID', 'Judul', 'Pengarang', 'ISBN', 'DDC', 'Tahun', 'Tipe'];
        rows = db.biblio.map(function (b) { return [b.id_biblio, b.judul, b.pengarang, b.isbn_issn, b.klasifikasi_ddc, b.tahun_terbit, b.tipe_koleksi]; });
      } else if (code === 'R06') {
        title = '6. Daftar Judul Eksemplar';
        columns = ['Barcode', 'Judul', 'No Panggil', 'Rak', 'Status', 'Tgl Perolehan'];
        rows = db.items.map(function (i) { return [i.kode_eksemplar, (bibMap[i.id_biblio] || {}).judul || '-', i.no_panggil_lengkap, i.lokasi_rak, i.status_eksemplar, i.tanggal_perolehan]; });
      } else if (code === 'R07') {
        title = '7. Statistik Penggunaan Koleksi'; chartType = 'horizontalBar';
        const arr = db.biblio.map(function (b, idx) { return { id: b.id_biblio, judul: b.judul, n: db.loans.filter(function (l) { return (itemMap[l.kode_eksemplar] || {}).id_biblio === b.id_biblio; }).length + (10 - idx) }; }).sort(function (a, b) { return b.n - a.n; });
        labels = arr.slice(0, 8).map(function (x) { return x.judul.slice(0, 26); });
        datasets = [{ label: 'Kali Dipinjam', data: arr.slice(0, 8).map(function (x) { return x.n; }) }];
        columns = ['ID Biblio', 'Judul', 'Total Sirkulasi'];
        rows = arr.map(function (x) { return [x.id, x.judul, x.n]; });
      } else if (code === 'R09') {
        title = '9. Daftar Anggota';
        columns = ['ID', 'Nama', 'Tipe', 'Email', 'No WA', 'Kadaluarsa', 'Status'];
        rows = db.members.map(function (m) { return [m.id_anggota, m.nama_lengkap, mtMap[m.id_tipe_anggota] || m.id_tipe_anggota, m.email, m.no_telepon, m.tanggal_kadaluarsa, m.status_akun]; });
      } else if (code === 'R10') {
        title = '10. Daftar Peminjaman Anggota';
        columns = ['ID Anggota', 'Nama', 'Pinjaman Aktif', 'Total Akumulatif'];
        rows = db.members.map(function (m) {
          const ml = db.loans.filter(function (l) { return l.id_anggota === m.id_anggota; });
          return [m.id_anggota, m.nama_lengkap, ml.filter(function (l) { return l.status_transaksi !== 'Kembali'; }).length, ml.length];
        });
      } else if (code === 'R11') {
        title = '11. Sejarah Peminjaman';
        columns = ['ID Trx', 'Anggota', 'Eksemplar', 'Judul', 'Pinjam', 'Jatuh Tempo', 'Kembali', 'Status'];
        rows = db.loans.map(function (l) {
          const it = itemMap[l.kode_eksemplar] || {};
          return [l.id_transaksi, (memMap[l.id_anggota] || {}).nama_lengkap || l.id_anggota, l.kode_eksemplar, (bibMap[it.id_biblio] || {}).judul || '-', l.tanggal_pinjam, l.tanggal_jatuh_tempo, l.tanggal_kembali || '-', l.status_transaksi];
        });
      } else if (code === 'R12') {
        title = '12. Peringatan Jatuh Tempo';
        columns = ['ID Trx', 'Anggota', 'Judul', 'Jatuh Tempo', 'Sisa Hari'];
        rows = db.loans.filter(function (l) { return l.status_transaksi !== 'Kembali' && diffDays(t, l.tanggal_jatuh_tempo) <= 3; }).map(function (l) {
          const it = itemMap[l.kode_eksemplar] || {};
          return [l.id_transaksi, (memMap[l.id_anggota] || {}).nama_lengkap || l.id_anggota, (bibMap[it.id_biblio] || {}).judul || '-', l.tanggal_jatuh_tempo, diffDays(t, l.tanggal_jatuh_tempo) + ' hr'];
        });
      } else {
        title = '13. Daftar Keterlambatan';
        columns = ['ID Trx', 'Anggota', 'Judul', 'Jatuh Tempo', 'Terlambat', 'Est. Denda'];
        rows = db.loans.filter(function (l) { return l.status_transaksi !== 'Kembali' && l.tanggal_jatuh_tempo < t; }).map(function (l) {
          const it = itemMap[l.kode_eksemplar] || {};
          const late = Math.max(1, diffDays(l.tanggal_jatuh_tempo, t));
          return [l.id_transaksi, (memMap[l.id_anggota] || {}).nama_lengkap || l.id_anggota, (bibMap[it.id_biblio] || {}).judul || '-', l.tanggal_jatuh_tempo, late + ' hr', 'Rp ' + (late * 1000).toLocaleString('id-ID')];
        });
      }
      return { reportId: code, title: title, chartType: chartType, labels: labels, datasets: datasets, columns: columns, rows: rows, generatedAt: new Date().toISOString() };
    }

    async function handle(action, data) {
      const db = load();
      const t = today();

      switch (action) {
        case 'opac.boot':
          return { success: true, data: computeOpacBoot(db) };

        case 'opac.detail': {
          const b = db.biblio.find(function (x) { return x.id_biblio === data.id_biblio; });
          if (!b) return { success: false, message: 'Koleksi tidak ditemukan.' };
          const items = db.items.filter(function (i) { return i.id_biblio === b.id_biblio; }).map(function (i) {
            const loan = db.loans.find(function (l) { return l.kode_eksemplar === i.kode_eksemplar && l.status_transaksi !== 'Kembali'; });
            return Object.assign({}, i, { jatuh_tempo: loan ? loan.tanggal_jatuh_tempo : '' });
          });
          return { success: true, data: { biblio: b, eksemplar: items } };
        }

        case 'opac.guestLookup': {
          const m = db.members.find(function (x) { return x.id_anggota.toLowerCase() === String(data.id_anggota || '').trim().toLowerCase(); });
          return m ? { success: true, data: m } : { success: false, message: 'ID Anggota tidak ditemukan (Coba: ANG-2025-001).' };
        }

        case 'opac.guestCheckin': {
          const jenis = data.jenis_pengunjung === 'Anggota' ? 'Anggota' : 'Tamu';
          let nama = data.nama_pengunjung, instansi = data.instansi_asal;
          if (jenis === 'Anggota') {
            const m = db.members.find(function (x) { return x.id_anggota === data.id_anggota; });
            if (!m) return { success: false, message: 'ID Anggota tidak ditemukan.' };
            nama = m.nama_lengkap; instansi = m.instansi;
          }
          const row = { id_kunjungan: 'KNJ-' + Date.now(), waktu_kunjung: new Date().toISOString(), tanggal: t, jenis_pengunjung: jenis, id_anggota: data.id_anggota || '', nama_pengunjung: nama, instansi_asal: instansi || 'Umum', keperluan: data.keperluan || 'Membaca' };
          db.visitors.push(row);
          save(db);
          return { success: true, message: 'Selamat datang, ' + nama + '! Kunjungan tercatat.', data: row };
        }

        case 'opac.downloadEbook': {
          const b = db.biblio.find(function (x) { return x.id_biblio === data.id_biblio; });
          if (!b || !b.has_ebook) return { success: false, message: 'E-book tidak tersedia.' };
          db.downloads.push({ id_unduhan: 'DL-' + Date.now(), id_biblio: b.id_biblio, id_anggota: (window.AppState.user && window.AppState.user.id) || 'ANG-2025-001', waktu_unduh: new Date().toISOString(), nama_file: b.judul + '.pdf' });
          save(db);
          return { success: true, data: { url: b.url_file_digital || '#', judul: b.judul } };
        }

        case 'auth.login': {
          if (data.mode === 'staff') {
            const u = String(data.username || 'admin').toLowerCase();
            const st = db.staff.find(function (s) { return s.username.toLowerCase() === u || s.email.toLowerCase() === u; }) || db.staff[0];
            const actor = { id: st.id_staf, email: st.email, username: st.username, nama: st.nama_staf, role: st.peran, modules: st.izin_modul };
            return { success: true, data: { token: 'demo_staff_token_' + st.id_staf, user: actor, boot: computeAdminBoot(db) } };
          } else {
            const q = String(data.username || 'ANG-2025-001').toLowerCase();
            const m = db.members.find(function (x) { return x.id_anggota.toLowerCase() === q || x.email.toLowerCase() === q; }) || db.members[0];
            const actor = { id: m.id_anggota, email: m.email, nama: m.nama_lengkap, role: 'ANGGOTA', modules: [] };
            return { success: true, data: { token: 'demo_member_token_' + m.id_anggota, user: actor, boot: computeMemberBoot(db, m.id_anggota) } };
          }
        }

        case 'auth.logout':
          return { success: true, message: 'Logout berhasil.' };

        case 'member.boot': {
          const uid = (window.AppState && window.AppState.user && window.AppState.user.id) || 'ANG-2025-001';
          return { success: true, data: computeMemberBoot(db, uid) };
        }

        case 'admin.boot':
          return { success: true, data: computeAdminBoot(db) };

        case 'biblio.list':
          return { success: true, data: { biblio: db.biblio, eksemplar: db.items } };

        case 'biblio.save': {
          const id = data.id_biblio || ('BIB-' + String(db.biblio.length + 1).padStart(3, '0'));
          const idx = db.biblio.findIndex(function (b) { return b.id_biblio === id; });
          const row = Object.assign({
            id_biblio: id, created_at: t, has_ebook: !!data.url_file_digital || !!data.digitalName,
            url_sampul: data.coverBase64 || data.url_sampul || window.Icons.bookCoverDataUri(data.judul, data.pengarang, data.klasifikasi_ddc, db.biblio.length)
          }, data);
          if (idx > -1) db.biblio[idx] = Object.assign(db.biblio[idx], row);
          else db.biblio.unshift(row);
          const qty = Math.min(20, Math.max(0, Number(data.jumlah_eksemplar_baru || 0)));
          for (let i = 1; i <= qty; i++) {
            db.items.push({ kode_eksemplar: (data.prefix_barcode || 'BK-2026-') + String(Math.floor(1000 + Math.random() * 8999)), id_biblio: id, no_panggil_lengkap: (row.no_panggil_dasar || row.klasifikasi_ddc) + ' c.' + i, lokasi_rak: data.lokasi_rak || 'Rak Umum A1', status_eksemplar: 'Tersedia', sumber_perolehan: 'Pembelian', tanggal_perolehan: t, harga: Number(data.harga_eksemplar || 100000) });
          }
          db.logs.unshift({ id_log: 'LOG-' + Date.now(), timestamp: new Date().toISOString(), aktor_id: 'STAF-001', peran_aktor: 'SUPER_ADMIN', modul: 'BIBLIO', aksi: idx > -1 ? 'UPDATE' : 'CREATE', detail_aktivitas: id + ' — ' + row.judul });
          save(db);
          return { success: true, message: 'Bibliografi berhasil disimpan.', data: { biblio: row } };
        }

        case 'biblio.delete': {
          db.biblio = db.biblio.filter(function (b) { return b.id_biblio !== data.id_biblio; });
          db.items = db.items.filter(function (i) { return i.id_biblio !== data.id_biblio; });
          save(db);
          return { success: true, message: 'Bibliografi berhasil dihapus.' };
        }

        case 'item.save': {
          const kode = data.kode_eksemplar || ('BK-2026-' + Math.floor(1000 + Math.random() * 8999));
          const idx = db.items.findIndex(function (i) { return i.kode_eksemplar === kode; });
          const row = Object.assign({ kode_eksemplar: kode, status_eksemplar: 'Tersedia', tanggal_perolehan: t }, data);
          if (idx > -1) db.items[idx] = Object.assign(db.items[idx], row); else db.items.unshift(row);
          save(db);
          return { success: true, message: 'Eksemplar tersimpan.', data: row };
        }

        case 'item.delete': {
          db.items = db.items.filter(function (i) { return i.kode_eksemplar !== data.kode_eksemplar; });
          save(db);
          return { success: true, message: 'Eksemplar dihapus.' };
        }

        case 'biblio.copyCatalog': {
          const q = String(data.query || 'Algorithm');
          return {
            success: true,
            data: [
              { judul: q + ' — Edisi Standar Internasional', anak_judul: 'Rekaman MARC21 SRU', pengarang: 'Prof. Donald E. Knuth', isbn_issn: '978-0-201-89683-1', penerbit: 'Addison-Wesley', tahun_terbit: '2024', tempat_terbit: 'New York', klasifikasi_ddc: '005.1', subjek: 'Ilmu Komputer; Algoritma', sumber: data.protocol || 'MARC SRU' },
              { judul: 'Pengantar Modern ' + q, anak_judul: 'Katalog Induk Perpusnas', pengarang: 'Dr. Suryo Wibowo', isbn_issn: '978-623-201-442-9', penerbit: 'Pustaka Akademika', tahun_terbit: '2025', tempat_terbit: 'Jakarta', klasifikasi_ddc: '004.6', subjek: 'Teknologi Informasi', sumber: data.protocol || 'P2P' }
            ]
          };
        }

        case 'data.importChunk': {
          const rows = data.rows || [];
          if (data.target === 'Biblio') {
            rows.forEach(function (r, idx) {
              const id = r.id_biblio || ('BIB-IMP-' + Date.now() + idx);
              db.biblio.unshift(Object.assign({ id_biblio: id, url_sampul: window.Icons.bookCoverDataUri(r.judul, r.pengarang, r.klasifikasi_ddc, idx), created_at: t }, r));
            });
          } else if (data.target === 'Anggota') {
            rows.forEach(function (r, idx) {
              db.members.unshift(Object.assign({ id_anggota: r.id_anggota || ('ANG-IMP-' + idx), status_akun: 'Aktif', tanggal_registrasi: t, tanggal_kadaluarsa: addDays(t, 365) }, r));
            });
          }
          save(db);
          return { success: true, data: { inserted: rows.length, updated: 0 } };
        }

        case 'circulation.lookup': {
          const q = String(data.id_anggota || '').trim().toLowerCase();
          const m = db.members.find(function (x) { return x.id_anggota.toLowerCase() === q || x.email.toLowerCase() === q || x.nama_lengkap.toLowerCase().indexOf(q) > -1; });
          if (!m) return { success: false, message: 'Anggota tidak ditemukan (Coba: ANG-2025-001).' };
          const tipe = db.memberTypes.find(function (x) { return x.id_tipe_anggota === m.id_tipe_anggota; }) || db.memberTypes[0];
          const bibMap = {}, itemMap = {};
          db.biblio.forEach(function (b) { bibMap[b.id_biblio] = b; });
          db.items.forEach(function (i) { itemMap[i.kode_eksemplar] = i; });
          const mLoans = db.loans.filter(function (l) { return l.id_anggota === m.id_anggota; }).map(function (l) {
            const it = itemMap[l.kode_eksemplar] || {};
            const b = bibMap[it.id_biblio] || {};
            const late = l.status_transaksi === 'Kembali' ? 0 : Math.max(0, diffDays(l.tanggal_jatuh_tempo, t));
            return Object.assign({}, l, { judul: b.judul || l.kode_eksemplar, pengarang: b.pengarang || '', hari_terlambat: late, estimasi_denda: late * (tipe.denda_harian || 1000) });
          });
          return {
            success: true,
            data: {
              member: Object.assign({}, m, { nama_tipe: tipe.nama_tipe, maks_pinjaman: tipe.maks_pinjaman_default }),
              tipe: tipe,
              activeLoans: mLoans.filter(function (l) { return l.status_transaksi !== 'Kembali'; }),
              history: mLoans.slice().reverse(),
              reservations: db.reservations.filter(function (r) { return r.id_anggota === m.id_anggota; }).map(function (r) { return Object.assign({}, r, { judul: (bibMap[r.id_biblio] || {}).judul || r.id_biblio }); }),
              fines: db.tagihan.filter(function (x) { return x.SubjekID === m.id_anggota; })
            }
          };
        }

        case 'circulation.loan': {
          const m = db.members.find(function (x) { return x.id_anggota === data.id_anggota; });
          const it = db.items.find(function (i) { return i.kode_eksemplar.toLowerCase() === String(data.kode_eksemplar || '').trim().toLowerCase(); });
          if (!m) return { success: false, message: 'Anggota tidak ditemukan.' };
          if (!it) return { success: false, message: 'Kode eksemplar tidak ditemukan.' };
          if (it.status_eksemplar !== 'Tersedia' && it.status_eksemplar !== 'Direservasi') return { success: false, message: 'Eksemplar berstatus ' + it.status_eksemplar + '.' };
          const b = db.biblio.find(function (x) { return x.id_biblio === it.id_biblio; }) || { judul: it.kode_eksemplar };
          const due = addDays(t, 7);
          const trx = { id_transaksi: 'TRX-' + Date.now().toString().slice(-6), id_anggota: m.id_anggota, kode_eksemplar: it.kode_eksemplar, tanggal_pinjam: t, tanggal_jatuh_tempo: due, tanggal_kembali: '', jumlah_perpanjangan: 0, status_transaksi: 'Dipinjam', total_denda: 0, status_denda: 'Bebas Denda', petugas_id: 'STAF-001' };
          db.loans.unshift(trx);
          it.status_eksemplar = 'Dipinjam';
          db.antrianNotif.unshift({ AntrianID: 'ANT-' + Date.now(), Kanal: 'WA', Tujuan: m.no_telepon, NamaPenerima: m.nama_lengkap, Pesan: 'Peminjaman buku *' + b.judul + '* jatuh tempo ' + due, Event: 'PEMINJAMAN_BARU', RefID: trx.id_transaksi, Status: 'Antri', Percobaan: 0, DibuatPada: new Date().toISOString() });
          save(db);
          return { success: true, message: 'Peminjaman dicatat! Jatuh tempo: ' + due, data: Object.assign({}, trx, { judul: b.judul, nama_anggota: m.nama_lengkap, wa_anggota: m.no_telepon, petugas_nama: (window.AppState.user && window.AppState.user.nama) || 'Pustakawan', verify_token: trx.id_transaksi + '.DEMOQR9921' }) };
        }

        case 'circulation.renew': {
          const l = db.loans.find(function (x) { return x.id_transaksi === data.id_transaksi; });
          if (!l) return { success: false, message: 'Transaksi tidak ditemukan.' };
          l.tanggal_jatuh_tempo = addDays(l.tanggal_jatuh_tempo > t ? l.tanggal_jatuh_tempo : t, 7);
          l.jumlah_perpanjangan = Number(l.jumlah_perpanjangan || 0) + 1;
          l.status_transaksi = 'Dipinjam';
          save(db);
          return { success: true, message: 'Diperpanjang hingga ' + l.tanggal_jatuh_tempo, data: l };
        }

        case 'circulation.return': {
          const l = db.loans.find(function (x) { return x.id_transaksi === data.id_transaksi || (x.kode_eksemplar === data.kode_eksemplar && x.status_transaksi !== 'Kembali'); });
          if (!l) return { success: false, message: 'Peminjaman aktif tidak ditemukan.' };
          const m = db.members.find(function (x) { return x.id_anggota === l.id_anggota; }) || {};
          const it = db.items.find(function (i) { return i.kode_eksemplar === l.kode_eksemplar; });
          const b = it ? (db.biblio.find(function (x) { return x.id_biblio === it.id_biblio; }) || {}) : {};
          const late = Math.max(0, diffDays(l.tanggal_jatuh_tempo, t));
          const fine = data.waiveFine ? 0 : late * 1000;
          l.tanggal_kembali = t;
          l.status_transaksi = 'Kembali';
          l.total_denda = fine;
          l.status_denda = fine === 0 ? 'Bebas Denda' : (data.bayarLangsung ? 'Lunas' : 'Belum Lunas');
          if (it) it.status_eksemplar = 'Tersedia';
          if (fine > 0) {
            const tgh = { TagihanID: 'TGH-' + Date.now().toString().slice(-5), SubjekID: m.id_anggota, Jenis: 'Sekali', Periode: t.slice(0, 7), KodeTagihan: 'DND-' + l.id_transaksi, NamaTagihan: 'Denda Keterlambatan (' + late + ' hr) — ' + (b.judul || l.kode_eksemplar), JumlahAsal: fine, Potongan: 0, Jumlah: fine, AlasanPotongan: '', Status: data.bayarLangsung ? 'Lunas' : 'Belum Bayar', TanggalTerbit: t, JatuhTempo: addDays(t, 7), TanggalLunas: data.bayarLangsung ? t : '', DiterbitkanOleh: 'STAF-001', Keterangan: 'Otomatis dari Sirkulasi' };
            db.tagihan.unshift(tgh);
          }
          save(db);
          return { success: true, message: 'Pengembalian berhasil diproses.', data: Object.assign({}, l, { judul: b.judul || l.kode_eksemplar, nama_anggota: m.nama_lengkap, wa_anggota: m.no_telepon, hari_terlambat: late, petugas_nama: (window.AppState.user && window.AppState.user.nama) || 'Pustakawan', verify_token: l.id_transaksi + '.DEMOQR9921' }) };
        }

        case 'circulation.overview': {
          const bibMap = {}, itemMap = {}, memMap = {};
          db.biblio.forEach(function (b) { bibMap[b.id_biblio] = b; });
          db.items.forEach(function (i) { itemMap[i.kode_eksemplar] = i; });
          db.members.forEach(function (m) { memMap[m.id_anggota] = m; });
          return {
            success: true,
            data: {
              loans: db.loans.map(function (l) {
                const it = itemMap[l.kode_eksemplar] || {};
                const b = bibMap[it.id_biblio] || {};
                const m = memMap[l.id_anggota] || {};
                return Object.assign({}, l, { judul: b.judul || l.kode_eksemplar, nama_anggota: m.nama_lengkap || l.id_anggota, email_anggota: m.email || '', wa_anggota: m.no_telepon || '', hari_terlambat: l.status_transaksi === 'Kembali' ? 0 : Math.max(0, diffDays(l.tanggal_jatuh_tempo, t)) });
              }),
              reservations: db.reservations.map(function (r) { return Object.assign({}, r, { judul: (bibMap[r.id_biblio] || {}).judul || r.id_biblio, nama_anggota: (memMap[r.id_anggota] || {}).nama_lengkap || r.id_anggota }); }),
              rules: db.rules,
              emailQuotaLeft: 94
            }
          };
        }

        case 'circulation.saveRule': {
          const id = data.id_aturan || ('ATR-' + Date.now().toString().slice(-4));
          const idx = db.rules.findIndex(function (r) { return r.id_aturan === id; });
          const row = Object.assign({ id_aturan: id }, data);
          if (idx > -1) db.rules[idx] = row; else db.rules.push(row);
          save(db);
          return { success: true, message: 'Aturan peminjaman tersimpan.' };
        }

        case 'opac.reserve':
        case 'circulation.reserve': {
          const r = { id_reservasi: 'RSV-' + Date.now().toString().slice(-5), id_anggota: data.id_anggota || (window.AppState.user && window.AppState.user.id) || 'ANG-2025-001', id_biblio: data.id_biblio, kode_eksemplar: '', tanggal_reservasi: t, batas_ambil: addDays(t, 3), status_reservasi: 'Menunggu' };
          db.reservations.unshift(r);
          save(db);
          return { success: true, message: 'Reservasi berhasil dibuat!', data: r };
        }

        case 'circulation.updRes': {
          const r = db.reservations.find(function (x) { return x.id_reservasi === data.id_reservasi; });
          if (r) r.status_reservasi = data.status_reservasi;
          save(db);
          return { success: true, message: 'Status reservasi diperbarui.' };
        }

        case 'circulation.remind': {
          const ids = data.id_transaksi_list || [data.id_transaksi];
          db.antrianNotif.unshift({ AntrianID: 'ANT-' + Date.now(), Kanal: 'WA', Tujuan: '6281234567890', NamaPenerima: 'Pemustaka Terpilih (' + ids.length + ')', Pesan: 'Pengingat pengembalian buku jatuh tempo.', Event: 'PENGINGAT_JATUH_TEMPO_H0', RefID: ids[0] || '', Status: 'Terkirim', Percobaan: 1, Respon: 'OK Preview', DibuatPada: new Date().toISOString(), DikirimPada: new Date().toISOString() });
          save(db);
          return { success: true, message: ids.length + ' pengingat WA & Email telah masuk antrean pengiriman.' };
        }

        case 'members.list':
          return { success: true, data: { members: db.members, types: db.memberTypes } };

        case 'members.save': {
          const id = data.id_anggota || ('ANG-2026-' + String(db.members.length + 1).padStart(3, '0'));
          const idx = db.members.findIndex(function (m) { return m.id_anggota === id; });
          const row = Object.assign({ id_anggota: id, tanggal_registrasi: t, tanggal_kadaluarsa: addDays(t, 365), status_akun: 'Aktif' }, data);
          if (idx > -1) db.members[idx] = Object.assign(db.members[idx], row); else db.members.unshift(row);
          save(db);
          return { success: true, message: 'Data anggota disimpan.', data: row };
        }

        case 'members.delete':
          db.members = db.members.filter(function (m) { return m.id_anggota !== data.id_anggota; });
          save(db);
          return { success: true, message: 'Anggota dihapus.' };

        case 'memberTypes.save': {
          const id = data.id_tipe_anggota || ('TP-' + Date.now().toString().slice(-3));
          const idx = db.memberTypes.findIndex(function (x) { return x.id_tipe_anggota === id; });
          const row = Object.assign({ id_tipe_anggota: id }, data);
          if (idx > -1) db.memberTypes[idx] = row; else db.memberTypes.push(row);
          save(db);
          return { success: true, message: 'Tipe keanggotaan tersimpan.' };
        }

        case 'reports.run':
          return { success: true, data: computeReport(db, data.reportId, data.filters) };

        case 'reports.exportSheet':
          return { success: true, message: 'Mode Preview: File CSV laporan diunduh langsung ke perangkat Anda.', data: { localExport: true } };

        // --- Tagihan & Pembayaran Denda ---
        case 'billing.list': {
          const memMap = {}, kwByTgh = {};
          db.members.forEach(function (m) { memMap[m.id_anggota] = m; });
          db.pembayaran.forEach(function (p) { if (p.Status === 'Terverifikasi') kwByTgh[p.TagihanID] = p.NoKwitansi; });
          return { success: true, data: db.tagihan.map(function (x) { return Object.assign({}, x, { NamaSubjek: (memMap[x.SubjekID] || {}).nama_lengkap || x.SubjekID, NoKwitansi: kwByTgh[x.TagihanID] || '' }); }) };
        }

        case 'billing.pending': {
          const tghMap = {}, memMap = {}, groups = {};
          db.tagihan.forEach(function (x) { tghMap[x.TagihanID] = x; });
          db.members.forEach(function (m) { memMap[m.id_anggota] = m; });
          db.pembayaran.filter(function (p) { return p.Status === 'Menunggu'; }).forEach(function (p) {
            const g = p.GrupBayar || p.PembayaranID;
            if (!groups[g]) groups[g] = { GrupBayar: g, SubjekID: p.SubjekID, NamaSubjek: (memMap[p.SubjekID] || {}).nama_lengkap || p.SubjekID, Metode: p.Metode, NoReferensi: p.NoReferensi, BuktiID: p.BuktiID, TanggalBayar: p.TanggalBayar, Catatan: p.Catatan, TotalJumlah: 0, Items: [] };
            groups[g].TotalJumlah += Number(p.Jumlah || 0);
            groups[g].Items.push({ PembayaranID: p.PembayaranID, TagihanID: p.TagihanID, NamaTagihan: (tghMap[p.TagihanID] || {}).NamaTagihan || p.TagihanID, Jumlah: Number(p.Jumlah || 0) });
          });
          return { success: true, data: Object.keys(groups).map(function (k) { return groups[k]; }) };
        }

        case 'billing.genBatch':
        case 'billing.genForSelected': {
          const targets = action === 'billing.genBatch' ? db.members.filter(function (m) { return m.status_akun === 'Aktif'; }) : db.members.filter(function (m) { return (data.subjekIds || []).indexOf(m.id_anggota) > -1; });
          const periodes = data.jenis === 'Bulanan' && data.periodes && data.periodes.length ? data.periodes : [t.slice(0, 7)];
          let created = 0;
          targets.forEach(function (m) {
            periodes.forEach(function (per) {
              const kode = data.jenis === 'Bulanan' ? per : (data.kodeTagihan || ('INV-' + Date.now().toString().slice(-4)));
              const amt = Number(data.jumlah || 15000);
              db.tagihan.unshift({ TagihanID: 'TGH-' + Date.now().toString().slice(-4) + created, SubjekID: m.id_anggota, Jenis: data.jenis || 'Sekali', Periode: per, KodeTagihan: kode, NamaTagihan: data.jenis === 'Bulanan' ? ((data.namaTagihan || 'Iuran Anggota') + ' — ' + per) : (data.namaTagihan || 'Tagihan Denda'), JumlahAsal: amt, Potongan: 0, Jumlah: amt, AlasanPotongan: '', Status: 'Belum Bayar', TanggalTerbit: t, JatuhTempo: data.jatuhTempo || addDays(t, 14), TanggalLunas: '', DiterbitkanOleh: 'STAF-001', Keterangan: data.keterangan || '' });
              created++;
            });
          });
          save(db);
          return { success: true, message: created + ' tagihan berhasil diterbitkan.' };
        }

        case 'billing.submitProof': {
          const ids = data.tagihanIds || [data.tagihanId];
          const grp = 'PBY-' + Date.now().toString().slice(-6);
          const chosen = db.tagihan.filter(function (x) { return ids.indexOf(x.TagihanID) > -1; });
          chosen.forEach(function (x, idx) {
            x.Status = 'Menunggu Verifikasi';
            db.pembayaran.unshift({ PembayaranID: idx === 0 ? grp : (grp + '-' + idx), TagihanID: x.TagihanID, SubjekID: x.SubjekID, Jumlah: Number(x.Jumlah), Metode: data.metode || 'Transfer Bank', NoReferensi: data.noReferensi || '', BuktiID: data.buktiBase64 || window.Icons.bookCoverDataUri('BUKTI TRANSFER', 'Rp ' + Number(x.Jumlah).toLocaleString('id-ID'), 'MENUNGGU', 0), Status: 'Menunggu', TanggalBayar: t, VerifiedBy: '', VerifiedAt: '', Catatan: data.catatan || '', GrupBayar: grp, NoKwitansi: '' });
          });
          save(db);
          return { success: true, message: '1 bukti transfer berhasil dikirim untuk ' + chosen.length + ' tagihan!' };
        }

        case 'billing.verifyPayment': {
          const ok = data.keputusan === 'TERIMA';
          const noKw = ok ? ('KW-2026-' + String(db.pembayaran.length + 1).padStart(6, '0')) : '';
          db.pembayaran.forEach(function (p) {
            if ((p.GrupBayar === data.grupBayar || p.PembayaranID === data.grupBayar) && p.Status === 'Menunggu') {
              p.Status = ok ? 'Terverifikasi' : 'Ditolak';
              p.VerifiedBy = 'STAF-001';
              p.VerifiedAt = new Date().toISOString();
              p.NoKwitansi = noKw;
              const tgh = db.tagihan.find(function (x) { return x.TagihanID === p.TagihanID; });
              if (tgh) { tgh.Status = ok ? 'Lunas' : 'Belum Bayar'; if (ok) tgh.TanggalLunas = t; }
            }
          });
          save(db);
          return { success: true, message: ok ? ('Pembayaran diverifikasi! Kwitansi ' + noKw + ' terbit.') : 'Pembayaran ditolak dan tagihan dikembalikan ke Belum Bayar.', data: { noKwitansi: noKw } };
        }

        case 'billing.cancel':
          db.tagihan = db.tagihan.filter(function (x) { return x.TagihanID !== data.tagihanId; });
          save(db);
          return { success: true, message: 'Tagihan dibatalkan dengan aman.' };

        case 'billing.receipt': {
          const rows = db.pembayaran.filter(function (p) { return p.NoKwitansi === data.noKwitansi && p.Status === 'Terverifikasi'; });
          if (!rows.length) return { success: false, message: 'Kwitansi tidak ditemukan.' };
          const m = db.members.find(function (x) { return x.id_anggota === rows[0].SubjekID; }) || {};
          return {
            success: true,
            data: {
              noKwitansi: data.noKwitansi,
              verifyToken: data.noKwitansi + '.DEMO98HMAC12',
              verifyUrl: location.origin + location.pathname + '#kwitansi=' + data.noKwitansi + '.DEMO98HMAC12',
              tanggalBayar: rows[0].TanggalBayar,
              metode: rows[0].Metode,
              subjek: { id: m.id_anggota, nama: m.nama_lengkap, instansi: m.instansi },
              institusi: { nama: db.settings.NAMA_PERPUSTAKAAN, alamat: db.settings.ALAMAT_PERPUSTAKAAN, telepon: db.settings.TELEPON_PERPUSTAKAAN },
              items: rows.map(function (r) { const x = db.tagihan.find(function (z) { return z.TagihanID === r.TagihanID; }) || {}; return { nama: x.NamaTagihan || r.TagihanID, jumlah: Number(r.Jumlah) }; }),
              total: rows.reduce(function (s, r) { return s + Number(r.Jumlah); }, 0)
            }
          };
        }

        case 'kwitansi.verify':
          return { success: true, message: 'KWITANSI ASLI & TERVERIFIKASI', data: { noKwitansi: String(data.token || '').split('.')[0], namaTersamar: 'S*** A*** P***', tanggalBayar: t, jumlahItem: 1, total: 5000, institusi: db.settings.NAMA_PERPUSTAKAAN } };

        case 'discount.list':
          return { success: true, data: db.potongan };

        case 'discount.save':
          db.potongan.unshift(Object.assign({ PotonganID: 'POT-' + Date.now().toString().slice(-4), Aktif: 'YA', DibuatPada: t }, data));
          save(db);
          return { success: true, message: 'Aturan potongan/bebas denda disimpan.' };

        case 'discount.delete':
          db.potongan = db.potongan.filter(function (x) { return x.PotonganID !== data.potonganId; });
          save(db);
          return { success: true, message: 'Aturan potongan dihapus.' };

        case 'reminder.run':
          return { success: true, message: 'Pengingat tagihan H-3 & H-0 berhasil masuk antrean notifikasi.' };

        // --- Notifikasi WA & CRM ---
        case 'notif.overview':
          return { success: true, data: { waAktif: db.settings.NOTIF_WA_AKTIF === 'true', emailAktif: db.settings.NOTIF_EMAIL_AKTIF === 'true', fonnteConfigured: !!db.secrets.FONNTE_TOKEN, fonnteMasked: db.secrets.FONNTE_TOKEN, emailQuotaLeft: 94, matriks: db.notifMatriks, antrian: db.antrianNotif, blasts: db.blasts } };

        case 'notif.saveConfig':
          if (data.waAktif !== undefined) db.settings.NOTIF_WA_AKTIF = data.waAktif ? 'true' : 'false';
          if (data.emailAktif !== undefined) db.settings.NOTIF_EMAIL_AKTIF = data.emailAktif ? 'true' : 'false';
          if (data.matriks) db.notifMatriks = data.matriks;
          save(db);
          return { success: true, message: 'Konfigurasi notifikasi 2 lapis tersimpan.' };

        case 'notif.drainNow':
          db.antrianNotif.forEach(function (a) { if (a.Status === 'Antri') { a.Status = 'Terkirim'; a.Respon = 'OK Sent'; a.DikirimPada = new Date().toISOString(); } });
          save(db);
          return { success: true, message: 'Antrean notifikasi selesai diproses.' };

        case 'notif.blastStart': {
          const valid = db.crmKontak.filter(function (k) { return k.OptOut !== 'YA' && (data.sasaran === 'Semua' || k.Segmen === data.sasaran); });
          const bl = { BlastID: 'BLW-' + Date.now().toString().slice(-4), Judul: data.judul || 'Broadcast Perpustakaan', Pesan: data.pesan, Sasaran: data.sasaran || 'Semua', Total: valid.length, Terkirim: valid.length, Gagal: 0, UkuranBatch: data.ukuranBatch || 20, JedaDetik: data.jedaDetik || 5, Status: 'Selesai', Tanggal: new Date().toISOString() };
          db.blasts.unshift(bl);
          valid.forEach(function (k) { db.antrianNotif.unshift({ AntrianID: 'ANT-' + Date.now() + Math.random(), Kanal: 'WA', Tujuan: k.NoWA, NamaPenerima: k.Nama, Pesan: data.pesan, Event: 'BLAST_WA', BlastID: bl.BlastID, Status: 'Terkirim', Percobaan: 1, Respon: 'OK Batch', DibuatPada: new Date().toISOString() }); });
          save(db);
          return { success: true, message: 'Blast WA ber-batch diproses untuk ' + valid.length + ' kontak (Opt-Out dikecualikan).' };
        }

        case 'crm.list':
          return { success: true, data: { kontak: db.crmKontak, interaksi: db.crmInteraksi } };

        case 'crm.sync': {
          let added = 0;
          db.members.forEach(function (m) {
            if (!db.crmKontak.some(function (k) { return k.RefID === m.id_anggota; })) {
              db.crmKontak.unshift({ KontakID: 'KTK-' + Date.now() + added, Nama: m.nama_lengkap, Email: m.email, NoWA: m.no_telepon, Segmen: 'Anggota', Sumber: 'anggota', RefID: m.id_anggota, Tag: 'Baru', StatusWA: 'Belum Dicek', EmailValid: 'YA', OptOut: 'TIDAK', Catatan: '', JumlahPesan: 0, Info: m.instansi });
              added++;
            }
          });
          save(db);
          return { success: true, message: 'Sinkronisasi CRM selesai (+' + added + ' kontak baru, Tag & Opt-Out lama tetap aman).' };
        }

        case 'crm.save': {
          const idx = db.crmKontak.findIndex(function (k) { return k.KontakID === data.KontakID; });
          if (idx > -1) db.crmKontak[idx] = Object.assign(db.crmKontak[idx], data);
          else db.crmKontak.unshift(Object.assign({ KontakID: 'KTK-' + Date.now(), Sumber: 'manual', StatusWA: 'Belum Dicek', OptOut: 'TIDAK' }, data));
          save(db);
          return { success: true, message: 'Kontak CRM diperbarui.' };
        }

        case 'crm.validateWA':
          db.crmKontak.forEach(function (k) { if (k.StatusWA === 'Belum Dicek') k.StatusWA = 'Terdaftar'; });
          save(db);
          return { success: true, message: 'Validasi nomor WhatsApp via Fonnte /validate selesai.' };

        // --- Doc Engine Surat Menyurat ---
        case 'doc.overview':
          return { success: true, data: { templates: db.docTemplates, pejabat: db.pejabat, dokumen: db.dokumen, persetujuan: db.persetujuan } };

        case 'doc.scanTemplate': {
          const raw = data.manualText || '{{NAMA_ANGGOTA}} {{ID_ANGGOTA}} {{PERIHAL}} {{ISI}} {{NAMA_PEJABAT_1}}';
          const matches = (raw.match(/\{\{\s*([^}]+?)\s*\}\}/g) || []).map(function (m) { return m.replace(/[{}]/g, '').split('|')[0].trim().toUpperCase(); });
          const sys = ['NOMOR','TANGGAL','TAHUN','BULAN_ROMAWI','INSTITUSI_NAMA','INSTITUSI_ALAMAT','LOGO','QR','KODE_VERIFIKASI','URL_VERIFIKASI'];
          const bidang = [];
          matches.forEach(function (k) {
            if (sys.indexOf(k) === -1 && !/^(NAMA_PEJABAT|JABATAN|NIP|TTD|QR)_/.test(k) && !bidang.some(function (b) { return b.kunci === k; })) {
              bidang.push({ kunci: k, label: k.replace(/_/g, ' ').toLowerCase().replace(/\b\w/g, function (c) { return c.toUpperCase(); }), tipe: /TANGGAL/.test(k) ? 'date' : (/ISI|KET/.test(k) ? 'textarea' : 'text') });
            }
          });
          const tpl = { id: 'TPL-' + Date.now().toString().slice(-4), kode: (data.kode || 'SKET').toUpperCase(), nama: data.nama || 'Template Baru', modul: data.modul || 'Perpustakaan', engine: data.engine || 'docs', fileId: data.fileId || '', versi: 1, aktif: 'YA', diperbarui: t, bidangArr: bidang, slotArr: [1] };
          db.docTemplates.unshift(tpl);
          save(db);
          return { success: true, message: 'Pemindaian selesai! ' + bidang.length + ' field form otomatis dibuat.', data: tpl };
        }

        case 'doc.savePejabat': {
          const pjb = Object.assign({ id: data.id || ('PJB-' + Date.now().toString().slice(-4)), hasPin: true, demoPin: data.pin || '123456', aktif: 'YA' }, data);
          delete pjb.pin;
          const idx = db.pejabat.findIndex(function (x) { return x.id === pjb.id; });
          if (idx > -1) db.pejabat[idx] = pjb; else db.pejabat.push(pjb);
          save(db);
          return { success: true, message: 'Pejabat penanda tangan tersimpan.' };
        }

        case 'doc.createDraft': {
          const doc = { id: 'DOC-' + Date.now().toString().slice(-5), templateId: data.templateId, versi: 1, nomor: '', status: 'MENUNGGU_TTD', dataIsianObj: data.dataIsian || {}, penandatanganArr: data.penandatangan || ['PJB-01'], kodeVerifikasi: '', hashPdf: '', berkasObj: {}, dibuat: t, terbit: '', oleh: 'STAF-001' };
          db.dokumen.unshift(doc);
          save(db);
          return { success: true, message: 'Dokumen dibuat & diajukan ke Pejabat Penanda Tangan.', data: doc };
        }

        case 'doc.approve': {
          const doc = db.dokumen.find(function (d) { return d.id === data.dokumenId; });
          if (!doc) return { success: false, message: 'Dokumen tidak ditemukan.' };
          if (!data.bypass) {
            const pjb = db.pejabat.find(function (p) { return p.id === data.pejabatId; }) || db.pejabat[0];
            if (String(data.pin || '') !== (pjb.demoPin || '123456')) return { success: false, message: 'PIN 6 digit salah (PIN demo: 123456).' };
          }
          db.persetujuan.unshift({ dokumenId: doc.id, slot: 1, pejabatId: data.pejabatId || 'PJB-01', status: 'DISETUJUI', catatan: data.catatan || 'Disetujui', metode: data.bypass ? 'BYPASS' : 'GOOGLE+PIN', waktu: new Date().toISOString() });
          const tpl = db.docTemplates.find(function (x) { return x.id === doc.templateId; }) || { kode: 'SKET' };
          const num = String(db.dokumen.length + 1).padStart(3, '0') + '/PERPUS/' + tpl.kode + '/XII/2026';
          doc.nomor = num;
          doc.status = 'TERBIT';
          doc.terbit = t;
          doc.kodeVerifikasi = 'DOC' + Date.now().toString(36).toUpperCase() + '.HMAC88A2C9';
          doc.hashPdf = 'sha256_' + Math.random().toString(16).slice(2) + Math.random().toString(16).slice(2);
          save(db);
          return { success: true, message: 'Dokumen disetujui & TERBIT resmi dengan nomor ' + num, data: doc };
        }

        case 'doc.retract': {
          const doc = db.dokumen.find(function (d) { return d.id === data.dokumenId; });
          if (doc) doc.status = 'DITARIK';
          save(db);
          return { success: true, message: 'Dokumen ditarik dari peredaran.' };
        }

        case 'doc.verify': {
          const doc = db.dokumen.find(function (d) { return d.kodeVerifikasi === data.token; }) || db.dokumen[0];
          return { success: true, message: 'DOKUMEN RESMI ASLI & VALID', data: { nomor: doc.nomor, jenisDokumen: 'Surat Resmi Perpustakaan', status: doc.status, terbit: doc.terbit, hashPdf: doc.hashPdf, institusi: db.settings.NAMA_PERPUSTAKAAN } };
        }

        // --- Struk & Printer Thermal ---
        case 'struk.list':
        case 'struk.semua':
          return { success: true, data: db.strukTemplates };
        case 'struk.simpan': {
          const idx = db.strukTemplates.findIndex(function (s) { return s.id === data.id; });
          if (idx > -1) {
            const hist = JSON.parse(db.strukTemplates[idx].riwayatJson || '[]');
            hist.unshift({ versi: db.strukTemplates[idx].versi, isi: db.strukTemplates[idx].isi, diperbarui: t });
            db.strukTemplates[idx] = Object.assign(db.strukTemplates[idx], data, { versi: Number(db.strukTemplates[idx].versi || 1) + 1, riwayatJson: JSON.stringify(hist.slice(0, 10)) });
          } else {
            db.strukTemplates.push(Object.assign({ id: 'ST-' + Date.now(), versi: 1, aktif: 'YA', riwayatJson: '[]' }, data));
          }
          save(db);
          return { success: true, message: 'Template struk thermal tersimpan.' };
        }
        case 'printer.get':
          return { success: true, data: db.printer };
        case 'printer.simpan':
          db.printer = Object.assign(db.printer, data);
          save(db);
          return { success: true, message: 'Konfigurasi printer thermal tersimpan.' };
        case 'struk.verify':
          return { success: true, message: 'RESI SIRKULASI ASLI & TERVERIFIKASI', data: { id_transaksi: String(data.token || '').split('.')[0], namaTersamar: 'B*** S***', judul: 'Designing Data-Intensive Applications', tanggal_pinjam: t, tanggal_jatuh_tempo: addDays(t, 7), status_transaksi: 'Dipinjam', status_denda: 'Bebas Denda', institusi: db.settings.NAMA_PERPUSTAKAAN } };

        // --- Modul Sistem & Migrasi ---
        case 'system.saveSettings':
          Object.assign(db.settings, data.settings || {});
          save(db);
          return { success: true, message: 'Pengaturan sistem disimpan.', data: db.settings };

        case 'system.adminData':
          return { success: true, data: { staff: db.staff, holidays: db.holidays, weeklyOff: db.weeklyOff, logs: db.logs, lastBackup: db.lastBackup, backupFolderUrl: 'https://drive.google.com' } };

        case 'system.saveStaff': {
          const id = data.id_staf || ('STAF-' + String(db.staff.length + 1).padStart(3, '0'));
          const idx = db.staff.findIndex(function (s) { return s.id_staf === id; });
          const row = Object.assign({ id_staf: id, status_aktif: 'Aktif' }, data);
          if (idx > -1) db.staff[idx] = Object.assign(db.staff[idx], row); else db.staff.push(row);
          save(db);
          return { success: true, message: 'Hak akses RBAC staf diperbarui.' };
        }

        case 'system.saveHoliday': {
          if (Array.isArray(data.weeklyOff)) db.weeklyOff = data.weeklyOff;
          if (data.tanggal_libur) db.holidays.push({ id_libur: 'LBR-' + Date.now(), tanggal_libur: data.tanggal_libur, keterangan: data.keterangan || 'Hari Libur', tipe_libur: data.tipe_libur || 'Libur Nasional' });
          if (data.deleteId) db.holidays = db.holidays.filter(function (h) { return h.id_libur !== data.deleteId; });
          save(db);
          return { success: true, message: 'Kalender hari libur diperbarui.' };
        }

        case 'system.backup':
          db.lastBackup = new Date().toISOString();
          save(db);
          return { success: true, message: 'Backup snapshot database berhasil dibuat!', data: { name: 'Backup_SIMPerpus_' + t, timestamp: db.lastBackup, url: '#' } };

        case 'system.secretsStatus':
          return { success: true, data: Object.keys(db.secrets).map(function (k) { return { key: k, ada: !!db.secrets[k], masked: db.secrets[k] }; }) };

        case 'system.saveSecrets':
          Object.keys(data || {}).forEach(function (k) {
            if (db.secrets.hasOwnProperty(k)) {
              const v = String(data[k] || '').trim();
              if (v === '__HAPUS__') db.secrets[k] = '';
              else if (v) db.secrets[k] = v.length <= 8 ? '••••••' : (v.slice(0, 4) + '••••••' + v.slice(-3));
            }
          });
          save(db);
          return { success: true, message: 'Rahasia diamankan di Script Properties (masked).' };

        case 'system.migrationRun': {
          const sheets = (data.sheets && data.sheets.length) ? data.sheets : ['Biblio', 'Eksemplar', 'Anggota', 'Sirkulasi', 'Pengunjung'];
          const dryRun = data.dryRun !== false;
          const summary = sheets.map(function (sh, i) {
            return { sheet: sh, sourceCount: 18 + i * 7, inserted: 6 + i * 2, updated: 4 + i, skipped: 8 + i * 4 };
          });
          return { success: true, message: dryRun ? 'Pemindaian Dry-Run selesai (spreadsheet lama tidak disentuh).' : 'Delta-Sync migrasi idempoten berhasil dijalankan!', data: { sourceName: 'Database SIMPerpus v1 (Lama)', sourceId: data.sourceSpreadsheetId || '1OldSpreadsheetID', dryRun: dryRun, summary: summary } };
        }

        default:
          return { success: false, message: 'Action tidak dikenal: ' + action };
      }
    }

    return { handle: handle, resetDemo: resetDemo };
  })();

  return { call: call, batchCall: batchCall, swr: swr, Store: Store, Perf: Perf, isLiveMode: isLiveMode, resetDemo: DemoEngine.resetDemo };
})();
