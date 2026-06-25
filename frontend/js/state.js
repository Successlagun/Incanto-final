'use strict';

/* ─── STORAGE KEYS & CONSTANTS ───────────── */
window.USER_SCOPED_KEYS = {
  favorites: 'incanto_favorites',
  recentlyViewed: 'incanto_recent',
  cart: 'incanto_cart',
  orders: 'incanto_orders',
};
window.GUEST_SESSION_KEY = 'incanto_guest_session_id';
window.legacyStorageKeys = Object.values(window.USER_SCOPED_KEYS);

/* ─── STATE INITIALIZATION ───────────────── */
window.state = {
  currentStep: 1,
  totalSteps: 5,
  inputs: {
    occasion: null,
    recipient: null,
    minBudget: 500,
    budget: 2500,
    interests: [],
    personality: null
  },
  favorites: [],
  recentlyViewed: [],
  cart: [],
  orders: [],
  currentResults: [],
  aiConversationHistory: [],
  isAskingAi: false,
  isFindingGifts: false,
  aiRanked: false,
  aiUsed: false,
  isProcessingPayment: false,
  pendingPurchaseGift: null,
  pendingCheckoutItems: [],
  voucher: { code: '', amount: 0, message: 'Try INCANTO10 for 10% off.' },
  isAuthenticated: false,
  user: null,
  preLoginAction: null
};

/* ─── SCOPED STORAGE HELPERS ─────────────── */
window.getActiveUserId = function() {
  return window.IncantoAuth?.getUser()?.id || null;
};

window.getGuestSessionId = function() {
  let id = localStorage.getItem(GUEST_SESSION_KEY);
  if (!id) {
    id = (window.crypto?.randomUUID?.() || `guest-${Date.now()}-${Math.random().toString(16).slice(2)}`);
    localStorage.setItem(GUEST_SESSION_KEY, id);
  }
  return id;
};

window.getSessionOwnerId = function() {
  return getActiveUserId() || getGuestSessionId();
};

window.getScopedStorageKey = function(key) {
  const ownerId = getSessionOwnerId();
  return ownerId ? `${USER_SCOPED_KEYS[key]}_${ownerId}` : null;
};

window.getGuestScopedStorageKey = function(key) {
  const guestId = localStorage.getItem(GUEST_SESSION_KEY);
  return guestId ? `${USER_SCOPED_KEYS[key]}_${guestId}` : null;
};

window.getScopedPendingCheckoutKey = function() {
  const ownerId = getSessionOwnerId();
  return ownerId ? `${PENDING_CHECKOUT_KEY_PREFIX}_${ownerId}` : null;
};

window.getScopedPaymentDraftKey = function() {
  const ownerId = getSessionOwnerId();
  return ownerId ? `${PAYMENT_DRAFT_KEY_PREFIX}_${ownerId}` : null;
};

window.getGuestPendingCheckoutKey = function() {
  const guestId = localStorage.getItem(GUEST_SESSION_KEY);
  return guestId ? `${PENDING_CHECKOUT_KEY_PREFIX}_${guestId}` : null;
};

window.readScopedArray = function(key) {
  const storageKey = getScopedStorageKey(key);
  if (!storageKey) return [];
  try {
    return JSON.parse(localStorage.getItem(storageKey) || '[]');
  } catch (_err) {
    return [];
  }
};

window.writeScopedArray = function(key, value) {
  const storageKey = getScopedStorageKey(key);
  if (!storageKey) return;
  localStorage.setItem(storageKey, JSON.stringify(Array.isArray(value) ? value : []));
};

window.readGuestArray = function(key) {
  const storageKey = getGuestScopedStorageKey(key);
  if (!storageKey) return [];
  try {
    return JSON.parse(localStorage.getItem(storageKey) || '[]');
  } catch (_err) {
    return [];
  }
};

window.updateStoredUser = function(user) {
  state.user = user;
  localStorage.setItem('incanto_user', JSON.stringify(user));
};

window.clearLegacySharedStorage = function() {
  legacyStorageKeys.forEach((key) => localStorage.removeItem(key));
  sessionStorage.removeItem(PENDING_CHECKOUT_KEY_PREFIX);
  localStorage.removeItem(PENDING_CHECKOUT_KEY_PREFIX);
};

window.clearGuestSessionState = function() {
  Object.keys(USER_SCOPED_KEYS).forEach((key) => {
    const storageKey = getGuestScopedStorageKey(key);
    if (storageKey) localStorage.removeItem(storageKey);
  });
  const pendingKey = getGuestPendingCheckoutKey();
  if (pendingKey) sessionStorage.removeItem(pendingKey);
  if (pendingKey) localStorage.removeItem(pendingKey);
  localStorage.removeItem(GUEST_SESSION_KEY);
};

/* ─── PAYMENT DRAFT & CHECKOUT PERSISTENCE ── */
window.rememberPendingCheckout = function() {
  const storageKey = getScopedPendingCheckoutKey();
  if (!storageKey) return;
  const payload = {
    gift: state.pendingPurchaseGift,
    items: state.pendingCheckoutItems,
    voucher: state.voucher,
    orderRequestId: state.currentOrderRequestId,
  };
  localStorage.setItem(storageKey, JSON.stringify(payload));
};

window.restorePendingCheckout = function() {
  const storageKey = getScopedPendingCheckoutKey();
  if (!storageKey) return false;
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return false;
    const payload = JSON.parse(raw);
    if (!payload?.gift) return false;
    state.pendingPurchaseGift = payload.gift;
    state.pendingCheckoutItems = payload.items || [];
    state.voucher = payload.voucher || state.voucher;
    state.currentOrderRequestId = payload.orderRequestId || null;
    return true;
  } catch (_err) {
    return false;
  }
};

window.clearPendingCheckout = function() {
  const storageKey = getScopedPendingCheckoutKey();
  if (storageKey) localStorage.removeItem(storageKey);
  const draftKey = getScopedPaymentDraftKey();
  if (draftKey) localStorage.removeItem(draftKey);
};

window.rememberPaymentDraft = function() {
  const storageKey = getScopedPaymentDraftKey();
  if (!storageKey) return;
  const draft = {
    address: $('#deliveryAddress')?.value || '',
    paymentMethod: document.querySelector('input[name="paymentMethod"]:checked')?.value || 'card',
    walletProvider: document.querySelector('input[name="walletProvider"]:checked')?.value || 'paypal',
    cardName: $('#cardName')?.value || '',
    cardNumber: $('#cardNumber')?.value || '',
    cardExpiry: $('#cardExpiry')?.value || '',
    cardCvc: $('#cardCvc')?.value || '',
    voucherCode: $('#voucherCode')?.value || '',
    voucher: state.voucher,
  };
  localStorage.setItem(storageKey, JSON.stringify(draft));
};

window.restorePaymentDraft = function() {
  const storageKey = getScopedPaymentDraftKey();
  if (!storageKey) return false;
  try {
    const raw = localStorage.getItem(storageKey);
    if (!raw) return false;
    const draft = JSON.parse(raw);
    if (!draft) return false;

    if ($('#deliveryAddress')) $('#deliveryAddress').value = draft.address || '';
    if (draft.paymentMethod) {
      const radio = document.querySelector(`input[name="paymentMethod"][value="${draft.paymentMethod}"]`);
      if (radio) {
        radio.checked = true;
        setPaymentMethod(draft.paymentMethod);
      }
    }
    if (draft.walletProvider) {
      const radio = document.querySelector(`input[name="walletProvider"][value="${draft.walletProvider}"]`);
      if (radio) radio.checked = true;
    }
    if ($('#cardName')) $('#cardName').value = draft.cardName || '';
    if ($('#cardNumber')) $('#cardNumber').value = formatCardNumber(draft.cardNumber || '');
    if ($('#cardExpiry')) $('#cardExpiry').value = draft.cardExpiry || '';
    if ($('#cardCvc')) $('#cardCvc').value = draft.cardCvc || '';
    if ($('#voucherCode')) $('#voucherCode').value = draft.voucherCode || '';
    
    if (draft.voucher) {
      state.voucher = draft.voucher;
    }
    previewVoucher(draft.voucherCode || '');
    updateCardTypeLabel();
    return true;
  } catch (_err) {
    localStorage.removeItem(storageKey);
    return false;
  }
};

/* ─── SESSION MERGING ─────────────────────── */
window.mergeUniqueById = function(existing, incoming, quantityMode = 'replace') {
  const merged = Array.isArray(existing) ? [...existing] : [];
  (Array.isArray(incoming) ? incoming : []).forEach((item) => {
    if (!item?.id) return;
    const found = merged.find((current) => String(current.id) === String(item.id));
    if (found) {
      if (quantityMode === 'sum') {
        found.quantity = (Number(found.quantity) || 1) + (Number(item.quantity) || 1);
      }
    } else {
      merged.unshift(item);
    }
  });
  return merged;
};

window.mergeGuestSessionAfterAuth = async function() {
  if (!state.isAuthenticated && !window.IncantoAuth?.isAuthenticated()) return;
  const guestCart = readGuestArray('cart');
  const guestFavorites = readGuestArray('favorites');
  const guestRecent = readGuestArray('recentlyViewed');
  const guestPendingKey = getGuestPendingCheckoutKey();
  let guestPending = null;
  try {
    guestPending = guestPendingKey ? JSON.parse(localStorage.getItem(guestPendingKey) || sessionStorage.getItem(guestPendingKey) || 'null') : null;
  } catch (_err) {
    guestPending = null;
  }

  if (!guestCart.length && !guestFavorites.length && !guestRecent.length && !guestPending?.gift) return;

  try {
    const { ok, data } = await apiFetch('/users/session/merge', {
      method: 'POST',
      body: JSON.stringify({
        cart: guestCart,
        favorites: guestFavorites,
        recentlyViewed: guestRecent,
      }),
    });
    if (ok && data?.data?.user) {
      updateStoredUser(data.data.user);
    } else {
      state.cart = mergeUniqueById(state.user?.cart || state.cart, guestCart, 'sum');
      state.favorites = mergeUniqueById(state.user?.favorites || state.favorites, guestFavorites);
      state.recentlyViewed = mergeUniqueById(state.user?.recentlyViewed || state.recentlyViewed, guestRecent).slice(0, 6);
    }
  } catch (_err) {
    state.cart = mergeUniqueById(state.user?.cart || state.cart, guestCart, 'sum');
    state.favorites = mergeUniqueById(state.user?.favorites || state.favorites, guestFavorites);
    state.recentlyViewed = mergeUniqueById(state.user?.recentlyViewed || state.recentlyViewed, guestRecent).slice(0, 6);
  }

  if (guestPending?.gift) {
    state.pendingPurchaseGift = guestPending.gift;
    state.pendingCheckoutItems = Array.isArray(guestPending.items) ? guestPending.items : [normalizeGiftForStorage(guestPending.gift)];
    state.voucher = guestPending.voucher || state.voucher;
    rememberPendingCheckout();
  }
};