'use strict';

/* ─── INCANTO ADMIN CONSOLE (standalone) ─────
   Authenticates against the dedicated server-side admin account and renders
   the operations dashboard. Kept independent of the shopper app so admin
   access is fully separated. */
(() => {
  const API_BASE = window.INCANTO_API_BASE
    || (window.location.protocol === 'file:'
      || (['localhost', '127.0.0.1'].includes(window.location.hostname) && window.location.port && window.location.port !== '5000')
      ? 'http://127.0.0.1:5000/api/v1'
      : `${window.location.origin}/api/v1`);
  const TOKEN_KEY = 'incanto_admin_token';

  const $ = (sel) => document.querySelector(sel);
  const getToken = () => localStorage.getItem(TOKEN_KEY);
  const setToken = (t) => localStorage.setItem(TOKEN_KEY, t);
  const clearToken = () => localStorage.removeItem(TOKEN_KEY);

  const escapeHtml = (value) => String(value ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#039;');
  const money = (v) => `Rs. ${(Number(v) || 0).toLocaleString('en-IN')}`;
  const formatDate = (v) => {
    if (!v) return 'No date';
    const d = new Date(v);
    return Number.isNaN(d.getTime()) ? 'No date'
      : d.toLocaleString(undefined, { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  };

  let toastTimer = null;
  const toast = (msg, duration = 2600) => {
    const el = $('#toast');
    if (!el) return;
    clearTimeout(toastTimer);
    el.textContent = msg;
    el.classList.add('show');
    toastTimer = setTimeout(() => el.classList.remove('show'), duration);
  };

  const filters = { query: '', status: 'all' };
  let overview = null;

  /* ── API ── */
  const adminFetch = async (path, options = {}) => {
    const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
    const token = getToken();
    if (token) headers.Authorization = `Bearer ${token}`;
    let res;
    try {
      res = await fetch(`${API_BASE}${path}`, { ...options, headers });
    } catch (_err) {
      throw new Error('Could not reach the Incanto API. Start the backend server on port 5000, then try again.');
    }
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, status: res.status, data };
  };

  /* ── VIEW TOGGLING ── */
  const showLogin = (message = '') => {
    $('#adminLoginView').style.display = '';
    $('#adminDashboardView').style.display = 'none';
    $('#adminLogoutBtn').style.display = 'none';
    const msg = $('#adminLoginMessage');
    if (msg) { msg.textContent = message; msg.classList.toggle('show', Boolean(message)); }
  };
  const showDashboard = () => {
    $('#adminLoginView').style.display = 'none';
    $('#adminDashboardView').style.display = '';
    $('#adminLogoutBtn').style.display = 'inline-flex';
  };

  /* ── RENDERING ── */
  const renderMetrics = (m = {}) => {
    const cards = [
      ['Users', m.users || 0],
      ['Verified', m.verifiedUsers || 0],
      ['Orders', m.orders || 0],
      ['Revenue', money(m.revenue)],
      ['Avg. order', money(m.averageOrderValue)],
      ['Items sold', m.itemsSold || 0],
      ['Active cart items', m.activeCartItems || 0],
      ['Saved items', m.savedItems || 0],
    ];
    $('#adminMetrics').innerHTML = cards
      .map(([label, value]) => `<div class="admin-metric"><span>${escapeHtml(label)}</span><strong>${escapeHtml(String(value))}</strong></div>`)
      .join('');
  };

  const renderBreakdowns = (breakdowns = {}) => {
    const el = $('#adminBreakdown');
    if (!el) return;
    const groups = [
      ['Revenue by payment method', breakdowns.byPaymentGateway],
      ['Revenue by category', breakdowns.byCategory],
    ];
    const blocks = groups.filter(([, rows]) => Array.isArray(rows) && rows.length).map(([title, rows]) => `
      <div class="admin-breakdown-group">
        <h4>${escapeHtml(title)}</h4>
        ${rows.slice(0, 6).map(r => `<div class="admin-breakdown-row"><span>${escapeHtml(r.label)}</span><strong>${escapeHtml(money(r.revenue))}</strong><small>${escapeHtml(String(r.transactions))} txn</small></div>`).join('')}
      </div>`).join('');
    el.innerHTML = blocks || '';
    el.style.display = blocks ? 'grid' : 'none';
  };

  const renderOrders = () => {
    const orders = Array.isArray(overview?.orders) ? overview.orders : [];
    const q = filters.query.trim().toLowerCase();
    const filtered = orders.filter((order) => {
      const status = String(order.normalizedStatus || order.status || '').toLowerCase();
      const statusMatch = filters.status === 'all' || status === filters.status;
      if (!q) return statusMatch;
      const text = [order.id, order.transactionId, order.customer?.email, order.customer?.username, order.paymentMethod, ...(order.items || []).map(i => i.name)].join(' ').toLowerCase();
      return statusMatch && text.includes(q);
    });
    $('#adminOrdersCount').textContent = `${filtered.length}/${orders.length}`;
    const body = $('#adminOrdersBody');
    body.innerHTML = filtered.length ? filtered.slice(0, 60).map(order => `
      <tr>
        <td><strong>${escapeHtml(order.id || 'Order')}</strong><small>${escapeHtml(formatDate(order.placedAt))}</small></td>
        <td>${escapeHtml(order.customer?.email || order.customer?.username || 'Unknown')}</td>
        <td>${escapeHtml((order.items || []).map(i => i.name).filter(Boolean).slice(0, 2).join(', ') || 'Items')}</td>
        <td>${escapeHtml(money(order.total))}</td>
        <td><span class="admin-status admin-status-${escapeHtml(String(order.normalizedStatus || 'Pending').toLowerCase())}">${escapeHtml(order.normalizedStatus || 'Pending')}</span></td>
      </tr>`).join('') : '<tr><td colspan="5"><div class="admin-empty">No matching transactions.</div></td></tr>';
  };

  const renderList = (selector, countSelector, rows, emptyText) => {
    const el = $(selector);
    if (!el) return;
    if (countSelector) $(countSelector).textContent = rows.length;
    el.innerHTML = rows.length ? rows.join('') : `<div class="admin-empty">${escapeHtml(emptyText)}</div>`;
  };

  const renderDashboard = () => {
    if (!overview) return;
    renderMetrics(overview.metrics);
    renderBreakdowns(overview.breakdowns);
    renderOrders();

    const users = Array.isArray(overview.users) ? overview.users : [];
    renderList('#adminUsersList', '#adminUsersCount', users.slice(0, 30).map(u =>
      `<div class="admin-list-row"><div><strong>${escapeHtml(u.username || u.email || 'User')}</strong><span>${escapeHtml(u.email || 'No email')}</span></div><small>${escapeHtml(String(u.counts?.orders || 0))} orders · ${escapeHtml(String(u.counts?.cart || 0))} cart</small></div>`),
      'No users yet.');

    const activity = Array.isArray(overview.recentActivity) ? overview.recentActivity : [];
    renderList('#adminActivityList', '#adminActivityCount', activity.slice(0, 30).map(a =>
      `<div class="admin-list-row"><div><strong>${escapeHtml(a.title || a.type || 'Activity')}</strong><span>${escapeHtml(a.detail || '')}</span></div><small>${escapeHtml(formatDate(a.at))}</small></div>`),
      'No recent activity.');

    const carts = Array.isArray(overview.carts) ? overview.carts : [];
    renderList('#adminCartList', '#adminCartCount', carts.slice(0, 30).map(c =>
      `<div class="admin-list-row"><div><strong>${escapeHtml(c.name || 'Item')}</strong><span>${escapeHtml(c.customer || '')}</span></div><small>${escapeHtml(money(c.price))} · Qty ${escapeHtml(String(c.quantity || 1))}</small></div>`),
      'No active carts.');

    const saved = Array.isArray(overview.favorites) ? overview.favorites : [];
    renderList('#adminSavedList', '#adminSavedCount', saved.slice(0, 30).map(s =>
      `<div class="admin-list-row"><div><strong>${escapeHtml(s.name || 'Item')}</strong><span>${escapeHtml(s.customer || '')}</span></div><small>${escapeHtml(money(s.price))}</small></div>`),
      'No saved items.');
  };

  /* ── DATA LOADING ── */
  const loadOverview = async () => {
    const alert = $('#adminAccessMessage');
    if (alert) { alert.style.display = 'none'; alert.textContent = ''; }
    $('#adminMetrics').innerHTML = '<div class="admin-empty">Loading admin data…</div>';
    const { ok, status, data } = await adminFetch('/admin/overview');
    if (!ok || !data?.success) {
      if (status === 401) { handleSessionExpired(); return; }
      if (alert) { alert.style.display = 'block'; alert.textContent = data?.message || 'Admin dashboard is unavailable.'; }
      overview = { metrics: {}, breakdowns: {}, users: [], orders: [], carts: [], favorites: [], recentActivity: [] };
      renderDashboard();
      return;
    }
    overview = data.data;
    renderDashboard();
  };

  const handleSessionExpired = () => {
    clearToken();
    showLogin('Your admin session has expired. Please sign in again.');
    toast('Admin session expired.');
  };

  /* ── AUTH ── */
  const handleLogin = async (event) => {
    event.preventDefault();
    const username = $('#adminUsername').value.trim();
    const password = $('#adminPassword').value;
    const submit = $('#adminLoginSubmit');
    const msg = $('#adminLoginMessage');
    if (msg) { msg.textContent = ''; msg.classList.remove('show'); }
    if (!username || !password) {
      if (msg) { msg.textContent = 'Enter both username and password.'; msg.classList.add('show'); }
      return;
    }
    submit.disabled = true;
    const original = submit.textContent;
    submit.textContent = 'Signing in…';
    try {
      const { ok, data } = await adminFetch('/admin/login', {
        method: 'POST',
        body: JSON.stringify({ username, password }),
      });
      if (!ok || !data?.success) throw new Error(data?.message || 'Invalid admin username or password.');
      setToken(data.data.token);
      $('#adminPassword').value = '';
      showDashboard();
      toast('Welcome back, admin.');
      await loadOverview();
    } catch (err) {
      if (msg) { msg.textContent = err.message; msg.classList.add('show'); }
    } finally {
      submit.disabled = false;
      submit.textContent = original;
    }
  };

  const handleLogout = async () => {
    clearToken();
    overview = null;
    showLogin('You have been signed out.');
    toast('Signed out of admin.');
  };

  const init = async () => {
    $('#adminLoginForm')?.addEventListener('submit', handleLogin);
    $('#adminLogoutBtn')?.addEventListener('click', handleLogout);
    $('#refreshAdminBtn')?.addEventListener('click', loadOverview);
    $('#adminTransactionSearch')?.addEventListener('input', (e) => { filters.query = e.target.value || ''; renderOrders(); });
    $('#adminStatusFilter')?.addEventListener('change', (e) => { filters.status = e.target.value || 'all'; renderOrders(); });

    // Resume an existing admin session if the token is still valid.
    if (getToken()) {
      const { ok } = await adminFetch('/admin/me');
      if (ok) { showDashboard(); await loadOverview(); return; }
      clearToken();
    }
    showLogin();
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
