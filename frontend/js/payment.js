'use strict';

/* ─── VOUCHER CODES ──────────────────────── */
const DEMO_VOUCHERS = {
  INCANTO10: { discount: 0.10, label: '10% off' },
  GIFT50: { discount: 0.50, maxAmount: 2500, label: '50% off up to Rs. 2,500' },
};

window.getPendingTotal = function() {
  return state.pendingCheckoutItems.reduce((sum, item) => sum + ((Number(item.price) || 0) * (item.quantity || 1)), 0);
};

window.updatePaymentTotal = function() {
  const raw = getPendingTotal();
  const discount = state.voucher.amount || 0;
  const total = Math.max(0, raw - discount);
  const paymentTotal = $('#paymentTotal');
  const voucherMessage = $('#voucherMessage');
  if (paymentTotal) paymentTotal.textContent = `Rs. ${total.toLocaleString('en-IN')}`;
  if (voucherMessage) voucherMessage.textContent = state.voucher.message || 'Try INCANTO10 for 10% off.';
};

window.applyVoucher = function(code) {
  const normalized = String(code || '').trim().toUpperCase();
  const raw = getPendingTotal();
  if (!normalized) { state.voucher = { code: '', amount: 0, message: 'No voucher applied.' }; updatePaymentTotal(); showToast('No voucher applied.'); return state.voucher; }
  const promo = DEMO_VOUCHERS[normalized];
  if (!promo) {
    state.voucher = { code: normalized, amount: 0, message: 'Invalid voucher. Try INCANTO10 or GIFT50.' };
    showToast('That voucher was not accepted. Try INCANTO10 or GIFT50.');
  } else {
    const amount = promo.maxAmount ? Math.min(raw * promo.discount, promo.maxAmount) : raw * promo.discount;
    state.voucher = { code: normalized, amount: Math.round(amount), message: `Voucher applied: ${promo.label} (-Rs. ${Math.round(amount).toLocaleString('en-IN')})` };
    showToast(`Voucher ${normalized} applied. You saved Rs. ${Math.round(amount).toLocaleString('en-IN')}.`);
  }
  updatePaymentTotal();
  return state.voucher;
};

window.previewVoucher = function(code) {
  const normalized = String(code || '').trim().toUpperCase();
  const raw = getPendingTotal();
  if (!normalized) { state.voucher = { code: '', amount: 0, message: 'Try INCANTO10 for 10% off.' }; updatePaymentTotal(); return state.voucher; }
  const promo = DEMO_VOUCHERS[normalized];
  if (!promo) { state.voucher = { code: normalized, amount: 0, message: 'Invalid voucher. Try INCANTO10 or GIFT50.' }; }
  else {
    const amount = promo.maxAmount ? Math.min(raw * promo.discount, promo.maxAmount) : raw * promo.discount;
    state.voucher = { code: normalized, amount: Math.round(amount), message: `Voucher applied: ${promo.label} (-Rs. ${Math.round(amount).toLocaleString('en-IN')})` };
  }
  updatePaymentTotal();
  return state.voucher;
};

/* ─── PAYMENT METHOD ─────────────────────── */
window.getWalletProviderLabel = function(value = document.querySelector('input[name="walletProvider"]:checked')?.value) {
  return ({ paypal: 'PayPal', khalti: 'Khalti', esewa: 'eSewa', imepay: 'IME Pay' })[value] || 'Wallet';
};

window.getSelectedPaymentMethodLabel = function() {
  const method = document.querySelector('input[name="paymentMethod"]:checked')?.value || 'card';
  if (method === 'wallet') return getWalletProviderLabel();
  return method;
};

window.setWalletProvider = function(provider) {
  $$('.wallet-option').forEach(label => {
    const input = label.querySelector('input');
    const isActive = input?.value === provider;
    label.classList.toggle('active', isActive);
    if (input) input.checked = isActive;
  });
};

window.setPaymentMethod = function(method) {
  $$('.payment-method').forEach(label => {
    const input = label.querySelector('input');
    const isActive = input?.value === method;
    label.classList.toggle('active', isActive);
    if (input) input.checked = isActive;
  });
  const walletOptions = $('#walletOptions');
  if (walletOptions) { walletOptions.classList.toggle('active', method === 'wallet'); walletOptions.setAttribute('aria-hidden', method === 'wallet' ? 'false' : 'true'); }
  const cardFields = ['#cardName', '#cardNumber', '#cardExpiry', '#cardCvc'];
  cardFields.forEach(selector => {
    const field = $(selector);
    if (!field) return;
    const disabled = method !== 'card';
    field.disabled = disabled;
    field.required = !disabled;
    field.dataset.paymentDisabled = disabled ? 'true' : 'false';
    field.closest('.payment-group')?.classList.toggle('payment-card-disabled', disabled);
    if (disabled) clearInputError(field);
  });
};

window.updatePaymentProcess = function(message, isActive = false) {
  const status = $('#paymentProcessStatus');
  if (!status) return;
  status.classList.toggle('is-active', isActive);
  const text = status.querySelector('p');
  if (text) text.textContent = message;
};

window.setPaymentProcessing = function(isProcessing, label = 'Processing...') {
  state.isProcessingPayment = isProcessing;
  updatePaymentProcess(isProcessing ? label : 'Ready for secure demo payment.', isProcessing);
  const submitBtn = $('#paymentSubmitBtn') || $('#paymentForm button[type="submit"]');
  const labelEl = submitBtn?.querySelector('.payment-submit-label');
  if (submitBtn) { submitBtn.disabled = isProcessing; submitBtn.classList.toggle('is-processing', isProcessing); }
  if (labelEl) labelEl.textContent = isProcessing ? label : 'Confirm & Pay';
  else if (submitBtn) submitBtn.textContent = isProcessing ? label : 'Confirm & Pay';
  $$('#paymentForm input, #paymentForm button').forEach(control => {
    if (control === submitBtn) return;
    control.disabled = isProcessing || control.dataset.paymentDisabled === 'true';
  });
  if (!isProcessing) setPaymentMethod(document.querySelector('input[name="paymentMethod"]:checked')?.value || 'card');
};

/* ─── PURCHASE FLOW ──────────────────────── */
window.showPurchaseConfirmation = function(gift) {
  if (!requireLoginForAction('buy', gift)) return;
  state.pendingPurchaseGift = gift;
  state.pendingCheckoutItems = [normalizeGiftForStorage(gift)];
  // The confirmation UI only lives on finder.html. If Buy was clicked on
  // another page (trending, home, ...), persist the selection and continue
  // the transaction there so the popup is always shown.
  if (!document.getElementById('purchase')) {
    rememberPendingCheckout();
    window.location.href = 'finder.html#purchase';
    return;
  }
  if ($('#purchaseGiftEmoji')) $('#purchaseGiftEmoji').textContent = gift.emoji || '🎁';
  if ($('#purchaseGiftName')) $('#purchaseGiftName').textContent = gift.name;
  if ($('#purchaseGiftPrice')) $('#purchaseGiftPrice').textContent = gift.priceLabel || 'Price unavailable';
  if ($('#purchaseGiftReason')) $('#purchaseGiftReason').textContent = gift.reason || 'This gift matches the preferences you selected.';
  if ($('#purchaseGiftDetails')) $('#purchaseGiftDetails').textContent = `Confirm ${gift.name} and continue to the INCANTO payment page.`;
  window.location.hash = '#purchase';
  handleRouting();
};

window.showCartPurchaseConfirmation = function() {
  if (!requireLoginForAction('checkout')) return;
  if (state.cart.length === 0) { showToast('Your cart is empty.'); return; }
  const validItems = state.cart.map(normalizeGiftForStorage).filter(item => Number.isFinite(Number(item.price)));
  if (validItems.length === 0) { showToast('Your cart items are missing valid prices.'); return; }
  const total = getCartTotal();
  const gift = { id: `cart-${Date.now()}`, name: `${state.cart.length} cart item${state.cart.length === 1 ? '' : 's'}`, emoji: '🛒', priceLabel: total ? `Rs. ${total.toLocaleString('en-IN')}` : 'Cart total', reason: 'Checkout all selected cart items together.', link: '#' };
  state.pendingPurchaseGift = gift;
  state.pendingCheckoutItems = validItems;
  if ($('#purchaseGiftEmoji')) $('#purchaseGiftEmoji').textContent = gift.emoji;
  if ($('#purchaseGiftName')) $('#purchaseGiftName').textContent = gift.name;
  if ($('#purchaseGiftPrice')) $('#purchaseGiftPrice').textContent = gift.priceLabel;
  if ($('#purchaseGiftReason')) $('#purchaseGiftReason').textContent = gift.reason;
  if ($('#purchaseGiftDetails')) $('#purchaseGiftDetails').textContent = 'Confirm your cart and continue to the INCANTO payment page.';
  window.location.hash = '#purchase';
  handleRouting();
};

window.showSingleCartItemPurchase = function(item) {
  const gift = normalizeGiftForStorage(item);
  if (!Number.isFinite(Number(gift.price))) { showToast('This cart item is missing a valid price.'); return; }
  state.pendingPurchaseGift = gift;
  state.pendingCheckoutItems = [gift];
  showPurchaseConfirmation(gift);
};

window.confirmPurchase = function() {
  if (!requireLoginForAction('buy')) return;
  const gift = state.pendingPurchaseGift;
  if (!gift) { showToast('Choose an item from your cart before checkout.'); window.location.hash = '#cart'; return; }
  showFinalPurchasePage(gift);
};

window.showFinalPurchasePage = function(gift) {
  if (!requireLoginForAction('buy')) return;
  state.pendingPurchaseGift = gift;
  const isCartCheckout = String(gift.id).startsWith('cart-');
  if (!isCartCheckout) state.pendingCheckoutItems = [normalizeGiftForStorage(gift)];
  if (isCartCheckout && state.pendingCheckoutItems.length === 0) state.pendingCheckoutItems = state.cart.map(normalizeGiftForStorage);
  const total = getPendingTotal();
  if ($('#finalPurchaseGiftEmoji')) $('#finalPurchaseGiftEmoji').textContent = gift.emoji || '🎁';
  if ($('#finalPurchaseGiftName')) $('#finalPurchaseGiftName').textContent = gift.name || 'Gift item';
  if ($('#finalPurchaseGiftReason')) $('#finalPurchaseGiftReason').textContent = gift.reason || 'Ready for checkout.';
  if ($('#finalPurchaseGiftPrice')) $('#finalPurchaseGiftPrice').textContent = total ? `Rs. ${total.toLocaleString('en-IN')}` : (gift.priceLabel || 'Price unavailable');
  if ($('#finalPurchaseGiftDetails')) $('#finalPurchaseGiftDetails').textContent = isCartCheckout ? `You are confirming ${state.pendingCheckoutItems.length} cart item${state.pendingCheckoutItems.length === 1 ? '' : 's'} before payment.` : `You are confirming "${gift.name}" before payment.`;
  window.location.hash = '#purchase-final';
  handleRouting();
};

window.continueToPayment = function() {
  if (!requireLoginForAction('buy')) return;
  const gift = state.pendingPurchaseGift;
  if (!gift) { showToast('Choose a gift before payment.'); window.location.hash = '#home'; return; }
  rememberPendingCheckout();
  showToast('Opening your secure demo payment page.');
  showPaymentPage(gift);
};

window.showPaymentPage = function(gift) {
  if (!requireLoginForAction('buy')) return;
  state.pendingPurchaseGift = gift;
  const isCartCheckout = String(gift.id).startsWith('cart-');
  if (!isCartCheckout) state.pendingCheckoutItems = [normalizeGiftForStorage(gift)];
  if (isCartCheckout && state.pendingCheckoutItems.length === 0) state.pendingCheckoutItems = state.cart.map(normalizeGiftForStorage);
  if (!state.voucher?.code && !state.voucher?.amount) state.voucher = { code: '', amount: 0, message: 'Try INCANTO10 for 10% off.' };
  rememberPendingCheckout();
  if (!IS_PAYMENT_PAGE) { window.location.href = 'payment.html'; return; }
  showToast('Payment form ready. Your checkout is private to this account.');
  updatePaymentProcess('Ready for secure demo payment.', false);
  if ($('#voucherCode')) $('#voucherCode').value = state.voucher?.code || '';
  if ($('#paymentGiftEmoji')) $('#paymentGiftEmoji').textContent = gift.emoji || '🎁';
  if ($('#paymentGiftName')) $('#paymentGiftName').textContent = gift.name || 'Gift item';
  if ($('#paymentGiftReason')) $('#paymentGiftReason').textContent = gift.reason || 'Ready for checkout.';
  if ($('#paymentGiftPrice')) $('#paymentGiftPrice').textContent = gift.priceLabel || 'Price unavailable';
  updatePaymentTotal();
};

window.cancelPurchase = function() {
  state.pendingPurchaseGift = null;
  state.pendingCheckoutItems = [];
  state.currentOrderRequestId = null;
  clearPendingCheckout();
  $('#paymentForm')?.reset();
  setPaymentMethod('card');
  window.location.href = IS_PAYMENT_PAGE ? 'index.html#home' : '#home';
};

window.backToPurchase = function() {
  if (state.pendingPurchaseGift) {
    rememberPendingCheckout();
    if (IS_PAYMENT_PAGE) { window.location.href = 'index.html#purchase-final'; return; }
    showPurchaseConfirmation(state.pendingPurchaseGift);
  } else {
    window.location.href = IS_PAYMENT_PAGE ? 'index.html#home' : '#home';
  }
};

window.hydrateCheckoutPage = function() {
  if (IS_PAYMENT_PAGE && !state.isAuthenticated) { showToast('Please log in before payment.'); window.location.href = 'index.html#home'; return; }
  if (!restorePendingCheckout()) { if (IS_PAYMENT_PAGE) { showToast('Choose a gift before payment.'); window.location.href = 'finder.html#finder'; } return; }
  if (IS_PAYMENT_PAGE && state.pendingPurchaseGift) { showPaymentPage(state.pendingPurchaseGift); return; }
  if (window.location.hash === '#purchase' && state.pendingPurchaseGift) { showPurchaseConfirmation(state.pendingPurchaseGift); return; }
  if (window.location.hash === '#purchase-final' && state.pendingPurchaseGift) showFinalPurchasePage(state.pendingPurchaseGift);
};

/* ─── ORDER SAVING ───────────────────────── */
window.saveOrder = async function(gift) {
  const items = state.pendingCheckoutItems.length ? state.pendingCheckoutItems : [normalizeGiftForStorage(gift)];
  const subTotal = items.reduce((sum, item) => sum + ((Number(item.price) || 0) * (item.quantity || 1)), 0);
  const discount = state.voucher?.amount || 0;
  const total = Math.max(0, subTotal - discount);
  state.currentOrderRequestId = state.currentOrderRequestId || `INC-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  const transactionId = `TXN-${Date.now()}-${Math.random().toString(16).slice(2, 8).toUpperCase()}`;
  const order = {
    id: state.currentOrderRequestId, clientRequestId: state.currentOrderRequestId, transactionId,
    placedAt: new Date().toISOString(), status: 'Confirmed', paymentMethod: getSelectedPaymentMethodLabel(),
    voucher: state.voucher?.code || null, discount, items, total,
    shippingAddress: $('#deliveryAddress')?.value.trim() || '',
  };
  if (state.isAuthenticated) {
    const { ok, data } = await apiFetch('/users/orders', { method: 'POST', body: JSON.stringify({ order }) });
    if (!ok || !data?.data?.order) throw new Error(data?.message || 'Could not confirm payment. Please try again.');
    const savedIndex = state.orders.findIndex(s => s.clientRequestId === data.data.order.clientRequestId || s.id === data.data.order.id);
    if (savedIndex > -1) state.orders[savedIndex] = data.data.order;
    else state.orders.unshift(data.data.order);
    writeScopedArray('orders', state.orders);
    updateStoredUser(data.data.user);
    state.cart = Array.isArray(state.user?.cart) ? state.user.cart : state.cart;
  } else {
    throw new Error('Please log in before confirming payment.');
  }
  const orderedIds = new Set(items.map(item => String(item.id)));
  state.cart = state.cart.filter(item => !orderedIds.has(String(item.id)));
  writeScopedArray('cart', state.cart);
  updateCartUI();
  renderOrdersPage();
  return state.orders.find(s => s.clientRequestId === order.clientRequestId || s.id === order.id) || order;
};

/* ─── SUCCESS MODALS ─────────────────────── */
window.updateTransactionSummary = function(order) {
  const transactionId = order?.transactionId || `TXN-${String(order?.id || Date.now()).replace(/^INC-/, '')}`;
  const method = String(order?.paymentMethod || 'card').replace(/^\w/, l => l.toUpperCase());
  const status = order?.status === 'Confirmed' ? 'Paid' : (order?.status || 'Paid');
  if ($('#transactionId')) $('#transactionId').textContent = transactionId;
  if ($('#transactionMethod')) $('#transactionMethod').textContent = method;
  if ($('#transactionStatus')) $('#transactionStatus').textContent = status;
  if ($('#overlayTransactionId')) $('#overlayTransactionId').textContent = transactionId;
  if ($('#overlayTransactionMethod')) $('#overlayTransactionMethod').textContent = method;
  if ($('#overlayTransactionStatus')) $('#overlayTransactionStatus').textContent = status;
};

window.closePurchaseSuccessPopup = function() {
  const modal = $('#purchaseSuccessModal');
  modal?.classList.remove('open');
  modal?.setAttribute('aria-hidden', 'true');
  window.location.href = IS_PAYMENT_PAGE ? 'finder.html#orders' : '#orders';
};

window.handlePaymentSuccessContinue = function() {
  const overlay = $('#paymentSuccessOverlay');
  if (overlay && overlay.dataset.order) {
    const order = JSON.parse(overlay.dataset.order);
    const itemCount = parseInt(overlay.dataset.itemCount) || 1;
    overlay.classList.remove('active');
    overlay.setAttribute('aria-hidden', 'true');
    if (IS_PAYMENT_PAGE) {
      if ($('#successOrderId')) $('#successOrderId').textContent = order.id || 'INC-0000000';
      if ($('#successItemCount')) $('#successItemCount').textContent = `${itemCount} item${itemCount === 1 ? '' : 's'}`;
      if ($('#successTotalAmount')) $('#successTotalAmount').textContent = `Rs. ${(order.total || 0).toLocaleString('en-IN')}`;
      const paymentSection = $('#payment');
      const successSection = $('#payment-success');
      if (paymentSection) paymentSection.style.display = 'none';
      if (successSection) { successSection.style.display = 'block'; successSection.classList.add('active'); }
      window.scrollTo(0, 0);
    } else {
      showPurchaseSuccessModal(order, itemCount);
    }
  } else {
    closePurchaseSuccessPopup();
  }
};

window.showPurchaseSuccessModal = function(order, itemCount) {
  updatePaymentProcess('Order confirmed and saved to your account.', false);
  const overlay = $('#paymentSuccessOverlay');
  if (overlay) { overlay.classList.remove('active'); overlay.setAttribute('aria-hidden', 'true'); }
  let modal = $('#purchaseSuccessModal');
  if (!modal) {
    modal = document.createElement('div');
    modal.className = 'purchase-success-modal';
    modal.id = 'purchaseSuccessModal';
    modal.setAttribute('aria-hidden', 'true');
    modal.innerHTML = `<div class="purchase-success-card" role="dialog" aria-modal="true" aria-labelledby="purchaseSuccessTitle"><div class="purchase-success-icon">✓</div><p class="purchase-success-kicker">Payment Confirmed</p><h2 id="purchaseSuccessTitle">Your order is confirmed</h2><p id="purchaseSuccessMessage">We saved this purchase to your account.</p><div class="purchase-success-meta"><span id="purchaseSuccessOrderId">Order INC-</span><strong id="purchaseSuccessTotal">Rs. 0</strong></div><div class="transaction-summary" id="transactionSummary" aria-live="polite"><div><span>Transaction ID</span><strong id="transactionId">TXN-</strong></div><div><span>Payment Method</span><strong id="transactionMethod">Card</strong></div><div><span>Status</span><strong id="transactionStatus">Paid</strong></div></div><button class="btn-primary" id="purchaseSuccessClose" type="button">View My Purchases</button></div>`;
    document.body.appendChild(modal);
    modal.addEventListener('click', (e) => { if (e.target === modal) closePurchaseSuccessPopup(); });
    $('#purchaseSuccessClose')?.addEventListener('click', closePurchaseSuccessPopup);
  }
  const total = Number.isFinite(Number(order?.total)) ? Number(order.total) : getPendingTotal();
  const itemLabel = `${itemCount} item${itemCount === 1 ? '' : 's'}`;
  if ($('#purchaseSuccessTitle')) $('#purchaseSuccessTitle').textContent = 'Your order is confirmed';
  if ($('#purchaseSuccessMessage')) $('#purchaseSuccessMessage').textContent = `${itemLabel} saved to My Purchases.`;
  if ($('#purchaseSuccessOrderId')) $('#purchaseSuccessOrderId').textContent = `Order ${order?.id || 'INC-'}`;
  if ($('#purchaseSuccessTotal')) $('#purchaseSuccessTotal').textContent = `Rs. ${total.toLocaleString('en-IN')}`;
  updateTransactionSummary(order);
  // Wire close handlers every time (idempotent via onclick) so the reused
  // static modal can also be dismissed, not just a freshly-created one.
  modal.onclick = (e) => { if (e.target === modal) closePurchaseSuccessPopup(); };
  const closeBtn = $('#purchaseSuccessClose');
  if (closeBtn) closeBtn.onclick = closePurchaseSuccessPopup;
  modal.classList.add('open');
  modal.setAttribute('aria-hidden', 'false');
  modal.style.cssText = 'display:flex;visibility:visible;opacity:1;z-index:100002;';
  $('#purchaseSuccessClose')?.focus();
};

window.showPaymentSuccessPage = function(order, itemCount) {
  updateTransactionSummary(order);
  const overlay = $('#paymentSuccessOverlay');
  if (!overlay) { showToast('Payment successful!'); return; }
  let btn = $('#paymentSuccessContinueBtn');
  if (!btn) {
    btn = document.createElement('button');
    btn.className = 'btn-primary';
    btn.id = 'paymentSuccessContinueBtn';
    btn.type = 'button';
    btn.textContent = 'Continue';
    overlay.querySelector('.payment-success-content')?.appendChild(btn);
  }
  btn.removeEventListener('click', handlePaymentSuccessContinue);
  btn.addEventListener('click', handlePaymentSuccessContinue);
  overlay.classList.remove('active');
  void overlay.offsetHeight;
  overlay.classList.add('active');
  overlay.setAttribute('aria-hidden', 'false');
  overlay.dataset.order = JSON.stringify(order);
  overlay.dataset.itemCount = itemCount;
  btn?.focus();
  showToast(`Purchase complete. ${itemCount} item${itemCount === 1 ? '' : 's'} saved to My Purchases.`);
};

/* ─── PAYMENT SUBMIT ─────────────────────── */
window.handlePaymentSubmit = async function(event) {
  event.preventDefault();
  event.stopPropagation();
  if (!requireLoginForAction('buy')) return;
  if (state.isProcessingPayment) return;
  const gift = state.pendingPurchaseGift;
  if (!gift) { showToast('Choose a gift before payment.'); window.location.hash = '#home'; return; }
  const method = document.querySelector('input[name="paymentMethod"]:checked')?.value || 'card';
  const addressEl = $('#deliveryAddress');
  const address = addressEl?.value.trim();
  const voucherCode = $('#voucherCode')?.value.trim();
  ['#cardName', '#cardNumber', '#cardExpiry', '#cardCvc', '#deliveryAddress'].forEach(s => clearInputError($(s)));
  if (voucherCode) applyVoucher(voucherCode);
  if (method === 'card') {
    const cardName = $('#cardName')?.value.trim();
    const cardNumber = $('#cardNumber')?.value.replace(/\s+/g, '');
    const cardExpiry = $('#cardExpiry')?.value.trim();
    const cardCvc = $('#cardCvc')?.value.trim();
    const cardType = getCardType(cardNumber);
    if (!cardName) { setInputError($('#cardName'), 'Enter the name shown on the card.'); showToast('Please enter the cardholder name.'); return; }
    if (!/^\d{12,19}$/.test(cardNumber) || !isValidLuhn(cardNumber)) { setInputError($('#cardNumber'), 'Enter a valid card number.'); showToast('Please enter a valid credit card number.'); return; }
    const match = cardExpiry.match(/^(0[1-9]|1[0-2])\/?([0-9]{2})$/);
    if (!match) { setInputError($('#cardExpiry'), 'Use MM/YY format, for example 09/28.'); showToast('Please enter card expiry in MM/YY format.'); return; }
    const expMonth = parseInt(match[1], 10);
    const expYear = parseInt(match[2], 10) + 2000;
    const now = new Date();
    if (expYear < now.getFullYear() || (expYear === now.getFullYear() && expMonth < now.getMonth() + 1)) { setInputError($('#cardExpiry'), 'Expiry date cannot be in the past.'); showToast('Credit card expiry cannot be in the past.'); return; }
    if (!isValidCvc(cardCvc, cardType)) { const msg = cardType === 'amex' ? 'American Express CVC must be 4 digits.' : 'CVC must be exactly 3 digits.'; setInputError($('#cardCvc'), msg); showToast(msg); return; }
  }
  if (!address || address.length < 8) { setInputError(addressEl, 'Enter a complete delivery address.'); showToast('Please enter a complete delivery address.'); return; }
  setPaymentProcessing(true, 'Verifying details...');
  try {
    rememberPendingCheckout();
    showToast('Processing your purchase...');
    await wait(450);
    setPaymentProcessing(true, 'Saving order...');
    addToRecentlyViewed(gift, { sync: false });
    const savedOrder = await saveOrder(gift);
    await wait(350);
    const purchasedCount = state.pendingCheckoutItems.length || 1;
    setPaymentProcessing(false);
    if (IS_PAYMENT_PAGE) {
      showPaymentSuccessPage(savedOrder, purchasedCount);
    } else {
      showPurchaseSuccessModal(savedOrder, purchasedCount);
    }
    state.pendingPurchaseGift = null;
    state.pendingCheckoutItems = [];
    state.currentOrderRequestId = null;
    clearPendingCheckout();
    $('#paymentForm')?.reset();
    setPaymentMethod('card');
  } catch (error) {
    showToast(error.message || 'Payment could not be confirmed. Please try again.');
    setPaymentProcessing(false);
  }
};

window.IncantoSubmitPayment = (event) => { handlePaymentSubmit(event); return false; };
document.addEventListener('submit', (event) => {
  if (event.target?.id !== 'paymentForm') return;
  event.preventDefault();
  event.stopPropagation();
  window.IncantoSubmitPayment(event);
}, true);