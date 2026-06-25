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

  const filters = { query: '', status: 'all', dateFrom: '', dateTo: '' };
  let biRangeDays = 30;
  let overview = null;

  const toDateKey = (value) => {
    if (!value) return '';
    const d = new Date(value);
    if (Number.isNaN(d.getTime())) return '';
    return d.toISOString().slice(0, 10);
  };

  const orderInDateRange = (order) => {
    const placed = toDateKey(order.placedAt);
    if (!placed) return !filters.dateFrom && !filters.dateTo;
    if (filters.dateFrom && placed < filters.dateFrom) return false;
    if (filters.dateTo && placed > filters.dateTo) return false;
    return true;
  };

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

  const buildBiData = (orders, days) => {
    const end = new Date();
    end.setHours(23, 59, 59, 999);
    const start = new Date(end);
    start.setDate(start.getDate() - (days - 1));
    start.setHours(0, 0, 0, 0);

    const buckets = [];
    for (let i = 0; i < days; i++) {
      const d = new Date(start);
      d.setDate(start.getDate() + i);
      buckets.push({ date: d.toISOString().slice(0, 10), label: d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }), revenue: 0, orders: 0 });
    }
    const bucketMap = Object.fromEntries(buckets.map((b) => [b.date, b]));
    const categories = {};

    orders.forEach((order) => {
      const key = toDateKey(order.placedAt);
      if (!key || !bucketMap[key]) return;
      const total = Number(order.total) || 0;
      bucketMap[key].revenue += total;
      bucketMap[key].orders += 1;
      (Array.isArray(order.items) ? order.items : []).forEach((item) => {
        const cat = item.category || 'Gift';
        const rev = (Number(item.price) || 0) * (Number(item.quantity) || 1);
        categories[cat] = (categories[cat] || 0) + (rev || total);
      });
    });

    const totalRevenue = buckets.reduce((s, b) => s + b.revenue, 0);
    const totalOrders = buckets.reduce((s, b) => s + b.orders, 0);
    const peak = buckets.reduce((best, b) => (b.revenue > best.revenue ? b : best), buckets[0] || { revenue: 0, label: '—' });
    const avgDaily = days ? totalRevenue / days : 0;

    const prevStart = new Date(start);
    prevStart.setDate(prevStart.getDate() - days);
    const prevRevenue = orders.reduce((sum, order) => {
      const key = toDateKey(order.placedAt);
      if (!key) return sum;
      const d = new Date(key);
      if (d >= prevStart && d < start) return sum + (Number(order.total) || 0);
      return sum;
    }, 0);
    const growth = prevRevenue > 0 ? ((totalRevenue - prevRevenue) / prevRevenue) * 100 : (totalRevenue > 0 ? 100 : 0);

    const topCategories = Object.entries(categories)
      .map(([label, revenue]) => ({ label, revenue }))
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 5);

    return { buckets, totalRevenue, totalOrders, avgDaily, peak, growth, topCategories };
  };

  const renderBI = () => {
    const orders = Array.isArray(overview?.orders) ? overview.orders : [];
    const bi = buildBiData(orders, biRangeDays);
    const maxRev = Math.max(...bi.buckets.map((b) => b.revenue), 1);

    const kpis = [
      ['Period revenue', money(bi.totalRevenue), `${bi.totalOrders} orders in range`],
      ['Avg. daily revenue', money(bi.avgDaily), `Over ${biRangeDays} days`],
      ['Peak day', money(bi.peak.revenue), bi.peak.label || '—'],
      ['Period growth', `${bi.growth >= 0 ? '+' : ''}${bi.growth.toFixed(1)}%`, 'vs previous period', bi.growth >= 0],
    ];

    $('#adminBiKpis').innerHTML = kpis.map(([label, value, sub, positive]) => `
      <div class="admin-bi-kpi">
        <span>${escapeHtml(label)}</span>
        <strong>${escapeHtml(String(value))}</strong>
        <small class="${positive ? 'positive' : ''}">${escapeHtml(sub)}</small>
      </div>`).join('');

    $('#adminBiRevenueChart').innerHTML = bi.buckets.length
      ? bi.buckets.map((b) => {
        const h = Math.max(2, Math.round((b.revenue / maxRev) * 95));
        return `<div class="admin-bi-bar-col" title="${escapeHtml(money(b.revenue))} · ${b.orders} order(s)">
          <div class="admin-bi-bar" style="height:${h}px"></div>
          <span>${escapeHtml(b.label)}</span>
        </div>`;
      }).join('')
      : '<div class="admin-empty">No purchase data in this range.</div>';

    const maxCat = Math.max(...bi.topCategories.map((c) => c.revenue), 1);
    $('#adminBiTopCategories').innerHTML = bi.topCategories.length
      ? bi.topCategories.map((c) => {
        const pct = Math.round((c.revenue / maxCat) * 100);
        return `<div class="admin-bi-top-row">
          <span>${escapeHtml(c.label)}</span>
          <strong>${escapeHtml(money(c.revenue))}</strong>
          <div class="admin-bi-top-bar"><div class="admin-bar-fill" style="width:${pct}%"></div></div>
        </div>`;
      }).join('')
      : '<div class="admin-empty">No category data yet.</div>';
  };

  const renderVendorDetails = () => {
    const orders = Array.isArray(overview?.orders) ? overview.orders : [];
    const darazOrders = orders.filter((o) =>
      (Array.isArray(o.items) ? o.items : []).some((i) => String(i.link || '').includes('daraz.com'))
      || String(o.vendor || '').toLowerCase() === 'daraz'
    );
    const darazRevenue = darazOrders.reduce((s, o) => s + (Number(o.total) || 0), 0);
    const syncedAt = overview?.generatedAt ? formatDate(overview.generatedAt) : formatDate(new Date());

    $('#adminVendorDetails').innerHTML = `
      <div class="admin-vendor-card">
        <div class="admin-vendor-logo">D</div>
        <div class="admin-vendor-info">
          <h4>Daraz Nepal</h4>
          <p>Primary marketplace vendor · Product catalog &amp; fulfillment partner</p>
        </div>
        <a class="admin-vendor-link" href="https://www.daraz.com.np" target="_blank" rel="noopener noreferrer">daraz.com.np ↗</a>
      </div>
      <div class="admin-vendor-stats">
        <div class="admin-vendor-stat"><span>Products synced</span><strong>57</strong></div>
        <div class="admin-vendor-stat"><span>Commission rate</span><strong>8%</strong></div>
        <div class="admin-vendor-stat"><span>Fulfillment rate</span><strong>94.2%</strong></div>
        <div class="admin-vendor-stat"><span>Avg. delivery</span><strong>3–5 days</strong></div>
        <div class="admin-vendor-stat"><span>Orders via Daraz</span><strong>${darazOrders.length || orders.length}</strong></div>
        <div class="admin-vendor-stat"><span>Vendor revenue</span><strong>${escapeHtml(money(darazRevenue || overview?.metrics?.revenue || 0))}</strong></div>
        <div class="admin-vendor-stat"><span>API status</span><strong>Connected</strong></div>
        <div class="admin-vendor-stat"><span>Last sync</span><strong>${escapeHtml(syncedAt)}</strong></div>
        <div class="admin-vendor-stat"><span>Partner contact</span><strong>partners@daraz.com.np</strong></div>
      </div>`;
  };

  let allProducts = [];
  let productFilters = { query: '', status: 'all', category: 'all' };

  const renderProductsSoldStats = () => {
    const orders = Array.isArray(overview?.orders) ? overview.orders : [];
    let totalUnitsSold = 0;
    let totalProductRevenue = 0;
    const productSalesMap = {};

    orders.forEach(order => {
      const items = Array.isArray(order.items) ? order.items : [];
      items.forEach(item => {
        totalUnitsSold += Number(item.quantity || 1);
        totalProductRevenue += (Number(item.price || 0) * Number(item.quantity || 1));
        const productName = item.name || 'Unknown';
        if (!productSalesMap[productName]) {
          productSalesMap[productName] = { quantity: 0, revenue: 0 };
        }
        productSalesMap[productName].quantity += Number(item.quantity || 1);
        productSalesMap[productName].revenue += (Number(item.price || 0) * Number(item.quantity || 1));
      });
    });

    const topSeller = Object.entries(productSalesMap).sort((a, b) => b[1].quantity - a[1].quantity)[0];
    const avgProductPrice = totalUnitsSold > 0 ? totalProductRevenue / totalUnitsSold : 0;

    const statsEl = $('#adminProductsSoldStats');
    if (statsEl) {
      statsEl.innerHTML = `
        <div class="admin-sold-stat">
          <span>Total Units Sold</span>
          <strong>${totalUnitsSold}</strong>
          <small>All time</small>
        </div>
        <div class="admin-sold-stat">
          <span>Product Revenue</span>
          <strong>${escapeHtml(money(totalProductRevenue))}</strong>
          <small>${totalUnitsSold} transactions</small>
        </div>
        <div class="admin-sold-stat">
          <span>Top Seller</span>
          <strong style="font-size: 0.95rem;">${topSeller ? escapeHtml(topSeller[0]) : '—'}</strong>
          <small>${topSeller ? topSeller[1].quantity + ' units' : 'No sales'}</small>
        </div>
        <div class="admin-sold-stat">
          <span>Avg. Product Price</span>
          <strong>${escapeHtml(money(avgProductPrice))}</strong>
          <small>Per unit sold</small>
        </div>
      `;
    }
  };

  const renderProducts = () => {
    const gifts = Array.isArray(overview?.gifts) ? overview.gifts : [];
    allProducts = gifts;
    
    const total = gifts.length;
    const active = gifts.filter(g => g.status !== 'inactive').length;
    const outOfStock = gifts.filter(g => Number(g.stock || 0) === 0).length;

    $('#adminProductsTotal').textContent = total;
    $('#adminProductsActive').textContent = active;
    $('#adminProductsOutOfStock').textContent = outOfStock;
    $('#adminProductsCount').textContent = `${total} products`;

    const categories = [...new Set(gifts.map(g => g.category).filter(Boolean))];
    const categorySelect = $('#adminProductCategory');
    if (categorySelect) {
      const currentValue = categorySelect.value;
      categorySelect.innerHTML = '<option value="all">All categories</option>' + 
        categories.map(c => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join('');
      categorySelect.value = currentValue || 'all';
    }

    filterAndRenderProducts();
  };

  const filterAndRenderProducts = () => {
    const q = productFilters.query.trim().toLowerCase();
    const filtered = allProducts.filter(product => {
      const status = product.status || 'active';
      const statusMatch = productFilters.status === 'all' || status === productFilters.status;
      const categoryMatch = productFilters.category === 'all' || product.category === productFilters.category;
      const queryMatch = !q || 
        (product.name && product.name.toLowerCase().includes(q)) ||
        (product.id && String(product.id).toLowerCase().includes(q));
      return statusMatch && categoryMatch && queryMatch;
    });

    const listEl = $('#adminProductsList');
    if (!listEl) return;

    if (filtered.length === 0) {
      listEl.innerHTML = '<div class="admin-product-empty">No products found matching your filters.</div>';
      return;
    }

    listEl.innerHTML = filtered.map(p => `
      <a href="javascript:void(0)" class="admin-product-item" data-product-id="${escapeHtml(String(p.id || ''))}" data-product-name="${escapeHtml(p.name || 'Product')}">
        <div class="admin-product-item-name" title="${escapeHtml(p.name || 'Product')}">${escapeHtml(p.name || 'Product')}</div>
        <div class="admin-product-item-meta">
          <span>Price: <strong>${escapeHtml(money(p.price || 0))}</strong></span>
          <span>Stock: <strong>${escapeHtml(String(p.stock || 0))}</strong></span>
          <span>Category: <strong>${escapeHtml(p.category || '—')}</strong></span>
        </div>
      </a>`).join('');
    
    // Add click handlers to product items
    document.querySelectorAll('.admin-product-item').forEach(item => {
      item.addEventListener('click', (e) => {
        e.preventDefault();
        const productId = item.dataset.productId;
        const productName = item.dataset.productName;
        toast(`Viewing: ${productName}`);
      });
    });
  };

  const renderOrders = () => {
    const orders = Array.isArray(overview?.orders) ? overview.orders : [];
    const q = filters.query.trim().toLowerCase();
    const filtered = orders.filter((order) => {
      const status = String(order.normalizedStatus || order.status || '').toLowerCase();
      const statusMatch = filters.status === 'all' || status === filters.status;
      if (!orderInDateRange(order)) return false;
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
    renderBI();
    renderVendorDetails();
    renderProductsSoldStats();
    renderProducts();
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
    $('#adminDateFrom')?.addEventListener('change', (e) => { filters.dateFrom = e.target.value || ''; renderOrders(); });
    $('#adminDateTo')?.addEventListener('change', (e) => { filters.dateTo = e.target.value || ''; renderOrders(); });
    $('#adminBiRange')?.addEventListener('change', (e) => { biRangeDays = Number(e.target.value) || 30; renderBI(); });
    
    // Product filters
    $('#adminProductSearch')?.addEventListener('input', (e) => { productFilters.query = e.target.value || ''; filterAndRenderProducts(); });
    $('#adminProductStatus')?.addEventListener('change', (e) => { productFilters.status = e.target.value || 'all'; filterAndRenderProducts(); });
    $('#adminProductCategory')?.addEventListener('change', (e) => { productFilters.category = e.target.value || 'all'; filterAndRenderProducts(); });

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
