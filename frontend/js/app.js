'use strict';

/* ─── APP BOOTSTRAP ──────────────────────── */
document.addEventListener('DOMContentLoaded', () => {
  // Seed state from storage now that storage helpers are ready
  state.favorites = readScopedArray('favorites');
  state.recentlyViewed = readScopedArray('recentlyViewed');
  state.cart = readScopedArray('cart');
  state.orders = readScopedArray('orders');
  state.isAuthenticated = window.IncantoAuth?.isAuthenticated() || false;
  state.user = window.IncantoAuth?.getUser() || null;

  initNavbar();
  initScrollReveal();
  initAuth();

  if (!IS_PAYMENT_PAGE) {
    initFinder();
    initBudgetSlider();
    initFilters();
    updateFavoritesUI();
    initBuyButtons();
    initStaticTrendingCards();
  }

  updateCartUI();
  renderOrdersPage();
  renderRecentlyViewed();

  // Purchase / payment event listeners
  $('#confirmPurchaseBtn')?.addEventListener('click', confirmPurchase);
  $('#continueToPaymentBtn')?.addEventListener('click', continueToPayment);
  $('#quickViewCartBtn')?.addEventListener('click', showCartPage);
  $('#quickCheckoutNowBtn')?.addEventListener('click', showCartPurchaseConfirmation);
  $('#aiAssistantBtn')?.addEventListener('click', rankResultsWithAI);
  $('#cancelPurchaseBtn')?.addEventListener('click', cancelPurchase);
  $('#purchaseCancelBtn')?.addEventListener('click', cancelPurchase);
  $('#finalPurchaseCancelBtn')?.addEventListener('click', cancelPurchase);
  $('#finalPurchaseBackBtn')?.addEventListener('click', backToPurchase);
  $('#backToPurchaseBtn')?.addEventListener('click', backToPurchase);
  $('#purchaseSuccessClose')?.addEventListener('click', closePurchaseSuccessPopup);
  $('#paymentSuccessContinueBtn')?.addEventListener('click', handlePaymentSuccessContinue);
  $('#successGoToPurchasesBtn')?.addEventListener('click', () => { window.location.href = 'finder.html#orders'; });
  $('#purchaseSuccessModal')?.addEventListener('click', (e) => { if (e.target === $('#purchaseSuccessModal')) closePurchaseSuccessPopup(); });
  $('#paymentForm')?.addEventListener('submit', handlePaymentSubmit);
  $('#checkoutCartBtn')?.addEventListener('click', showCartPurchaseConfirmation);

  // Payment controls
  $('#applyVoucherBtn')?.addEventListener('click', () => applyVoucher($('#voucherCode')?.value));
  $$('.payment-method input').forEach(input => input.addEventListener('change', () => setPaymentMethod(input.value)));
  setPaymentMethod('card');
  $$('input[name="walletProvider"]').forEach(input => input.addEventListener('change', () => setWalletProvider(input.value)));

  // Input formatting
  $('#personalPhone')?.addEventListener('input', (e) => {
    e.target.value = e.target.value.replace(/\D/g, '').substring(0, 12);
    if (e.target.value && !isValidPhone(e.target.value)) setInputError(e.target, 'Use 10 to 12 digits only.');
    else clearInputError(e.target);
  });
  $('#personalBirthday')?.addEventListener('input', (e) => {
    let value = e.target.value.replace(/\D/g, '').substring(0, 8);
    if (value.length > 4) value = `${value.substring(0, 2)}/${value.substring(2, 4)}/${value.substring(4)}`;
    else if (value.length > 2) value = `${value.substring(0, 2)}/${value.substring(2)}`;
    e.target.value = value;
    if (value.length === 10 && !isValidBirthdate(value)) setInputError(e.target, 'Use a real past date in DD/MM/YYYY format.');
    else clearInputError(e.target);
  });
  $('#cardNumber')?.addEventListener('input', (e) => {
    e.target.value = formatCardNumber(e.target.value);
    updateCardTypeLabel();
    rememberPaymentDraft();
    const digits = e.target.value.replace(/\D/g, '');
    if (digits.length >= 12 && !isValidLuhn(digits)) setInputError(e.target, 'Card number does not pass validation.');
    else clearInputError(e.target);
  });
  $('#cardExpiry')?.addEventListener('input', (e) => {
    let value = e.target.value.replace(/\D/g, '');
    if (value.length > 2) value = value.substring(0, 2) + '/' + value.substring(2, 4);
    e.target.value = value.substring(0, 5);
    rememberPaymentDraft();
  });
  $('#cardCvc')?.addEventListener('input', (e) => { e.target.value = e.target.value.replace(/\D/g, '').substring(0, 4); rememberPaymentDraft(); });
  $('#voucherCode')?.addEventListener('input', (e) => previewVoucher(e.target.value));
  ['#deliveryAddress', '#cardName'].forEach(s => $(s)?.addEventListener('input', rememberPaymentDraft));

  // Restore session
  const lastPage = localStorage.getItem('incanto_last_page');
  const lastHash = localStorage.getItem('incanto_last_hash');
  const currentPage = window.location.pathname.split('/').pop() || 'index.html';
  const currentHash = window.location.hash;
  if (lastPage && (currentPage === 'index.html' || currentPage === '')) {
    if (!currentHash || currentHash === '#home') {
      if (lastPage !== 'index.html' && lastPage !== '') {
        window.location.href = lastPage + (lastHash || '');
        return;
      } else if (lastHash && lastHash !== '#home') {
        window.location.hash = lastHash;
      }
    }
  }

  hydrateCheckoutPage();
  restorePaymentDraft();
  initGooglePlacesAutocomplete();
  initCurrentLocationButton();
  initFormValidationGuidance();
  handleRouting();
});

/* ─── AUTH INIT ──────────────────────────── */
window.initAuth = function() {
  $('#loginBtn')?.addEventListener('click', () => showAuthModal('login'));
  $('#mobileLoginBtn')?.addEventListener('click', () => showAuthModal('login'));
  $('#logoutBtn')?.addEventListener('click', () => {
    window.IncantoAuth.logout();
    updateAuthUI();
    showToast('Signed out.');
    if (window.location.hash === '#profile') window.location.hash = '#home';
  });
  $('#authModalClose')?.addEventListener('click', hideAuthModal);
  $('#authModal')?.addEventListener('click', (e) => { if (e.target === $('#authModal')) hideAuthModal(); });
  $('#authLoginTab')?.addEventListener('click', () => setAuthMode('login'));
  $('#authRegisterTab')?.addEventListener('click', () => setAuthMode('register'));
  $('#loginForm')?.addEventListener('submit', (e) => handleAuthSubmit('login', e));
  $('#registerForm')?.addEventListener('submit', (e) => handleAuthSubmit('register', e));
  $('#personalInfoForm')?.addEventListener('submit', savePersonalInfo);
  $('#googleSetupBtn')?.addEventListener('click', () => showToast('Paste your Google OAuth client ID in frontend/user.js first.'));
  window.addEventListener('incanto:auth-change', updateAuthUI);
  window.addEventListener('load', initGoogleSignIn);
  updateAuthUI();
};
