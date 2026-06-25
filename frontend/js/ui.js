'use strict';

/* ─── TOAST ──────────────────────────────── */
let toastTimer = null;
window.showToast = function(message, duration = 2800) {
  const toast = $('#toast');
  if (!toast) return;
  window.clearTimeout(toastTimer);
  toast.textContent = message;
  toast.setAttribute('role', 'status');
  toast.setAttribute('aria-live', 'polite');
  toast.classList.add('show');
  toastTimer = window.setTimeout(() => toast.classList.remove('show'), duration);
};

/* ─── NAVBAR ─────────────────────────────── */
window.initNavbar = function() {
  const navbar = $('#navbar');
  if (!navbar) return;
  window.addEventListener('scroll', () => navbar.classList.toggle('scrolled', window.scrollY > 40));
  const ham = $('#hamburger');
  const mobileMenu = $('#mobileMenu');
  if (!ham || !mobileMenu) return;
  const setMenuOpen = (isOpen) => {
    mobileMenu.classList.toggle('open', isOpen);
    ham.setAttribute('aria-expanded', String(isOpen));
    ham.setAttribute('aria-label', isOpen ? 'Close menu' : 'Open menu');
  };
  ham.addEventListener('click', () => setMenuOpen(!mobileMenu.classList.contains('open')));
  $$('.mobile-link').forEach(link => link.addEventListener('click', () => setMenuOpen(false)));
};

/* ─── SCROLL REVEAL ──────────────────────── */
window.initScrollReveal = function() {
  const reveals = $$('.reveal');
  if (!reveals.length) return;
  const revealAll = () => reveals.forEach(el => el.classList.add('visible'));

  // Respect reduced-motion and gracefully degrade when IntersectionObserver
  // is unavailable: show everything immediately rather than leaving it hidden.
  const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
  if (reduceMotion || !('IntersectionObserver' in window)) {
    revealAll();
    return;
  }

  const observer = new IntersectionObserver((entries) => {
    entries.forEach(entry => {
      if (entry.isIntersecting) { entry.target.classList.add('visible'); observer.unobserve(entry.target); }
    });
  }, { threshold: 0.1, rootMargin: '0px 0px -50px 0px' });
  reveals.forEach(el => observer.observe(el));

  // Safety net: never let content stay permanently invisible if a scroll/
  // intersection event is missed. Anything still hidden after the page settles
  // is force-revealed (off-screen items simply appear already-shown on scroll).
  window.addEventListener('load', () => {
    window.setTimeout(revealAll, 4000);
  });
};

/* ─── GREETING POPUP ─────────────────────── */
let greetingTimer = null;
window.ensureGreetingPopup = function() {
  let popup = $('#greetingPopup');
  if (!popup) {
    popup = document.createElement('div');
    popup.id = 'greetingPopup';
    popup.className = 'greeting-popup';
    popup.innerHTML = `
      <div class="greeting-content">
        <span class="greeting-emoji">✨</span>
        <div class="greeting-text">
          <h4 id="greetingTitle">Hello!</h4>
          <p id="greetingMessage">Welcome back to INCANTO.</p>
        </div>
        <button type="button" class="greeting-close" id="greetingCloseBtn">&times;</button>
      </div>
    `;
    document.body.appendChild(popup);
    popup.querySelector('#greetingCloseBtn').addEventListener('click', hideGreetingPopup);
  }
  return popup;
};

window.showGreetingPopup = function(username) {
  ensureGreetingPopup();
  const title = $('#greetingTitle');
  const msg = $('#greetingMessage');
  const popup = $('#greetingPopup');
  if (title) title.textContent = `Hello, ${username}!`;
  if (msg) msg.textContent = 'Welcome back to INCANTO.';
  popup.classList.add('show');
  window.clearTimeout(greetingTimer);
  greetingTimer = window.setTimeout(hideGreetingPopup, 4500);
};

window.hideGreetingPopup = function() {
  const popup = $('#greetingPopup');
  if (popup) popup.classList.remove('show');
};

/* ─── GEOLOCATION & MAPS ─────────────────── */
let placesAutocomplete = null;

window.reverseGeocode = async function(latitude, longitude) {
  const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(latitude)}&lon=${encodeURIComponent(longitude)}`;
  const res = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error('Address lookup failed.');
  const data = await res.json();
  return data.display_name || '';
};

window.initCurrentLocationButton = function() {
  const btn = $('#useCurrentLocationBtn');
  const addressInput = $('#deliveryAddress');
  if (!btn || !addressInput) return;

  btn.addEventListener('click', () => {
    clearInputError(addressInput);
    if (!navigator.geolocation) {
      setInputError(addressInput, 'Current location is not supported in this browser.');
      showToast('Current location is not supported. Please enter your address manually.');
      return;
    }
    const originalText = btn.textContent;
    btn.disabled = true;
    btn.textContent = 'Locating...';
    navigator.geolocation.getCurrentPosition(async (position) => {
      try {
        const { latitude, longitude } = position.coords;
        const address = await reverseGeocode(latitude, longitude);
        if (!address) throw new Error('No address found.');
        addressInput.value = address;
        addressInput.dataset.latitude = String(latitude);
        addressInput.dataset.longitude = String(longitude);
        clearInputError(addressInput);
        showToast('Current location added. Please review the address before payment.');
      } catch (_err) {
        setInputError(addressInput, 'Could not convert your location to an address. Please type it manually.');
        showToast('Could not load your address. Please enter it manually.');
      } finally {
        btn.disabled = false;
        btn.textContent = originalText;
      }
    }, () => {
      btn.disabled = false;
      btn.textContent = originalText;
      setInputError(addressInput, 'Location permission was denied. Enter your delivery address manually.');
      showToast('Location permission denied. Please enter your address manually.');
    }, { enableHighAccuracy: true, timeout: 10000, maximumAge: 300000 });
  });
};

window.initGooglePlacesAutocomplete = function() {
  const addressInput = $('#deliveryAddress');
  if (!addressInput) return;
  const apiKey = window.GOOGLE_MAPS_API_KEY;
  if (!apiKey) return;
  if (document.querySelector('script[src*="maps.googleapis.com"]')) {
    attachAutocomplete(addressInput);
    return;
  }
  const script = document.createElement('script');
  script.src = `https://maps.googleapis.com/maps/api/js?key=${apiKey}&libraries=places&callback=_onGoogleMapsReady`;
  script.async = true;
  script.defer = true;
  script.onerror = () => showToast('Map autocomplete unavailable. You can still type your address manually.');
  window._onGoogleMapsReady = () => attachAutocomplete(addressInput);
  document.head.appendChild(script);
};

window.attachAutocomplete = function(inputEl) {
  if (!window.google?.maps?.places) return;
  try {
    placesAutocomplete = new google.maps.places.Autocomplete(inputEl, {
      types: ['address'],
      fields: ['formatted_address', 'geometry', 'name', 'address_components'],
    });
    placesAutocomplete.addListener('place_changed', () => {
      const place = placesAutocomplete.getPlace();
      if (place?.formatted_address) {
        inputEl.value = place.formatted_address;
        inputEl.dataset.fullAddress = place.formatted_address;
        const components = place.address_components || [];
        const get = (type) => components.find(c => c.types.includes(type))?.long_name || '';
        inputEl.dataset.city = get('locality') || get('administrative_area_level_2');
        inputEl.dataset.state = get('administrative_area_level_1');
        inputEl.dataset.country = get('country');
        inputEl.dataset.postalCode = get('postal_code');
      }
    });
    inputEl.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && document.querySelector('.pac-container:not([style*="display: none"])')) {
        e.preventDefault();
      }
    });
  } catch (err) {
    console.warn('Places Autocomplete init error:', err);
  }
};

/* ─── FORM VALIDATION GUIDANCE ──────────── */
window.initFormValidationGuidance = function() {
  document.addEventListener('invalid', (event) => {
    const el = event.target;
    if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement)) return;
    const message = el.validationMessage || 'Please check this field.';
    setInputError(el, message);
    showToast(message);
  }, true);
  document.addEventListener('input', (event) => {
    const el = event.target;
    if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement)) return;
    if (el.checkValidity()) clearInputError(el);
  }, true);
};

/* ─── ROUTING ────────────────────────────── */
window.handleRouting = function() {
  const hash = window.location.hash || '#home';
  const targetId = hash.replace('#', '');
  const page = window.location.pathname.split('/').pop() || 'index.html';
  localStorage.setItem('incanto_last_page', page);
  localStorage.setItem('incanto_last_hash', hash);

  if (IS_PAYMENT_PAGE) {
    window.scrollTo({ top: 0 });
    $('#mobileMenu')?.classList.remove('open');
    $('#hamburger')?.setAttribute('aria-expanded', 'false');
    $('#hamburger')?.setAttribute('aria-label', 'Open menu');
    return;
  }
  if (targetId === 'payment' && !IS_PAYMENT_PAGE) {
    window.location.href = 'payment.html';
    return;
  }
  if (['profile', 'cart', 'orders', 'purchase', 'purchase-final', 'payment'].includes(targetId) && !state.isAuthenticated) {
    state.preLoginAction = { action: 'route', context: { hash } };
    showAuthModal('login', 'Please log in to view your private account area.');
    showToast('Please log in to continue.');
    window.location.hash = '#home';
    return;
  }
  const homeViews = ['home', 'hero', 'how'];
  const isHomeView = homeViews.includes(targetId);
  const shouldShowHome = isHomeView || !targetId;

  $$('.view-section').forEach(sec => {
    const shouldShow = sec.id === targetId || (sec.id === 'home' && shouldShowHome);
    sec.classList.toggle('active', shouldShow);
  });
  // Fallback: never leave a page with nothing visible. If the hash matched no
  // section on this page, show the home view if present, otherwise the first
  // section in the document (e.g. #finder on finder.html, #trending on trending.html).
  if (!document.querySelector('.view-section.active')) {
    const fallback = $('#home') || document.querySelector('.view-section');
    fallback?.classList.add('active');
  }
  // The results block isn't a routed view-section; it belongs to the finder
  // experience. Hide it when navigating to any other view so confirmation /
  // cart / account pages render on their own.
  const resultsEl = $('#results');
  if (resultsEl && targetId && targetId !== 'finder' && !isHomeView) {
    resultsEl.style.display = 'none';
  }
  if (targetId === 'saved') renderSavedItemsPage();
  if (targetId === 'cart') renderCartPage();
  if (targetId === 'orders') renderOrdersPage();
  if (isHomeView && targetId !== 'home') {
    setTimeout(() => document.getElementById(targetId)?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 10);
  } else {
    window.scrollTo({ top: 0 });
  }
  $('#mobileMenu')?.classList.remove('open');
  $('#hamburger')?.setAttribute('aria-expanded', 'false');
  $('#hamburger')?.setAttribute('aria-label', 'Open menu');
};

window.addEventListener('hashchange', handleRouting);
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    $('#favsModal')?.classList.remove('open');
    hideAuthModal();
    if ($('#paymentSuccessOverlay')?.classList.contains('active')) {
      handlePaymentSuccessContinue();
      return;
    }
    if ($('#purchaseSuccessModal')?.classList.contains('open')) {
      closePurchaseSuccessPopup();
      return;
    }
    if (window.location.hash === '#purchase' || window.location.hash === '#purchase-final' || window.location.hash === '#payment') {
      cancelPurchase();
    }
  }
});