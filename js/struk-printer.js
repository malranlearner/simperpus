/**
 * ============================================================================
 * SIMPerpus — Driver Multi-Metode Printer Thermal (Web Bluetooth / RawBT / Browser)
 * File: js/struk-printer.js
 * Skill: /gas-struk-resi-printer (Prinsip 5 & 6: Konfigurasi Bertingkat & Fallback)
 * ============================================================================
 */
window.StrukPrinter = (function () {
  const LOCAL_KEY = 'simperpus_printer_local';
  let _templates = [];
  let _serverCfg = { lebar: 58, metode: 'BROWSER', rangkap: 1, autoCut: true, beep: false };
  let _logoUrl = '';
  let _appUrl = location.origin + location.pathname;
  let _btChar = null;

  function pasang(cfg) {
    cfg = cfg || {};
    if (Array.isArray(cfg.templates)) _templates = cfg.templates;
    if (cfg.server) _serverCfg = Object.assign({}, _serverCfg, cfg.server);
    if (cfg.logoUrl) _logoUrl = cfg.logoUrl;
    if (cfg.appUrl) _appUrl = cfg.appUrl;
  }

  function getConfig() {
    let local = {};
    try { local = JSON.parse(localStorage.getItem(LOCAL_KEY) || '{}'); } catch (e) {}
    return Object.assign({}, _serverCfg, local);
  }

  function saveLocalConfig(patch) {
    const next = Object.assign({}, getConfig(), patch);
    try { localStorage.setItem(LOCAL_KEY, JSON.stringify(next)); } catch (e) {}
    return next;
  }

  function getTemplate(jenis) {
    const found = _templates.find(function (t) { return t.jenis === jenis || t.kode === jenis; });
    if (found) return found;
    return _templates[0] || {
      kode: jenis, nama: 'Resi Perpustakaan', lebar: 58,
      isi: '[C][B]{{PERPUS_NAMA}}\n[=]\n[LR]No||{{NOTA}}\n[LR]Anggota||{{ANGGOTA}}\n[-]\n[C][QR]{{URL_VERIFIKASI}}\n[CUT]'
    };
  }

  async function printBluetooth(escposBytes) {
    if (!navigator.bluetooth) throw new Error('Browser perangkat ini belum mendukung Web Bluetooth.');
    if (!_btChar) {
      const dev = await navigator.bluetooth.requestDevice({
        acceptAllDevices: true,
        optionalServices: ['000018f0-0000-1000-8000-00805f9b34fb', 'e7810a71-73ae-499d-8c15-faa9aef0c3f2']
      });
      const server = await dev.gatt.connect();
      const services = await server.getPrimaryServices();
      for (let i = 0; i < services.length && !_btChar; i++) {
        const chars = await services[i].getCharacteristics();
        for (let j = 0; j < chars.length; j++) {
          if (chars[j].properties.write || chars[j].properties.writeWithoutResponse) {
            _btChar = chars[j];
            break;
          }
        }
      }
      if (!_btChar) throw new Error('Karakteristik tulis printer thermal tidak ditemukan.');
    }
    const chunk = 180;
    for (let i = 0; i < escposBytes.length; i += chunk) {
      const slice = escposBytes.slice(i, i + chunk);
      if (_btChar.properties.writeWithoutResponse) await _btChar.writeValueWithoutResponse(slice);
      else await _btChar.writeValue(slice);
      await new Promise(function (r) { setTimeout(r, 25); });
    }
  }

  function printRawBT(escposBytes) {
    let bin = '';
    for (let i = 0; i < escposBytes.length; i++) bin += String.fromCharCode(escposBytes[i]);
    const b64 = btoa(bin);
    window.location.href = 'rawbt:base64,' + b64;
  }

  function printBrowser(htmlFragment, lebarMm, hydrateFn, rangkap) {
    const stage = document.getElementById('print-stage');
    if (!stage) return;
    const copies = Math.max(1, Math.min(3, Number(rangkap || 1)));
    let body = '<style>@page{size:' + lebarMm + 'mm auto;margin:0;}</style>';
    for (let i = 0; i < copies; i++) {
      body += '<div style="' + (i > 0 ? 'page-break-before:always;' : '') + '">' + htmlFragment + '</div>';
    }
    stage.innerHTML = body;
    if (hydrateFn) hydrateFn();
    setTimeout(function () { window.print(); }, 180);
  }

  /**
   * Eksekusi cetak dengan fallback otomatis ke dialog browser bila Bluetooth/RawBT gagal (Prinsip 6)
   */
  async function cetak(ast, opts) {
    const cfg = Object.assign({}, getConfig(), opts || {});
    const escBytes = window.StrukEngine.renderEscPos(ast, cfg);
    const rendered = window.StrukEngine.renderHtml(ast, { lebar: cfg.lebar, logoUrl: _logoUrl });

    if (cfg.metode === 'BLUETOOTH') {
      try {
        for (let r = 0; r < (cfg.rangkap || 1); r++) await printBluetooth(escBytes);
        window.UI.toast('Berhasil dikirim ke printer thermal Bluetooth!', 'success');
        return;
      } catch (err) {
        window.UI.toast('Web Bluetooth gagal (' + err.message + '). Dialihkan ke dialog cetak browser...', 'warning');
      }
    } else if (cfg.metode === 'RAWBT') {
      try {
        printRawBT(escBytes);
        window.UI.toast('Dikirim ke aplikasi RawBT Android.', 'success');
        return;
      } catch (err) {
        window.UI.toast('RawBT tidak tersedia. Dialihkan ke dialog cetak browser...', 'warning');
      }
    }

    printBrowser(rendered.html, cfg.lebar || 58, rendered.hydrate, cfg.rangkap || 1);
  }

  function downloadPng(ast, filename, lebarMm) {
    const canvas = document.createElement('canvas');
    const w = lebarMm === 80 ? 480 : 340;
    const lineH = 22;
    canvas.width = w;
    canvas.height = Math.max(220, ast.length * lineH + 60);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#111111';
    ctx.font = '14px "Courier New", monospace';
    let y = 32;
    ast.forEach(function (n) {
      if (n.type === 'sep' || n.type === 'sep2') {
        ctx.fillText((n.type === 'sep2' ? '=' : '-').repeat(lebarMm === 80 ? 50 : 34), 14, y);
      } else if (n.type === 'lr') {
        ctx.textAlign = 'left'; ctx.fillText(n.left, 14, y);
        ctx.textAlign = 'right'; ctx.fillText(n.right, w - 14, y);
      } else if (n.type === 'text' || n.type === 'qr') {
        ctx.font = (n.bold || n.size2 ? 'bold ' : '') + (n.size2 ? '18px' : '14px') + ' "Courier New", monospace';
        ctx.textAlign = n.align === 'C' ? 'center' : (n.align === 'R' ? 'right' : 'left');
        const x = n.align === 'C' ? w / 2 : (n.align === 'R' ? w - 14 : 14);
        ctx.fillText(n.type === 'qr' ? '[QR VERIFIKASI HMAC]' : n.text, x, y);
        ctx.font = '14px "Courier New", monospace';
      }
      y += lineH;
    });
    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = (filename || 'resi-simperpus') + '.png';
    a.click();
  }

  return {
    pasang: pasang, getConfig: getConfig, saveLocalConfig: saveLocalConfig,
    getTemplate: getTemplate, cetak: cetak, downloadPng: downloadPng,
    getTemplates: function () { return _templates; },
    getMeta: function () { return { logoUrl: _logoUrl, appUrl: _appUrl }; }
  };
})();
