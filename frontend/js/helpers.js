'use strict';

/* ─── DOM SELECTORS ──────────────────────── */
window.$ = (selector) => document.querySelector(selector);
window.$$ = (selector) => document.querySelectorAll(selector);

/* ─── HTML ESCAPING ──────────────────────── */
window.escapeHtml = (str) => {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
};

/* ─── PROMISE DELAY ──────────────────────── */
window.wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/* ─── API FETCH UTILITY ──────────────────── */
window.apiFetch = async (path, options = {}) => {
  const url = `${API_BASE}${path}`;
  const headers = { 'Content-Type': 'application/json', ...(options.headers || {}) };
  const token = window.IncantoAuth?.getToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  let res;
  try {
    res = await fetch(url, { ...options, headers });
  } catch (err) {
    return { ok: false, data: { success: false, message: 'Could not connect to backend API server.' } };
  }
  const data = await res.json().catch(() => ({}));
  return { ok: res.ok, data };
};

/* ─── VALIDATION & FORMATTING ────────────── */
window.isValidBirthdate = function(dateStr) {
  const match = String(dateStr || '').match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (!match) return false;
  const day = parseInt(match[1], 10);
  const month = parseInt(match[2], 10);
  const year = parseInt(match[3], 10);
  
  if (year < 1900) return false;
  if (month < 1 || month > 12) return false;
  if (day < 1 || day > 31) return false;
  
  const daysInMonth = [31, (year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (day > daysInMonth[month - 1]) return false;
  
  const birthDate = new Date(year, month - 1, day);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  if (birthDate > today) return false;
  return true;
};

window.isValidPhone = function(phoneStr) {
  const clean = String(phoneStr || '').trim();
  if (!/^\d+$/.test(clean)) return false;
  return clean.length >= 10 && clean.length <= 12;
};

window.isValidLuhn = function(cardNumber) {
  const clean = String(cardNumber || '').replace(/\D/g, '');
  if (!clean || clean.length < 12) return false;
  let sum = 0;
  let shouldDouble = false;
  for (let i = clean.length - 1; i >= 0; i--) {
    let digit = parseInt(clean.charAt(i), 10);
    if (shouldDouble) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
    shouldDouble = !shouldDouble;
  }
  return sum % 10 === 0;
};

window.getCardType = function(cardNumber) {
  const clean = String(cardNumber || '').replace(/\D/g, '');
  if (/^3[47]/.test(clean)) return 'amex';
  if (/^4/.test(clean)) return 'visa';
  if (/^(5[1-5]|222[1-9]|22[3-9]\d|2[3-6]\d{2}|27[0-1]\d|2720)/.test(clean)) return 'mastercard';
  if (/^(6011|622(12[6-9]|1[3-9]\d|[2-8]\d{2}|9[0-1]\d|92[0-5])|64[4-9]|65)/.test(clean)) return 'discover';
  return 'unknown';
};

window.isValidCvc = function(cvc, cardType) {
  const clean = String(cvc || '').trim();
  if (!/^\d+$/.test(clean)) return false;
  if (cardType === 'amex') return clean.length === 4;
  return clean.length === 3;
};

window.formatCardNumber = function(value) {
  return String(value || '').replace(/\D/g, '').slice(0, 19).replace(/(.{4})/g, '$1 ').trim();
};

window.getCardTypeLabel = function(cardType) {
  return ({
    amex: 'American Express',
    visa: 'Visa',
    mastercard: 'Mastercard',
    discover: 'Discover',
    unknown: 'Unknown card type',
  })[cardType] || 'Unknown card type';
};

window.updateCardTypeLabel = function() {
  const cardNumber = $('#cardNumber')?.value || '';
  const digits = cardNumber.replace(/\D/g, '');
  const label = $('#cardTypeLabel');
  if (!label) return;
  if (!digits) {
    label.textContent = 'Card type will appear here.';
    label.classList.remove('is-known');
    return;
  }
  const cardType = getCardType(digits);
  label.textContent = getCardTypeLabel(cardType);
  label.classList.toggle('is-known', cardType !== 'unknown');
};

window.setInputError = function(el, message) {
  if (!el) return;
  el.classList.add('error-input');
  let parent = el.parentNode;
  if (el.parentNode.classList.contains('address-input-wrapper')) {
    parent = el.parentNode.parentNode;
  }
  let errorEl = parent.querySelector('.error-msg');
  if (!errorEl) {
    errorEl = document.createElement('span');
    errorEl.className = 'error-msg';
    parent.appendChild(errorEl);
  }
  errorEl.textContent = message;
};

window.clearInputError = function(el) {
  if (!el) return;
  el.classList.remove('error-input');
  let parent = el.parentNode;
  if (el.parentNode.classList.contains('address-input-wrapper')) {
    parent = el.parentNode.parentNode;
  }
  const errorEl = parent.querySelector('.error-msg');
  if (errorEl) {
    errorEl.remove();
  }
};

window.parsePriceLabel = function(priceLabel) {
  if (!priceLabel) return null;
  const cleaned = String(priceLabel).replace(/[^0-9]+/g, '');
  return cleaned ? Number(cleaned) : null;
};

window.getBudgetRange = function() {
  const minBudget = Math.max(0, Number(state.inputs.minBudget) || 0);
  const maxBudget = Math.max(minBudget, Number(state.inputs.budget) || minBudget);
  return { minBudget, maxBudget };
};

window.isWithinBudgetRange = function(price) {
  const numericPrice = Number(price);
  if (!Number.isFinite(numericPrice)) return false;
  const { minBudget, maxBudget } = getBudgetRange();
  return numericPrice >= minBudget && numericPrice <= maxBudget;
};

window.normalizeGiftList = function(value) {
  if (Array.isArray(value)) return value.map(item => String(item || '').toLowerCase().trim()).filter(Boolean);
  return String(value || '').split(',').map(item => item.toLowerCase().trim()).filter(Boolean);
};

window.formatChoiceLabel = function(value) {
  return String(value || '').replace(/-/g, ' ').replace(/\b\w/g, char => char.toUpperCase());
};

window.buildDetailedGiftReason = function(gift = {}, extra = {}) {
  const { minBudget, maxBudget } = getBudgetRange();
  const selectedRecipient = String(state.inputs.recipient || '').toLowerCase();
  const selectedOccasion = String(state.inputs.occasion || '').toLowerCase();
  const selectedInterests = state.inputs.interests.map(item => String(item || '').toLowerCase());
  const selectedPersonality = String(state.inputs.personality || '').toLowerCase();
  const giftTags = normalizeGiftList(gift.tags);
  const giftRecipients = normalizeGiftList(gift.recipients || gift.recipient);
  const giftOccasions = normalizeGiftList(gift.occasions || gift.occasion);
  const giftCategory = String(gift.category || '').toLowerCase();
  const matches = [];

  if (selectedRecipient && giftRecipients.includes(selectedRecipient)) {
    matches.push(`it is suitable for ${formatChoiceLabel(selectedRecipient)}`);
  }

  if (selectedOccasion && giftOccasions.includes(selectedOccasion)) {
    matches.push(`it works well for ${formatChoiceLabel(selectedOccasion)}`);
  }

  const interestMatches = selectedInterests.filter(interest =>
    giftTags.includes(interest) || giftCategory === interest
  );
  if (interestMatches.length) {
    matches.push(`it connects with ${interestMatches.slice(0, 2).map(formatChoiceLabel).join(' and ')}`);
  }

  if (selectedPersonality) {
    const personalityWords = {
      funny: ['playful', 'funny', 'gaming', 'social'],
      romantic: ['romantic', 'sentimental', 'personalized', 'fashion'],
      practical: ['practical', 'useful', 'home', 'tech', 'cooking'],
      adventurous: ['adventurous', 'travel', 'outdoor', 'nature'],
      artistic: ['artistic', 'art', 'creative', 'handmade'],
      intellectual: ['intellectual', 'books', 'classic', 'stationery'],
    };
    const personalityMatch = (personalityWords[selectedPersonality] || [selectedPersonality])
      .some(word => giftTags.includes(word) || giftCategory.includes(word));
    if (personalityMatch) matches.push(`it fits a ${formatChoiceLabel(selectedPersonality)} personality`);
  }

  const price = Number(gift.price);
  if (Number.isFinite(price)) {
    if (price >= minBudget && price <= maxBudget) {
      matches.push(`it stays inside your Rs. ${minBudget.toLocaleString('en-IN')} to Rs. ${maxBudget.toLocaleString('en-IN')} budget`);
    } else if (price > maxBudget) {
      matches.push(`it is a stretch pick above your selected budget`);
    }
  }

  const baseDetail = gift.description
    ? `The item itself is a strong fit because ${String(gift.description).replace(/\.$/, '').toLowerCase()}.`
    : '';
  const ratingDetail = extra.rating ? `It also carries a ${extra.rating}/5 rating signal.` : '';
  const matchDetail = matches.length
    ? `Selected because ${matches.slice(0, 4).join(', ')}.`
    : `Selected as a close match from the curated gift dataset for ${formatChoiceLabel(state.inputs.recipient || 'this recipient')}.`;

  return [matchDetail, baseDetail, ratingDetail].filter(Boolean).join(' ');
};

window.shuffleItems = function(array) {
  const copy = [...array];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
};

/* ─── TOAST NOTIFICATION ─────────────────── */
window.showToast = function(message) {
  const el = $('#toast');
  if (!el) return;
  el.textContent = message;
  el.classList.add('visible');
  if (window.toastTimeout) clearTimeout(window.toastTimeout);
  window.toastTimeout = setTimeout(() => {
    el.classList.remove('visible');
  }, 3500);
};
