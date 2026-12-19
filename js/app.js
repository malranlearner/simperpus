/**
 * ============================================================================
 * SIMPerpus — SPA Main Controller, Instant Router & Adaptive Polling
 * File: js/app.js
 * Prinsip: Instant 0ms Navigation, SWR Bootstrapping, Adaptive Visibility Polling,
 *          Offline Detector, Keyboard Shortcuts (F2 Sirkulasi, / Cari).
 * ============================================================================
 */
window.App = (function () {
  let pollTimer = null;
  let pollInterval = 25000;

  async function init() {
    document.documentElement.setAttribute('data-theme', window.AppState.theme);
    restoreSession();
    setupConnectivityListeners();
    setupKeyboardShortcuts();
    window.addEventListener('hashchange', renderRoute);

    // Boot OPAC dengan SWR (Instant paint dari cache lokal jika ada)
    await refreshOpac();

    // Jika sesi tersimpan, langsung boot panel terkait tanpa jeda
    if (window.AppState.user) {
      if (window.AppState.user.role === 'ANGGOTA') await refreshMember();
      else await refreshAdmin();
    }

    renderRoute();
    startAdaptiveAdminPolling();
  }

  function restoreSession() {
    try {
      const tok = sessionStorage.getItem('sp_token') || localStorage.getItem('sp_token');
      const usr = sessionStorage.getItem('sp_user') || localStorage.getItem('sp_user');
      if (tok && usr) {
        window.AppState.token = tok;
        window.AppState.user = JSON.parse(usr);
      }
    } catch (e) {}
  }

  async function refreshOpac() {
    await window.Api.swr('opac_boot', 'opac.boot', {}, 60, function (data) {
      window.AppState.opac = data;
      if (location.hash === '' || location.hash === '#/opac') renderRoute();
    });
  }

  async function refreshMember() {
    const r = await window.Api.call('member.boot', {});
    if (r && r.success) {
      window.AppState.member = r.data;
      if (location.hash.indexOf('#/member') === 0) renderRoute();
    }
  }

  async function refreshAdmin() {
    const r = await window.Api.call('admin.boot', {});
    if (r && r.success) {
      window.AppState.admin = r.data;
      if (r.data && r.data.struk) {
        window.StrukPrinter.pasang({
          templates: r.data.struk.templates,
          server: r.data.struk.printer,
          logoUrl: (r.data.settings && r.data.settings.LOGO_URL) || '',
          appUrl: location.origin + location.pathname
        });
      }
    }
  }

  function onLoginSuccess(loginData) {
    window.AppState.token = loginData.token;
    window.AppState.user = loginData.user;
    sessionStorage.setItem('sp_token', loginData.token);
    sessionStorage.setItem('sp_user', JSON.stringify(loginData.user));
    localStorage.setItem('sp_token', loginData.token);
    localStorage.setItem('sp_user', JSON.stringify(loginData.user));

    window.UI.toast('Selamat datang, ' + loginData.user.nama + '!', 'success');

    if (loginData.user.role === 'ANGGOTA') {
      window.AppState.member = loginData.boot;
      window.UI.go('#/member');
    } else {
      window.AppState.admin = loginData.boot;
      if (loginData.boot && loginData.boot.struk) {
        window.StrukPrinter.pasang({
          templates: loginData.boot.struk.templates,
          server: loginData.boot.struk.printer,
          appUrl: location.origin + location.pathname
        });
      }
      window.UI.go('#/admin');
    }
  }

  async function logout() {
    await window.Api.call('auth.logout', {});
    window.AppState.token = '';
    window.AppState.user = null;
    window.AppState.member = null;
    window.AppState.admin = null;
    sessionStorage.removeItem('sp_token');
    sessionStorage.removeItem('sp_user');
    localStorage.removeItem('sp_token');
    localStorage.removeItem('sp_user');
    window.Api.Store.clearAll();
    window.UI.toast('Anda telah keluar dari sistem.', 'info');
    window.UI.go('#/opac');
  }

  function renderRoute() {
    const root = document.getElementById('app');
    if (!root) return;
    const rawHash = location.hash || '#/opac';

    // Tangani URL Verifikasi Publik QR (#kwitansi=..., #verifikasi-doc=..., #verifikasi-struk=...)
    if (rawHash.indexOf('#kwitansi=') === 0) {
      document.documentElement.setAttribute('data-portal', 'opac');
      window.ViewsOpac.renderPublicVerify(root, 'kwitansi', rawHash.slice('#kwitansi='.length));
      return;
    }
    if (rawHash.indexOf('#verifikasi-doc=') === 0) {
      document.documentElement.setAttribute('data-portal', 'opac');
      window.ViewsOpac.renderPublicVerify(root, 'doc', rawHash.slice('#verifikasi-doc='.length));
      return;
    }
    if (rawHash.indexOf('#verifikasi-struk=') === 0) {
      document.documentElement.setAttribute('data-portal', 'opac');
      window.ViewsOpac.renderPublicVerify(root, 'struk', rawHash.slice('#verifikasi-struk='.length));
      return;
    }

    const clean = rawHash.replace(/^#/, '') || '/opac';
    const parts = clean.split('/').filter(Boolean);
    const head = parts[0] || 'opac';
    const sub = parts[1] || '';

    // Portal Switcher (Sky Blue OPAC vs Royal Indigo Backoffice)
    const isAdminRoute = head === 'admin';
    document.documentElement.setAttribute('data-portal', isAdminRoute ? 'admin' : 'opac');

    if (head === 'opac') { window.ViewsOpac.renderHome(root); return; }
    if (head === 'katalog') { window.ViewsOpac.renderCatalog(root); return; }
    if (head === 'buku' && sub) { window.ViewsOpac.renderBookDetail(root, sub); return; }
    if (head === 'buku-tamu') { window.ViewsOpac.renderGuestbook(root); return; }
    if (head === 'login') { window.ViewsOpac.renderLogin(root); return; }
    if (head === 'info') { window.ViewsOpac.renderInfo(root); return; }

    if (head === 'member') {
      if (!window.AppState.user) { window.UI.go('#/login'); return; }
      window.ViewsMember.render(root, sub || 'dashboard');
      return;
    }

    if (isAdminRoute) {
      if (!window.AppState.user || window.AppState.user.role === 'ANGGOTA') {
        window.UI.toast('Silakan login sebagai Staf / Pustakawan untuk mengakses Backoffice.', 'warning');
        window.UI.go('#/login');
        return;
      }
      if (!sub) { window.ViewsAdminCore.renderDashboard(root); return; }
      if (sub === 'biblio') { window.ViewsAdminCore.renderBiblio(root); return; }
      if (sub === 'biblio-tools') { window.ViewsAdminCore.renderBiblioTools(root); return; }
      if (sub === 'sirkulasi') { window.ViewsAdminCore.renderCirculationCounter(root); return; }
      if (sub === 'sirkulasi-kelola') { window.ViewsAdminCore.renderCirculationManage(root); return; }
      if (sub === 'anggota') { window.ViewsAdminCore.renderMembers(root); return; }
      if (sub === 'anggota-tools') { window.ViewsAdminCore.renderMemberTools(root); return; }
      if (sub === 'laporan') { window.ViewsAdminReports.render(root); return; }
      if (sub === 'tagihan') { window.ViewsAdminAddons.renderBilling(root); return; }
      if (sub === 'notifikasi') { window.ViewsAdminAddons.renderNotifCrm(root); return; }
      if (sub === 'surat') { window.ViewsAdminAddons.renderDocEngine(root); return; }
      if (sub === 'struk') { window.ViewsAdminAddons.renderStrukEditor(root); return; }
      if (sub === 'sistem') { window.ViewsAdminSystem.renderSettings(root); return; }
      if (sub === 'rbac') { window.ViewsAdminSystem.renderAdminGovernance(root); return; }
      window.ViewsAdminCore.renderDashboard(root);
      return;
    }

    window.ViewsOpac.renderHome(root);
  }

  function setupConnectivityListeners() {
    const banner = document.getElementById('offline-banner');
    const sync = function () {
      if (!banner) return;
      if (navigator.onLine) banner.classList.add('hidden');
      else banner.classList.remove('hidden');
    };
    window.addEventListener('online', sync);
    window.addEventListener('offline', sync);
    sync();
  }

  function setupKeyboardShortcuts() {
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { window.UI.closeModal(); window.UI.closeBuktiLightbox(); }
      if (e.key === 'F2' && window.AppState.user && window.AppState.user.role !== 'ANGGOTA') {
        e.preventDefault();
        window.UI.go('#/admin/sirkulasi');
        setTimeout(function () { const inp = document.getElementById('circ-mid'); if (inp) inp.focus(); }, 100);
      }
    });
  }

  /**
   * Prinsip 4.3 Scale Turbo: Polling Adaptif HANYA di Dashboard Admin saat tab terlihat
   */
  function startAdaptiveAdminPolling() {
    const resetInterval = function () { pollInterval = 25000; };
    ['click', 'keydown'].forEach(function (ev) { document.addEventListener(ev, resetInterval, { passive: true }); });

    const tick = async function () {
      if (document.visibilityState === 'visible' && window.Api.isLiveMode() &&
          window.AppState.user && window.AppState.user.role !== 'ANGGOTA' &&
          (location.hash === '#/admin')) {
        await refreshAdmin();
        pollInterval = Math.min(60000, pollInterval + 10000);
      }
      pollTimer = setTimeout(tick, pollInterval);
    };
    pollTimer = setTimeout(tick, pollInterval);
  }

  document.addEventListener('DOMContentLoaded', init);

  return {
    renderRoute: renderRoute, onLoginSuccess: onLoginSuccess, logout: logout,
    refreshOpac: refreshOpac, refreshMember: refreshMember, refreshAdmin: refreshAdmin
  };
})();
