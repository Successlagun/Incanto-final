'use strict';

/* ─── GIFT DISPLAY ───────────────────────── */
window.displayResults = function(gifts) {
  const section = $('#results');
  const grid = $('#recommendationsGrid');
  const list = $('#recommendationsList');
  const title = $('#resultsTitle');
  if (!section || !grid || !list || !title) return;

  const recipientNames = {
    partner: 'your partner', friend: 'your friend', mom: 'mom',
    dad: 'dad', sibling: 'your sibling', colleague: 'your colleague',
    child: 'the little one', grandparent: 'grandma or grandpa'
  };
  if (state.inputs.recipient && recipientNames[state.inputs.recipient]) {
    title.textContent = `Perfect gifts for ${recipientNames[state.inputs.recipient]} ✨`;
  }

  grid.innerHTML = '';
  list.innerHTML = '';
  if (!Array.isArray(gifts) || gifts.length === 0) {
    grid.innerHTML = '<div class="results-empty">No gifts found in this price range. Try widening your budget.</div>';
    section.style.display = 'block';
    return;
  }

  // Show every recommendation as a normal card, each labelled with its rank.
  gifts.forEach((gift, idx) => grid.appendChild(createGiftCard(gift, idx, idx + 1)));

  section.style.display = 'block';
  requestAnimationFrame(() => section.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  $$('.gift-card').forEach((card, idx) => { card.style.animationDelay = `${idx * 0.1}s`; });
  renderCart();
  renderRecentlyViewed();
};

window.createRecommendationListItem = function(gift, rank) {
  const row = document.createElement('div');
  row.className = `recommendation-row${gift.aiPick ? ' ai-pick' : ''}`;
  row.innerHTML = `
    <div class="recommendation-rank">${gift.aiPick ? '✦' : '#' + rank}</div>
    <div class="recommendation-main">
      <strong>${escapeHtml(gift.name || 'Gift item')}</strong>
      <span>${escapeHtml(gift.description || gift.reason || 'Recommended for your current choices.')}</span>
    </div>
    <div class="recommendation-meta">
      <span>${escapeHtml(gift.category || 'Gift')}</span>
      <strong>${escapeHtml(gift.priceLabel || 'Price unavailable')}</strong>
    </div>
    <div class="recommendation-actions">
      <button class="icon-menu-btn" type="button" aria-label="More actions">...</button>
      <div class="overflow-menu">
        <button type="button" data-action="cart">Add to Cart</button>
        <button type="button" data-action="save">Save</button>
        <button type="button" data-action="buy">Buy</button>
      </div>
    </div>
  `;
  const menuBtn = row.querySelector('.icon-menu-btn');
  const menu = row.querySelector('.overflow-menu');
  menuBtn?.addEventListener('click', (e) => {
    e.stopPropagation();
    $$('.overflow-menu.open').forEach(m => { if (m !== menu) m.classList.remove('open'); });
    menu?.classList.toggle('open');
  });
  row.querySelector('[data-action="cart"]')?.addEventListener('click', () => addToCart(gift));
  row.querySelector('[data-action="save"]')?.addEventListener('click', () => toggleFavorite(gift, null));
  row.querySelector('[data-action="buy"]')?.addEventListener('click', () => showPurchaseConfirmation(gift));
  row.addEventListener('click', (e) => {
    if (e.target.closest('button')) return;
    addToRecentlyViewed(gift);
    renderRecentlyViewed();
  });
  return row;
};

window.createGiftCard = function(gift, idx = 0, rank = null) {
  const isFaved = state.favorites.some(f => String(f.id) === String(gift.id));
  const div = document.createElement('div');
  div.className = `gift-card${gift.aiPick ? ' ai-pick' : ''}`;
  div.dataset.id = gift.id;
  div.dataset.price = gift.price;
  const safeTagsHtml = (gift.tags || []).slice(0, 4).map(tag => `<span>${escapeHtml(tag)}</span>`).join('');
  const hasImage = Boolean(gift.imageUrl);
  const imageHtml = hasImage ? `<img src="${escapeHtml(gift.imageUrl)}" alt="" class="gift-image" loading="lazy" onerror="this.hidden=true;this.closest('.gift-img-wrap')?.classList.add('image-missing');" />` : '';
  const aiPickBadge = gift.aiPick ? `<div class="ai-pick-badge">✦ AI Top Pick</div>` : '';
  const reasonLabel = gift.aiPick ? "✦ Why the AI chose this" : "✦ Why it's perfect";
  const reasonText = gift.aiPick && gift.aiReason ? gift.aiReason : (gift.reason || '');
  // Only render the "why" box when there's an actual reason (avoids empty boxes).
  const reasonHtml = String(reasonText).trim()
    ? `<div class="gift-ai-reason"><strong>${reasonLabel}</strong> ${escapeHtml(reasonText)}</div>`
    : '';
  const rankHtml = rank != null
    ? `<span class="gift-rank" style="display:inline-flex;align-self:flex-start;align-items:center;font-size:0.72rem;font-weight:700;letter-spacing:0.04em;color:var(--gold);background:rgba(250,208,122,0.12);border:1px solid rgba(250,208,122,0.32);border-radius:999px;padding:2px 10px;margin-bottom:10px;">#${rank}</span>`
    : '';

  div.innerHTML = `
    <div class="gift-img-wrap ${hasImage ? '' : 'image-missing'}">
      ${imageHtml}
      ${aiPickBadge}
      <div class="gift-image-placeholder" aria-hidden="true">
        <span>${escapeHtml(gift.category || 'Gift')}</span>
        <strong>${escapeHtml(gift.name || 'Gift item')}</strong>
      </div>
      <span class="gift-emoji-fallback" aria-hidden="true">${escapeHtml(gift.emoji || '🎁')}</span>
      <div class="gift-badge">${escapeHtml(gift.availability || gift.badge || 'Available')}</div>
      <button type="button" class="fav-btn ${isFaved ? 'saved' : ''}" data-id="${gift.id}" title="Save to favorites">
        ${isFaved ? '❤️' : '🤍'}
      </button>
    </div>
    <div class="gift-body">
      ${rankHtml}
      <h3 class="gift-name">${escapeHtml(gift.name || 'Gift item')}</h3>
      <div class="gift-meta">
        <span>${escapeHtml(gift.category || 'Gift')}</span>
        <span>${escapeHtml((gift.recipients || []).join(', ') || 'Anyone')}</span>
        <span>${escapeHtml((gift.occasions || []).join(', ') || 'Any occasion')}</span>
      </div>
      <p class="gift-desc">${escapeHtml(gift.description || 'A thoughtful recommendation based on your choices.')}</p>
      ${safeTagsHtml ? `<div class="gift-tags">${safeTagsHtml}</div>` : ''}
      ${reasonHtml}
      <div class="gift-footer">
        <div class="gift-price">${escapeHtml(gift.priceLabel || 'Price unavailable')} <span>onwards</span></div>
        <button class="btn-cart" type="button" data-gift-id="${gift.id}">Add to Cart</button>
        <a href="#" class="btn-buy" data-gift-id="${gift.id}" data-link="${escapeHtml(gift.link || '#')}">Buy</a>
      </div>
    </div>
  `;

  div.querySelector('.fav-btn')?.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); toggleFavorite(gift, div.querySelector('.fav-btn')); });
  div.querySelector('.btn-cart')?.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); addToCart(gift); });
  div.addEventListener('click', (e) => {
    if (e.target.closest('button, a')) return;
    addToRecentlyViewed(gift);
    renderRecentlyViewed();
  });
  return div;
};

/* ─── CART RENDERING ─────────────────────── */
window.renderCart = function() {
  const section = $('#cartSection');
  const grid = $('#cartGrid');
  const count = $('#cartCount');
  if (!section || !grid || !count) return;
  const totalItems = state.cart.reduce((s, i) => s + (i.quantity || 1), 0);
  count.textContent = totalItems;
  updateCartBadge();
  if (state.cart.length === 0) { section.style.display = 'none'; grid.innerHTML = ''; return; }
  grid.innerHTML = '';
  state.cart.forEach(item => {
    const card = document.createElement('div');
    card.className = 'cart-card';
    card.innerHTML = `
      <div class="cart-emoji">${escapeHtml(item.emoji || '🎁')}</div>
      <div class="cart-info">
        <strong>${escapeHtml(item.name)}</strong>
        <span>${escapeHtml(item.priceLabel)} · Qty ${item.quantity || 1}</span>
      </div>
      <button class="cart-remove" type="button" data-id="${escapeHtml(String(item.id))}">Remove</button>
    `;
    card.querySelector('.cart-remove')?.addEventListener('click', () => removeFromCart(item.id));
    grid.appendChild(card);
  });
  section.style.display = 'block';
};

window.renderCartPage = function() {
  const list = $('#cartPageList');
  const count = $('#cartPageCount');
  const total = $('#cartPageTotal');
  const checkoutBtn = $('#checkoutCartBtn');
  if (!list || !count || !total || !checkoutBtn) return;
  const totalItems = state.cart.reduce((s, i) => s + (i.quantity || 1), 0);
  const cartTotal = getCartTotal();
  count.textContent = totalItems;
  total.textContent = cartTotal ? `Rs. ${cartTotal.toLocaleString('en-IN')}` : 'Rs. 0';
  checkoutBtn.disabled = state.cart.length === 0;
  updateCartBadge();
  if (state.cart.length === 0) { list.innerHTML = '<div class="shop-empty">Your cart is empty. Add gifts from recommendations or trending items.</div>'; return; }
  list.innerHTML = '';
  state.cart.forEach(item => {
    const row = document.createElement('div');
    row.className = 'shop-row';
    row.innerHTML = `
      <div class="shop-emoji">${escapeHtml(item.emoji || '🎁')}</div>
      <div class="shop-info">
        <h3>${escapeHtml(item.name || 'Gift item')}</h3>
        <p>${escapeHtml(item.description || item.reason || 'Saved for checkout.')}</p>
        <strong>${escapeHtml(item.priceLabel || 'Price unavailable')}</strong>
      </div>
      <div class="shop-controls">
        <div class="qty-control">
          <button type="button" data-action="decrease">-</button>
          <span>${item.quantity || 1}</span>
          <button type="button" data-action="increase">+</button>
        </div>
        <button class="btn-secondary" type="button" data-action="buy">Buy</button>
        <button class="cart-remove" type="button" data-action="remove">Remove</button>
      </div>
    `;
    row.querySelector('[data-action="decrease"]')?.addEventListener('click', () => changeCartQuantity(item.id, -1));
    row.querySelector('[data-action="increase"]')?.addEventListener('click', () => changeCartQuantity(item.id, 1));
    row.querySelector('[data-action="remove"]')?.addEventListener('click', () => removeFromCart(item.id));
    row.querySelector('[data-action="buy"]')?.addEventListener('click', () => showSingleCartItemPurchase(item));
    list.appendChild(row);
  });
};

window.renderRecentlyViewed = function() {
  const grid = $('#recentGrid');
  const section = $('#recentSection');
  if (!grid || !section) return;
  if (state.recentlyViewed.length === 0) { section.style.display = 'none'; grid.innerHTML = ''; return; }
  grid.innerHTML = '';
  state.recentlyViewed.forEach(gift => {
    const viewedDate = gift.viewedAt ? new Date(gift.viewedAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : 'Recent';
    const card = document.createElement('div');
    card.className = 'recent-card';
    card.innerHTML = `
      <div class="recent-emoji">${escapeHtml(gift.emoji || '🎁')}</div>
      <div class="recent-meta">${escapeHtml(gift.category || 'Gift')} · ${escapeHtml(viewedDate)}</div>
      <div class="recent-name">${escapeHtml(gift.name || 'Gift item')}</div>
      <div class="recent-desc">${escapeHtml(gift.description || gift.reason || 'Recently viewed.')}</div>
      <div class="recent-footer">
        <div class="recent-price">${escapeHtml(gift.priceLabel || 'Price unavailable')}</div>
        <button class="recent-buy" type="button">View</button>
      </div>
    `;
    card.querySelector('.recent-buy')?.addEventListener('click', () => showPurchaseConfirmation(gift));
    grid.appendChild(card);
  });
  section.style.display = 'block';
};

window.renderSavedItemsPage = function() {
  const list = $('#savedPageList');
  const count = $('#savedPageCount');
  if (!list || !count) return;
  count.textContent = state.favorites.length;
  if (state.favorites.length === 0) {
    list.innerHTML = `<div class="shop-empty saved-empty"><h3>No saved items yet.</h3><p>Save gifts from recommendations or trending items.</p><a class="btn-primary" href="finder.html#finder">Find Gifts</a></div>`;
    return;
  }
  list.innerHTML = '';
  state.favorites.forEach(fav => {
    const row = document.createElement('div');
    row.className = 'shop-row saved-row';
    row.innerHTML = `
      <div class="shop-emoji">${escapeHtml(fav.emoji || '🎁')}</div>
      <div class="shop-info">
        <h3>${escapeHtml(fav.name || 'Saved gift')}</h3>
        <p>${escapeHtml(fav.description || fav.reason || 'Saved to your wishlist.')}</p>
        <strong>${escapeHtml(fav.priceLabel || 'Price unavailable')}</strong>
      </div>
      <div class="shop-controls">
        <button class="btn-secondary" type="button" data-action="cart">Move to Cart</button>
        <button class="btn-buy" type="button" data-action="buy">Buy</button>
        <button class="cart-remove" type="button" data-action="remove">Remove</button>
      </div>
    `;
    row.querySelector('[data-action="cart"]')?.addEventListener('click', async () => { await addToCart(fav); toggleFavorite(fav, null); renderSavedItemsPage(); });
    row.querySelector('[data-action="buy"]')?.addEventListener('click', () => showPurchaseConfirmation({ ...fav, reason: fav.reason || 'Saved from your wishlist.', link: fav.link || '#' }));
    row.querySelector('[data-action="remove"]')?.addEventListener('click', () => { toggleFavorite(fav, null); renderSavedItemsPage(); });
    list.appendChild(row);
  });
};

window.renderOrdersPage = function() {
  const list = $('#ordersList');
  if (!list) return;
  if (state.orders.length === 0) { list.innerHTML = '<div class="shop-empty">No purchases yet. Completed checkouts will appear here.</div>'; return; }
  list.innerHTML = '';
  state.orders.forEach(order => {
    const card = document.createElement('div');
    card.className = 'order-card';
    const date = new Date(order.placedAt).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
    const items = order.items || [];
    card.innerHTML = `
      <div class="order-head">
        <div><span>${escapeHtml(order.id)}</span><h3>${items.length} item${items.length === 1 ? '' : 's'} bought</h3></div>
        <strong>${escapeHtml(order.status || 'Confirmed')}</strong>
      </div>
      <div class="order-meta">${escapeHtml(date)} · ${escapeHtml(order.paymentMethod || 'payment')}</div>
      <div class="order-items">${items.map(item => `<div class="order-item"><span>${escapeHtml(item.emoji || '🎁')}</span><div><strong>${escapeHtml(item.name || 'Gift item')}</strong><small>${escapeHtml(item.priceLabel || 'Price unavailable')} · Qty ${item.quantity || 1}</small></div></div>`).join('')}</div>
      <div class="shop-total">${order.total ? `Rs. ${Number(order.total).toLocaleString('en-IN')}` : 'Total unavailable'}</div>
      ${order.shippingAddress ? `<div class="order-address"><span>📍</span> ${escapeHtml(order.shippingAddress)}</div>` : ''}
      <button class="btn-secondary order-recommend-btn" type="button">Recommend similar gifts</button>
    `;
    card.querySelector('.order-recommend-btn')?.addEventListener('click', () => recommendFromOrder(order));
    list.appendChild(card);
  });
};

window.updateFavoritesUI = function() {
  const bar = $('#favoritesBar');
  const count = $('#favCount');
  const navCount = $('#navFavCount');
  const mobileCount = $('#mobileFavCount');
  if (navCount) navCount.textContent = state.favorites.length;
  if (mobileCount) mobileCount.textContent = state.favorites.length;
  renderSavedItemsPage();
  if (!bar || !count) return;
  if (state.favorites.length > 0) { bar.style.display = 'flex'; count.textContent = state.favorites.length; }
  else { bar.style.display = 'none'; }
};

window.updateCartBadge = function() {
  const badge = $('#navCartCount');
  const totalItems = state.cart.reduce((s, i) => s + (i.quantity || 1), 0);
  if (badge) badge.textContent = totalItems;
  const banner = $('#quickCartBanner');
  const countLabel = $('#quickCartItemsCount');
  if (banner) banner.style.display = totalItems > 0 ? 'flex' : 'none';
  if (countLabel) countLabel.textContent = totalItems;
  return totalItems;
};

window.updateCartUI = function() {
  renderCart();
  renderCartPage();
  updateCartBadge();
};