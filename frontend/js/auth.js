'use strict';

/* ─── AUTHENTICATION FLOWS ───────────────── */
window.requireLoginForAction = function(action = 'continue', context = null) {
  if (state.isAuthenticated) return true;
  state.preLoginAction = { action, context };
  const messages = {
    cart: 'Log in to save this gift to your cart.',
    buy: 'Log in to complete a purchase.',
    checkout: 'Log in to checkout.',
    saved: 'Log in to view saved items.',
  };
  showAuthModal('login', messages[action] || 'Please log in to continue.');
  return false;
};

window.showAuthModal = function(mode = 'login', message = '') {
  setAuthMode(mode);
  const messageEl = $('#authModalMessage');
  if (messageEl) {
    messageEl.textContent = message;
    messageEl.classList.toggle('show', Boolean(message));
  }
  $('#authModal')?.classList.add('open');
};

window.hideAuthModal = function() {
  $('#authModal')?.classList.remove('open');
  const messageEl = $('#authModalMessage');
  if (messageEl) {
    messageEl.textContent = '';
    messageEl.classList.remove('show');
  }
};

window.setAuthMode = function(mode) {
  const isRegister = mode === 'register';
  if ($('#authModalTitle')) $('#authModalTitle').textContent = isRegister ? 'Create account' : 'Log in';
  $('#authLoginTab')?.classList.toggle('active', !isRegister);
  $('#authRegisterTab')?.classList.toggle('active', isRegister);
  $('#loginForm')?.classList.toggle('active', !isRegister);
  $('#registerForm')?.classList.toggle('active', isRegister);
};

window.updateProfileUI = function(user = state.user) {
  if (!$('#profileUsername')) return;
  $('#profileUsername').textContent = user?.username || '';
  $('#profileEmail').textContent = user?.email || '';
  $('#profileVerified').textContent = user?.verified ? 'Yes' : 'No';

  const info = user?.personalInfo || {};
  $('#personalFullName').value = info.fullName || user?.username || '';
  $('#personalPhone').value = info.phone || '';
  $('#personalBirthday').value = info.birthday || '';
  $('#personalLocation').value = info.location || '';

  const prefs = user?.preferences || {};
  if ($('#prefRecipient')) $('#prefRecipient').value = prefs.recipient || '';
  if ($('#prefBudget')) $('#prefBudget').value = prefs.budget || '';
  if ($('#prefInterests')) $('#prefInterests').value = Array.isArray(prefs.interests) ? prefs.interests.join(', ') : '';
  if ($('#prefPersonality')) $('#prefPersonality').value = prefs.personality || '';
};

window.updateAuthUI = function() {
  clearLegacySharedStorage();
  state.isAuthenticated = window.IncantoAuth?.isAuthenticated() || false;
  state.user = window.IncantoAuth?.getUser() || null;

  if (state.isAuthenticated) {
    state.favorites = Array.isArray(state.user?.favorites) ? state.user.favorites : readScopedArray('favorites');
    state.cart = Array.isArray(state.user?.cart) ? state.user.cart : [];
    state.recentlyViewed = Array.isArray(state.user?.recentlyViewed) ? state.user.recentlyViewed : [];
    state.orders = Array.isArray(state.user?.orders) ? state.user.orders : [];
    writeScopedArray('favorites', state.favorites);
    writeScopedArray('cart', state.cart);
    writeScopedArray('recentlyViewed', state.recentlyViewed);
    writeScopedArray('orders', state.orders);

    // Greet user on first load of the session
    if (state.user?.username && !sessionStorage.getItem('incanto_greeted')) {
      showGreetingPopup(state.user.username);
      sessionStorage.setItem('incanto_greeted', 'true');
    }
  } else {
    state.favorites = [];
    state.cart = [];
    state.recentlyViewed = [];
    state.orders = [];
    sessionStorage.removeItem('incanto_greeted'); // Reset greeting status on logout
  }

  if ($('#loginBtn')) $('#loginBtn').style.display = state.isAuthenticated ? 'none' : 'inline-flex';
  if ($('#mobileLoginBtn')) $('#mobileLoginBtn').style.display = state.isAuthenticated ? 'none' : 'block';
  if ($('#profileBtn')) {
    $('#profileBtn').style.display = state.isAuthenticated ? 'inline-flex' : 'none';
    $('#profileBtn').textContent = state.user?.username ? `Hi, ${state.user.username}` : 'Profile';
  }
  if ($('#mobileProfileBtn')) {
    $('#mobileProfileBtn').style.display = state.isAuthenticated ? 'block' : 'none';
    $('#mobileProfileBtn').textContent = state.user?.username ? `Hi, ${state.user.username}` : 'Profile';
  }
  if ($('#logoutBtn')) $('#logoutBtn').style.display = state.isAuthenticated ? 'inline-flex' : 'none';
  updateProfileUI();
  updateFavoritesUI();
  updateCartUI();
  renderRecentlyViewed();
  renderOrdersPage();
  renderSavedItemsPage();
};

window.handleAuthSubmit = async function(formType, event) {
  event.preventDefault();
  const submit = event.target.querySelector('button[type="submit"]');
  const originalText = submit.textContent;
  submit.disabled = true;
  submit.textContent = formType === 'register' ? 'Creating...' : 'Logging in...';

  try {
    if (formType === 'register') {
      await window.IncantoAuth.register({
        username: $('#registerUsername').value.trim(),
        email: $('#registerEmail').value.trim(),
        password: $('#registerPassword').value,
      });
      showToast('Account created. You are signed in.');
    } else {
      await window.IncantoAuth.login({
        email: $('#loginEmail').value.trim(),
        password: $('#loginPassword').value,
      });
      showToast('Welcome back.');
    }
    hideAuthModal();
    updateAuthUI();
    await mergeGuestSessionAfterAuth();

    // Trigger greeting popup immediately after successful login
    if (state.user?.username) {
      showGreetingPopup(state.user.username);
      sessionStorage.setItem('incanto_greeted', 'true');
    }

    // Resume pre-login actions if any
    if (state.preLoginAction) {
      const { action, context } = state.preLoginAction;
      state.preLoginAction = null; // Clear action
      
      if (action === 'cart' && context) {
        addToCart(context);
      } else if (action === 'buy' && context) {
        showPurchaseConfirmation(context);
      } else if (action === 'checkout') {
        showCartPurchaseConfirmation();
      } else if (action === 'route' && context?.hash) {
        window.location.hash = context.hash;
      }
    }
  } catch (err) {
    showToast(err.message || 'Authentication failed.');
  } finally {
    submit.disabled = false;
    submit.textContent = originalText;
  }
};

window.savePersonalInfo = async function(event) {
  event.preventDefault();
  if (!state.isAuthenticated) {
    showAuthModal('login');
    return;
  }

  const phone = $('#personalPhone')?.value.trim();
  const birthday = $('#personalBirthday')?.value.trim();
  clearInputError($('#personalPhone'));
  clearInputError($('#personalBirthday'));

  if (phone) {
    if (!isValidPhone(phone)) {
      const message = /^\d+$/.test(phone)
        ? 'Phone number must be between 10 and 12 digits.'
        : 'Phone number must contain only digits, with no spaces or symbols.';
      setInputError($('#personalPhone'), message);
      showToast(message);
      return;
    }
  }

  if (birthday) {
    if (!isValidBirthdate(birthday)) {
      const message = 'Birthday must be a real past date in DD/MM/YYYY format.';
      setInputError($('#personalBirthday'), message);
      showToast(message);
      return;
    }
  }

  const { ok, data } = await apiFetch('/users/personal-info', {
    method: 'POST',
    body: JSON.stringify({
      fullName: $('#personalFullName').value,
      phone: $('#personalPhone').value,
      birthday: $('#personalBirthday').value,
      location: $('#personalLocation').value,
    }),
  });

  if (ok && data.success) {
    updateStoredUser(data.data.user);
    updateAuthUI();
    showToast('Personal information saved.');
  } else {
    showToast(data.message || 'Could not save personal information.');
  }
};

window.initGoogleSignIn = function() {
  const clientId = window.IncantoAuth?.GOOGLE_CLIENT_ID;
  const googleWrap = $('#googleButtonWrap');
  const setupBtn = $('#googleSetupBtn');

  if (!clientId || !window.google?.accounts?.id) {
    if (setupBtn) setupBtn.style.display = 'inline-flex';
    return;
  }

  if (setupBtn) setupBtn.style.display = 'none';
  if ($('#googleNote')) $('#googleNote').style.display = 'none';

  window.google.accounts.id.initialize({
    client_id: clientId,
    callback: async (response) => {
      try {
        await window.IncantoAuth.loginWithGoogle(response.credential);
        hideAuthModal();
        updateAuthUI();
        await mergeGuestSessionAfterAuth();
        if (state.user?.username) {
          showGreetingPopup(state.user.username);
          sessionStorage.setItem('incanto_greeted', 'true');
        }
        showToast('Signed in with Google.');
      } catch (err) {
        showToast(err.message || 'Google sign-in failed.');
      }
    },
  });
  if (googleWrap) {
    window.google.accounts.id.renderButton(googleWrap, {
      theme: 'filled_black',
      size: 'large',
      width: Math.min(360, googleWrap.clientWidth || 360),
    });
  }
};