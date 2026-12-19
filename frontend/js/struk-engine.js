/**
 * ============================================================================
 * SIMPerpus — Mesin Render Struk & Resi Thermal (Render di Perangkat)
 * File: js/struk-engine.js
 * Skill: /gas-struk-resi-printer (Prinsip 1–4: Satu Render untuk Semua Output)
 * Deskripsi: Parser direktif ([C],[L],[R],[B],[2],[H],[LR],[-],[=],[BOX],[QR],
 *            [BAR],[LOGO],[FEED],[CUT]), blok {{#ITEM}} & {{?COND}}, modifier
 *            berantai, output HTML 1:1, byte ESC/POS, PNG Canvas, & teks WA.
 * ============================================================================
 */
window.StrukEngine = (function () {
  function applyFilter(val, filter) {
    const f = String(filter || '').trim().toLowerCase();
    if (f === 'kosong0') return Number(val || 0) === 0 ? '' : val;
    if (val === '' || val === null || val === undefined) return '';
    if (f === 'rp') return 'Rp ' + Math.round(Number(val || 0)).toLocaleString('id-ID');
    if (f === 'angka') return Math.round(Number(val || 0)).toLocaleString('id-ID');
    if (f === 'kapital') return String(val).toUpperCase();
    if (f === 'kecil') return String(val).toLowerCase();
    if (f === 'tgl') return window.UI ? window.UI.fmtDate(val) : String(val);
    if (f === 'terbilang:rupiah') return (window.UI ? window.UI.terbilang(val) : String(val)) + ' rupiah';
    if (f === 'terbilang') return window.UI ? window.UI.terbilang(val) : String(val);
    return String(val);
  }

  function resolveVars(str, ctx) {
    return String(str || '').replace(/\{\{\s*([^}]+?)\s*\}\}/g, function (_, expr) {
      const parts = expr.split('|');
      const key = parts[0].trim();
      let val = ctx[key] !== undefined ? ctx[key] : '';
      for (let i = 1; i < parts.length; i++) {
        val = applyFilter(val, parts[i]);
      }
      return val === undefined || val === null ? '' : String(val);
    });
  }

  function expandBlocks(tpl, data) {
    let out = String(tpl || '');
    // Blok perulangan {{#ITEM}}...{{/ITEM}}
    out = out.replace(/\{\{#(\w+)\}\}([\s\S]*?)\{\{\/\1\}\}/g, function (_, key, body) {
      const list = Array.isArray(data[key]) ? data[key] : [];
      return list.map(function (item) {
        return resolveVars(body.trim(), Object.assign({}, data, item));
      }).join('\n');
    });
    // Blok kondisional {{?KUNCI}}...{{/KUNCI}}
    out = out.replace(/\{\{\?(\w+)\}\}([\s\S]*?)\{\{\/\1\}\}/g, function (_, key, body) {
      const v = data[key];
      const truthy = v !== undefined && v !== null && v !== '' && v !== false && v !== 0 && v !== '0';
      return truthy ? body.trim() : '';
    });
    return out;
  }

  /**
   * Parse template direktif menjadi AST baris terstruktur (dipakai bersama oleh HTML, ESC/POS, PNG, WA)
   */
  function parseLines(templateText, data, lebarMm) {
    const cols = lebarMm === 80 ? 48 : 32;
    const expanded = expandBlocks(templateText, data || {});
    const rawLines = expanded.replace(/\r/g, '').split('\n');
    const ast = [];

    rawLines.forEach(function (raw) {
      const trimmed = raw.trim();
      if (!trimmed || trimmed.indexOf('//') === 0) return;

      let line = trimmed;
      const node = { align: 'L', bold: false, size2: false, tall: false, box: false, type: 'text', text: '', left: '', right: '' };

      // Baca prefix direktif berurutan
      let matched = true;
      while (matched) {
        matched = false;
        const m = line.match(/^\[(C|L|R|B|2|H|LR|-|=|BOX|QR|BAR|LOGO|FEED|CUT)\]/i);
        if (m) {
          const tag = m[1].toUpperCase();
          line = line.slice(m[0].length);
          matched = true;
          if (tag === 'C' || tag === 'L' || tag === 'R') node.align = tag;
          else if (tag === 'B') node.bold = true;
          else if (tag === '2') node.size2 = true;
          else if (tag === 'H') node.tall = true;
          else if (tag === 'BOX') node.box = true;
          else if (tag === '-') { node.type = 'sep'; break; }
          else if (tag === '=') { node.type = 'sep2'; break; }
          else if (tag === 'LR') { node.type = 'lr'; break; }
          else if (tag === 'QR') { node.type = 'qr'; break; }
          else if (tag === 'BAR') { node.type = 'bar'; break; }
          else if (tag === 'LOGO') { node.type = 'logo'; break; }
          else if (tag === 'FEED') { node.type = 'feed'; break; }
          else if (tag === 'CUT') { node.type = 'cut'; break; }
        }
      }

      const resolved = resolveVars(line, data || {}).trim();
      if (node.type === 'lr') {
        const parts = resolved.split('||');
        node.left = (parts[0] || '').trim();
        node.right = (parts[1] || '').trim();
      } else if (node.type === 'qr') {
        node.text = resolved || (data && data.URL_VERIFIKASI) || '';
      } else {
        node.text = resolved;
      }
      node.cols = cols;
      ast.push(node);
    });
    return ast;
  }

  /**
   * 1. Render ke HTML Pratinjau 1:1 (58mm / 80mm)
   */
  function renderHtml(ast, opts) {
    opts = opts || {};
    const lebar = opts.lebar === 80 ? 80 : 58;
    const cls = lebar === 80 ? 'w80' : 'w58';
    const uid = 'st_' + Math.random().toString(36).slice(2, 8);
    const qrJobs = [];
    const barJobs = [];

    const inner = ast.map(function (n, idx) {
      if (n.type === 'sep') return '<div class="thermal-sep"></div>';
      if (n.type === 'sep2') return '<div class="thermal-sep-dbl"></div>';
      if (n.type === 'feed') return '<div style="height:14px"></div>';
      if (n.type === 'cut') return '';
      if (n.type === 'logo') {
        return opts.logoUrl ? '<div class="thermal-c" style="margin:4px 0"><img src="' + window.UI.esc(opts.logoUrl) + '" style="max-height:42px;margin:0 auto" alt="Logo"/></div>' : '';
      }
      if (n.type === 'lr') {
        return '<div class="thermal-line thermal-lr' + (n.bold ? ' thermal-b' : '') + '"><span>' + window.UI.esc(n.left) + '</span><span>' + window.UI.esc(n.right) + '</span></div>';
      }
      if (n.type === 'qr' && n.text) {
        const qid = uid + '_qr_' + idx;
        qrJobs.push({ id: qid, text: n.text });
        return '<div class="thermal-c" style="margin:6px 0"><div id="' + qid + '" style="display:inline-block"></div></div>';
      }
      if (n.type === 'bar' && n.text) {
        const bid = uid + '_bar_' + idx;
        barJobs.push({ id: bid, text: n.text });
        return '<div class="thermal-c" style="margin:6px 0"><svg id="' + bid + '" style="max-width:100%;height:38px"></svg></div>';
      }
      const classes = ['thermal-line'];
      if (n.align === 'C') classes.push('thermal-c');
      if (n.align === 'R') classes.push('thermal-r');
      if (n.bold) classes.push('thermal-b');
      if (n.size2) classes.push('thermal-2');
      if (n.tall) classes.push('thermal-h');
      const content = n.box ? '<span class="thermal-box">' + window.UI.esc(n.text) + '</span>' : window.UI.esc(n.text);
      return '<div class="' + classes.join(' ') + '">' + content + '</div>';
    }).join('');

    return {
      html: '<div class="thermal-paper ' + cls + '" data-uid="' + uid + '">' + inner + '</div>',
      hydrate: function () {
        qrJobs.forEach(function (j) {
          const el = document.getElementById(j.id);
          if (!el || typeof window.qrcode !== 'function') return;
          try {
            const qr = window.qrcode(0, 'M');
            qr.addData(j.text);
            qr.make();
            el.innerHTML = qr.createSvgTag({ cellSize: 3, margin: 1 });
          } catch (e) {}
        });
        barJobs.forEach(function (j) {
          const el = document.getElementById(j.id);
          if (!el || typeof window.JsBarcode !== 'function') return;
          try {
            window.JsBarcode(el, j.text, { format: 'CODE128', width: 1.4, height: 32, displayValue: true, fontSize: 10, margin: 2 });
          } catch (e) {}
        });
      }
    };
  }

  /**
   * 2. Render ke Byte ESC/POS Standar untuk Web Bluetooth & RawBT
   */
  function renderEscPos(ast, opts) {
    opts = opts || {};
    const cols = opts.lebar === 80 ? 48 : 32;
    const enc = new TextEncoder();
    const bytes = [];
    const push = function (arr) { for (let i = 0; i < arr.length; i++) bytes.push(arr[i]); };
    const pushTxt = function (s) { push(enc.encode(String(s || ''))); };

    push([0x1B, 0x40]); // ESC @ Reset printer
    ast.forEach(function (n) {
      if (n.type === 'sep') {
        push([0x1B, 0x61, 0x00]);
        pushTxt('-'.repeat(cols) + '\n');
        return;
      }
      if (n.type === 'sep2') {
        push([0x1B, 0x61, 0x00]);
        pushTxt('='.repeat(cols) + '\n');
        return;
      }
      if (n.type === 'feed') { pushTxt('\n\n'); return; }
      if (n.type === 'cut') {
        if (opts.autoCut !== false) push([0x1D, 0x56, 0x42, 0x03]); // GS V B 3 Partial cut
        if (opts.beep) push([0x1B, 0x42, 0x02, 0x02]);
        return;
      }
      if (n.type === 'qr' && n.text) {
        const d = enc.encode(n.text);
        const len = d.length + 3;
        push([0x1B, 0x61, 0x01]); // Center
        push([0x1D, 0x28, 0x6B, 0x04, 0x00, 0x31, 0x41, 0x32, 0x00]); // Model 2
        push([0x1D, 0x28, 0x6B, 0x03, 0x00, 0x31, 0x43, 0x05]);       // Size 5
        push([0x1D, 0x28, 0x6B, 0x03, 0x00, 0x31, 0x45, 0x31]);       // EC M
        push([0x1D, 0x28, 0x6B, len & 0xff, (len >> 8) & 0xff, 0x31, 0x50, 0x30]);
        push(d);
        push([0x1D, 0x28, 0x6B, 0x03, 0x00, 0x31, 0x51, 0x30]);
        pushTxt('\n');
        return;
      }
      if (n.type === 'bar' && n.text) {
        const d = enc.encode('{B' + n.text);
        push([0x1B, 0x61, 0x01, 0x1D, 0x68, 0x32, 0x1D, 0x77, 0x02, 0x1D, 0x48, 0x02, 0x1D, 0x6B, 0x49, d.length]);
        push(d);
        pushTxt('\n');
        return;
      }

      const alignCode = n.align === 'C' ? 1 : (n.align === 'R' ? 2 : 0);
      push([0x1B, 0x61, alignCode]);
      push([0x1B, 0x45, n.bold ? 1 : 0]);
      push([0x1D, 0x21, n.size2 ? 0x11 : (n.tall ? 0x01 : 0x00)]);
      if (n.box) push([0x1D, 0x42, 0x01]);

      if (n.type === 'lr') {
        const sp = Math.max(1, cols - n.left.length - n.right.length);
        pushTxt(n.left + ' '.repeat(sp) + n.right + '\n');
      } else {
        pushTxt((n.box ? ' ' + n.text + ' ' : n.text) + '\n');
      }

      if (n.box) push([0x1D, 0x42, 0x00]);
      push([0x1D, 0x21, 0x00, 0x1B, 0x45, 0x00]);
    });

    return new Uint8Array(bytes);
  }

  /**
   * 3. Render Teks Rapi untuk Kirim WhatsApp
   */
  function renderTextWA(ast) {
    return ast.map(function (n) {
      if (n.type === 'sep') return '------------------------';
      if (n.type === 'sep2') return '========================';
      if (n.type === 'lr') return n.left + ': ' + n.right;
      if (n.type === 'qr') return 'Verifikasi: ' + n.text;
      if (n.type === 'bar' || n.type === 'logo' || n.type === 'feed' || n.type === 'cut') return '';
      return n.bold ? ('*' + n.text + '*') : n.text;
    }).filter(Boolean).join('\n');
  }

  return { parseLines: parseLines, renderHtml: renderHtml, renderEscPos: renderEscPos, renderTextWA: renderTextWA };
})();
