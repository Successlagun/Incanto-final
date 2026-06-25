'use strict';

/* ─── RECIPIENT OPTIONS ──────────────────── */
window.updateRecipientOptions = function(occasion) {
  const allowedRecipients = recipientOptionsByOccasion[occasion] || allRecipientOptions;
  const hint = recipientHintsByOccasion[occasion] || 'Choose the person you are buying for.';
  $$('#step-2 .choice-btn').forEach(btn => {
    const val = btn.dataset.value;
    const allowed = allowedRecipients.includes(val);
    btn.style.display = allowed ? '' : 'none';
    btn.classList.remove('selected');
    if (!allowed && state.inputs.recipient === val) state.inputs.recipient = null;
  });
  const hintEl = $('#step-2 .step-hint');
  if (hintEl) hintEl.textContent = hint;
  if ($('#next2')) $('#next2').disabled = true;
};

window.updateAiChoiceIntro = function() {
  const intro = $('#aiChoiceIntro');
  if (!intro) return;
  if (state.inputs.occasion || state.inputs.recipient) {
    const parts = [];
    if (state.inputs.occasion) parts.push(state.inputs.occasion);
    if (state.inputs.recipient) parts.push(`for ${state.inputs.recipient}`);
    intro.textContent = `AI pick ${parts.join(' ')}`;
  } else {
    intro.textContent = 'Or let AI pick for you';
  }
};

/* ─── FINDER STEP NAVIGATION ─────────────── */
window.goToStep = function(step) {
  if (step < 1 || step > state.totalSteps) return;
  $(`.pstep[data-step="${state.currentStep}"]`)?.classList.remove('active');
  $(`.pstep[data-step="${state.currentStep}"]`)?.classList.add('completed');
  state.currentStep = step;
  $$('.finder-step').forEach(s => s.classList.remove('active'));
  $(`#step-${step}`)?.classList.add('active');
  $$('.pstep').forEach(s => {
    const n = parseInt(s.dataset.step);
    s.classList.remove('active', 'completed');
    if (n < step) s.classList.add('completed');
    if (n === step) s.classList.add('active');
  });
  if ($('#progressFill')) $('#progressFill').style.width = `${((step - 1) / (state.totalSteps - 1)) * 100}%`;
  $('#finder')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
};

window.restartFinder = function() {
  state.inputs = { occasion: null, recipient: null, minBudget: 500, budget: 2500, interests: [], personality: null };
  state.currentStep = 1;
  state.currentResults = [];
  state.aiConversationHistory = [];
  state.aiRanked = false;
  state.aiUsed = false;
  $$('.choice-btn, .tag-btn, .pers-btn').forEach(b => b.classList.remove('selected'));
  $$('.btn-next').forEach(b => b.disabled = true);
  if ($('#next3')) $('#next3').disabled = false;
  if ($('#budgetSlider')) $('#budgetSlider').value = 2500;
  if ($('#minBudgetInput')) $('#minBudgetInput').value = 500;
  if ($('#maxBudgetInput')) $('#maxBudgetInput').value = 2500;
  if ($('#minBudgetVal')) $('#minBudgetVal').textContent = '500';
  if ($('#budgetVal')) $('#budgetVal').textContent = '2,500';
  $$('.preset-btn').forEach(b => b.classList.remove('active'));
  $$('.finder-step').forEach(s => s.classList.remove('active'));
  $('#step-1')?.classList.add('active');
  $$('.pstep').forEach(s => s.classList.remove('active', 'completed'));
  $('.pstep[data-step="1"]')?.classList.add('active');
  if ($('#progressFill')) $('#progressFill').style.width = '0%';
  if ($('#results')) $('#results').style.display = 'none';
  const aiAnswer = $('#aiChoiceAnswer');
  if (aiAnswer) { aiAnswer.style.display = 'none'; aiAnswer.innerHTML = ''; }
  updateAiChoiceIntro();
  const recipientHint = $('#step-2 .step-hint');
  if (recipientHint) recipientHint.textContent = 'Tell us about your recipient';
  $('#finder')?.scrollIntoView({ behavior: 'smooth' });
};

window.loadMoreGifts = function() {
  const btn = $('#loadMoreBtn');
  btn.textContent = 'Loading more...';
  btn.disabled = true;
  setTimeout(() => {
    const currentIds = state.currentResults.map(g => g.id);
    const more = REAL_WORLD_GIFT_DATABASE.filter(g => isWithinBudgetRange(g.price) && !currentIds.includes(g.id)).slice(0, 3);
    if (more.length > 0) {
      const grid = $('#recommendationsGrid');
      const startRank = state.currentResults.length;
      more.forEach((gift, idx) => {
        const card = createGiftCard(gift, idx, startRank + idx + 1);
        card.style.animationDelay = `${idx * 0.1}s`;
        grid.appendChild(card);
        state.currentResults.push(gift);
      });
      btn.textContent = 'Show More Like These';
      btn.disabled = false;
      showToast('Loaded more gift ideas! 🎁');
    } else {
      btn.textContent = 'All gifts shown ✨';
      btn.disabled = true;
    }
  }, 500);
};

/* ─── BUDGET SLIDER ──────────────────────── */
window.initBudgetSlider = function() {
  const slider = $('#budgetSlider');
  const val = $('#budgetVal');
  const minVal = $('#minBudgetVal');
  const minInput = $('#minBudgetInput');
  const maxInput = $('#maxBudgetInput');
  if (!slider) return;
  const syncBudgetUI = () => {
    const { minBudget, maxBudget } = getBudgetRange();
    state.inputs.minBudget = minBudget;
    state.inputs.budget = maxBudget;
    if (slider) slider.value = maxBudget;
    if (minInput) minInput.value = minBudget;
    if (maxInput) maxInput.value = maxBudget;
    if (minVal) minVal.textContent = minBudget.toLocaleString('en-IN');
    if (val) val.textContent = maxBudget.toLocaleString('en-IN');
    updateSliderBackground(slider);
  };
  slider.addEventListener('input', function() {
    state.inputs.budget = Math.max(parseInt(this.value, 10), Number(state.inputs.minBudget) || 0);
    syncBudgetUI();
  });
  minInput?.addEventListener('input', function() {
    state.inputs.minBudget = Math.max(0, parseInt(this.value, 10) || 0);
    if (state.inputs.minBudget > state.inputs.budget) state.inputs.budget = state.inputs.minBudget;
    syncBudgetUI();
  });
  maxInput?.addEventListener('input', function() {
    state.inputs.budget = Math.max(0, parseInt(this.value, 10) || 0);
    if (state.inputs.budget < state.inputs.minBudget) state.inputs.minBudget = state.inputs.budget;
    syncBudgetUI();
  });
  $$('.preset-btn').forEach(btn => {
    btn.addEventListener('click', function(e) {
      e.preventDefault();
      $$('.preset-btn').forEach(b => b.classList.remove('active'));
      this.classList.add('active');
      const v = parseInt(this.dataset.val);
      const defaultMins = { 1000: 0, 3000: 1000, 7000: 3000, 15000: 7000 };
      const min = this.dataset.min !== undefined ? parseInt(this.dataset.min, 10) : (defaultMins[v] || 0);
      slider.value = v;
      state.inputs.minBudget = min;
      state.inputs.budget = v;
      syncBudgetUI();
    });
  });
  syncBudgetUI();
};

window.updateSliderBackground = function(slider) {
  if (!slider) return;
  const pct = ((slider.value - slider.min) / (slider.max - slider.min)) * 100;
  slider.style.background = `linear-gradient(90deg, var(--rose) 0%, var(--gold) ${pct}%, var(--border) ${pct}%)`;
};

/* ─── FILTERS ────────────────────────────── */
window.initFilters = function() {
  $$('.btn-filter').forEach(btn => {
    btn.addEventListener('click', function() {
      $$('.btn-filter').forEach(b => b.classList.remove('active'));
      this.classList.add('active');
      $$('.gift-card').forEach(card => {
        const price = parseInt(card.dataset.price);
        const f = this.dataset.filter;
        let show = true;
        if (f === 'under2k') show = price < 2000;
        else if (f === '2kto5k') show = price >= 2000 && price <= 5000;
        else if (f === 'above5k') show = price > 5000;
        card.style.display = show ? 'block' : 'none';
      });
    });
  });
};

/* ─── FINDER INIT ────────────────────────── */
window.initFinder = function() {
  $$('#step-1 .choice-btn, #step-2 .choice-btn').forEach(btn => {
    btn.addEventListener('click', function(e) {
      e.preventDefault();
      const stepId = this.closest('.finder-step').id;
      $$(`#${stepId} .choice-btn`).forEach(b => b.classList.remove('selected'));
      this.classList.add('selected');
      if (stepId === 'step-1') {
        state.inputs.occasion = this.dataset.value;
        if ($('#next1')) $('#next1').disabled = false;
        updateRecipientOptions(this.dataset.value);
      } else if (stepId === 'step-2') {
        state.inputs.recipient = this.dataset.value;
        if ($('#next2')) $('#next2').disabled = false;
      }
    });
  });
  $$('.tag-btn').forEach(btn => {
    btn.addEventListener('click', function(e) {
      e.preventDefault();
      this.classList.toggle('selected');
      const val = this.dataset.value;
      if (this.classList.contains('selected')) state.inputs.interests.push(val);
      else state.inputs.interests = state.inputs.interests.filter(i => i !== val);
    });
  });
  $$('.pers-btn').forEach(btn => {
    btn.addEventListener('click', function(e) {
      e.preventDefault();
      $$('.pers-btn').forEach(b => b.classList.remove('selected'));
      this.classList.add('selected');
      state.inputs.personality = this.dataset.value;
    });
  });
  $$('.btn-next').forEach(btn => {
    btn.addEventListener('click', function(e) {
      e.preventDefault();
      goToStep(parseInt(this.id.replace('next', '')) + 1);
    });
  });
  $$('.btn-back').forEach(btn => {
    btn.addEventListener('click', function(e) {
      e.preventDefault();
      goToStep(parseInt(this.closest('.finder-step').id.split('-')[1]) - 1);
    });
  });
  $('#findGifts')?.addEventListener('click', window.IncantoFindGifts);
  $('#restartBtn')?.addEventListener('click', restartFinder);
  $('#loadMoreBtn')?.addEventListener('click', loadMoreGifts);
  $('#viewFavsBtn')?.addEventListener('click', showSavedItemsPage);
  $('#modalClose')?.addEventListener('click', () => $('#favsModal')?.classList.remove('open'));
  $('#favsModal')?.addEventListener('click', (e) => { if (e.target === $('#favsModal')) $('#favsModal')?.classList.remove('open'); });
};

/* ─── CART ACTIONS ───────────────────────── */
window.addToRecentlyViewed = function(gift, options = {}) {
  const { sync = true } = options;
  state.recentlyViewed = state.recentlyViewed.filter(item => item.id !== gift.id);
  state.recentlyViewed.unshift({ ...normalizeGiftForStorage(gift), viewedAt: new Date().toISOString() });
  state.recentlyViewed = state.recentlyViewed.slice(0, 6);
  writeScopedArray('recentlyViewed', state.recentlyViewed);
  if (sync && state.isAuthenticated) {
    apiFetch('/users/recently-viewed', { method: 'POST', body: JSON.stringify({ gift: normalizeGiftForStorage(gift) }) }).catch(() => {});
  }
};

window.getCartTotal = function() {
  return state.cart.reduce((sum, item) => sum + ((Number(item.price) || 0) * (item.quantity || 1)), 0);
};

window.normalizeGiftForStorage = function(gift) {
  const price = gift.price != null ? Number(gift.price) : parsePriceLabel(gift.priceLabel);
  return {
    id: gift.id, name: gift.name, description: gift.description || '',
    category: gift.category || 'Gift', emoji: gift.emoji || '🎁',
    price: Number.isFinite(price) ? price : null, priceLabel: gift.priceLabel || 'Price unavailable',
    quantity: gift.quantity || 1, reason: gift.reason || '', link: gift.link || '#',
  };
};

window.addToCart = async function(gift) {
  if (!requireLoginForAction('cart', gift)) return;
  const normalizedGift = normalizeGiftForStorage(gift);
  const existing = state.cart.find(item => String(item.id) === String(normalizedGift.id));
  if (existing) { existing.quantity = (Number(existing.quantity) || 1) + 1; }
  else { state.cart.unshift({ ...normalizedGift, quantity: 1, addedAt: new Date().toISOString() }); }
  writeScopedArray('cart', state.cart);
  updateCartUI();
  showToast(existing ? `"${normalizedGift.name}" quantity updated.` : `"${normalizedGift.name}" added to your cart.`);
  if (!state.isAuthenticated) return;
  try {
    const { ok, data } = await apiFetch('/users/cart', { method: 'POST', body: JSON.stringify({ gift: normalizedGift }) });
    if (ok && data?.data?.user) { updateStoredUser(data.data.user); state.cart = Array.isArray(state.user.cart) ? state.user.cart : state.cart; writeScopedArray('cart', state.cart); updateCartUI(); }
  } catch (_err) {}
};

window.removeFromCart = async function(giftId) {
  const removedItem = state.cart.find(item => String(item.id) === String(giftId));
  state.cart = state.cart.filter(item => String(item.id) !== String(giftId));
  writeScopedArray('cart', state.cart);
  updateCartUI();
  if (removedItem) showToast(`Removed "${removedItem.name}" from your cart.`);
  if (!state.isAuthenticated) return;
  try {
    const { ok, data } = await apiFetch(`/users/cart/${encodeURIComponent(giftId)}`, { method: 'DELETE' });
    if (ok && data?.data?.user) { updateStoredUser(data.data.user); state.cart = Array.isArray(state.user.cart) ? state.user.cart : state.cart; writeScopedArray('cart', state.cart); updateCartUI(); }
  } catch (_err) {}
};

window.changeCartQuantity = async function(giftId, delta) {
  const item = state.cart.find(i => String(i.id) === String(giftId));
  if (!item) return;
  item.quantity = Math.max(1, (item.quantity || 1) + delta);
  writeScopedArray('cart', state.cart);
  updateCartUI();
  showToast(`Quantity for "${item.name}" is now ${item.quantity}.`);
  if (!state.isAuthenticated) return;
  try {
    const { ok, data } = await apiFetch(`/users/cart/${encodeURIComponent(giftId)}`, { method: 'PUT', body: JSON.stringify({ quantity: item.quantity }) });
    if (ok && data?.data?.user) { updateStoredUser(data.data.user); state.cart = Array.isArray(state.user.cart) ? state.user.cart : state.cart; writeScopedArray('cart', state.cart); updateCartUI(); }
  } catch (_err) {}
};

window.toggleFavorite = function(gift, btn) {
  const normalized = normalizeGiftForStorage(gift);
  const idx = state.favorites.findIndex(f => String(f.id) === String(normalized.id));
  if (idx > -1) {
    state.favorites.splice(idx, 1);
    btn?.classList.remove('saved');
    if (btn) btn.textContent = '🤍';
    showToast(`Removed "${normalized.name}" from saved items.`);
  } else {
    state.favorites.push(normalized);
    btn?.classList.add('saved');
    if (btn) btn.textContent = '❤️';
    showToast(`Saved "${normalized.name}".`);
  }
  writeScopedArray('favorites', state.favorites);
  updateFavoritesUI();
  if (state.isAuthenticated) {
    const method = idx > -1 ? 'DELETE' : 'POST';
    const path = idx > -1 ? `/users/favorites/${encodeURIComponent(normalized.id)}` : '/users/favorites';
    apiFetch(path, { method, body: method === 'POST' ? JSON.stringify({ gift: normalized }) : undefined })
      .then(({ ok, data }) => {
        if (ok && data?.data?.user) { updateStoredUser(data.data.user); state.favorites = Array.isArray(state.user.favorites) ? state.user.favorites : state.favorites; writeScopedArray('favorites', state.favorites); updateFavoritesUI(); }
      }).catch(() => {});
  }
};

window.showSavedItemsPage = function() {
  renderSavedItemsPage();
  window.location.hash = '#saved';
  handleRouting();
};

window.showCartPage = function() {
  renderCartPage();
  window.location.hash = '#cart';
  handleRouting();
};

window.recommendFromOrder = function(order) {
  const items = Array.isArray(order?.items) ? order.items : [];
  if (!items.length) { showToast('No purchased items found for recommendations.'); return; }
  const tags = items.flatMap(item => normalizeGiftList([item.category, item.name, item.description])).filter(Boolean);
  state.inputs.interests = [...new Set(tags)].slice(0, 5);
  state.inputs.minBudget = 0;
  state.inputs.budget = Math.max(2500, ...items.map(item => Number(item.price) || 0));
  state.inputs.occasion = state.inputs.occasion || 'justbecause';
  window.location.href = IS_PAYMENT_PAGE ? 'finder.html#finder' : '#finder';
  handleRouting();
  showToast(`Finding ideas inspired by your purchase history.`);
  window.setTimeout(() => generateResults(), 250);
};

window.openFavoritesModal = function() {
  const body = $('#modalBody');
  if (!body) return;
  body.innerHTML = '';
  if (state.favorites.length === 0) {
    body.innerHTML = '<div class="modal-empty">No saved gifts yet. Start exploring.</div>';
  } else {
    state.favorites.forEach(fav => {
      const item = document.createElement('div');
      item.className = 'modal-gift-item';
      item.innerHTML = `
        <div class="modal-gift-emoji">${escapeHtml(fav.emoji || '🎁')}</div>
        <div class="modal-gift-info"><strong>${escapeHtml(fav.name)}</strong><span>${escapeHtml(fav.priceLabel || 'Price unavailable')}</span></div>
        <button class="btn-secondary modal-cart" type="button" style="font-size:.78rem;padding:8px 14px;">Move to cart</button>
        <button class="btn-secondary modal-remove" type="button" style="font-size:.78rem;padding:8px 14px;">Remove</button>
        <button class="btn-buy modal-buy" type="button" style="font-size:.78rem;padding:8px 14px;">Buy</button>
      `;
      item.querySelector('.modal-cart')?.addEventListener('click', async () => { await addToCart(fav); toggleFavorite(fav, null); openFavoritesModal(); });
      item.querySelector('.modal-remove')?.addEventListener('click', () => { toggleFavorite(fav, null); openFavoritesModal(); });
      item.querySelector('.modal-buy')?.addEventListener('click', () => { $('#favsModal')?.classList.remove('open'); showPurchaseConfirmation({ ...fav, reason: fav.reason || 'Saved from your favorites.', link: fav.link || '#' }); });
      body.appendChild(item);
    });
  }
  $('#favsModal')?.classList.add('open');
};

/* ─── STATIC BUY BUTTONS ─────────────────── */
window.getGiftFromCard = function(card, btn) {
  const rawId = btn.dataset.giftId || card.dataset.id || null;
  const id = rawId ? (Number(rawId) || rawId) : Date.now();
  if (Number(rawId) && state.currentResults.length) {
    const existing = state.currentResults.find(g => Number(g.id) === Number(rawId));
    if (existing) return existing;
  }
  const name = card.querySelector('.gift-name')?.textContent?.trim() || 'Gift item';
  const priceLabel = card.querySelector('.gift-price')?.textContent?.trim() || 'Price unavailable';
  const price = Number(card.dataset.price) || parsePriceLabel(priceLabel) || null;
  const emoji = card.querySelector('.gift-img-wrap span')?.textContent?.trim() || '🎁';
  const reason = card.querySelector('.gift-ai-reason')?.textContent?.trim() || '';
  const link = btn.dataset.link || btn.href || '#';
  return { id, name, price, priceLabel, emoji, reason, link, quantity: 1 };
};

window.initBuyButtons = function() {
  document.addEventListener('click', (event) => {
    const btn = event.target.closest('.btn-buy');
    if (!btn) return;
    const card = btn.closest('.gift-card');
    if (!card) return;
    event.preventDefault();
    showPurchaseConfirmation(getGiftFromCard(card, btn));
  });
};

window.initStaticTrendingCards = function() {
  document.querySelectorAll('#trendingGrid .gift-card').forEach(card => {
    const buyBtn = card.querySelector('.btn-buy');
    const cartBtn = card.querySelector('.btn-cart');
    const favBtn = card.querySelector('.fav-btn');
    buyBtn?.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); showPurchaseConfirmation(getGiftFromCard(card, buyBtn)); });
    cartBtn?.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); addToCart(getGiftFromCard(card, cartBtn)); });
    favBtn?.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); toggleFavorite(getGiftFromCard(card, favBtn), favBtn); });
  });
};