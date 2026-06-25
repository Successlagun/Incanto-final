'use strict';

/* ─── GENERATE GIFT RESULTS ──────────────── */
window.generateResults = async function() {
  if (state.isFindingGifts) return;
  state.isFindingGifts = true;
  // Reset any previous AI ranking so new results start fresh
  state.aiRanked = false;
  const aiBanner = $('#aiRankBanner');
  if (aiBanner) { aiBanner.style.display = 'none'; aiBanner.innerHTML = ''; }
  const aiBtn = $('#aiAssistantBtn');
  if (aiBtn) {
    aiBtn.disabled = true;
    aiBtn.classList.remove('loading', 'done');
    aiBtn.innerHTML = '<span class="ai-spark">✦</span> Let AI Assistant rank these';
    aiBtn.title = 'Find gifts first, then the AI can rank them for you';
  }
  const aiAssistBar = document.querySelector('.ai-assistant-bar');
  if (aiAssistBar) aiAssistBar.style.opacity = '0.45';
  const overlay = $('#loadingOverlay');
  const findBtn = $('#findGifts');
  const originalFindText = findBtn?.textContent;
  if (findBtn) { findBtn.disabled = true; findBtn.textContent = 'Finding gifts...'; }
  overlay?.classList.add('active');

  const messages = [
    'Analysing your preferences...',
    'Scanning curated gifts...',
    'Matching personality & interests...',
    'Almost ready — finding the perfect picks ✨'
  ];
  let msgIndex = 0;
  const loaderText = $('#loaderText');
  const msgInterval = setInterval(() => {
    msgIndex = (msgIndex + 1) % messages.length;
    if (loaderText) loaderText.textContent = messages[msgIndex];
  }, 900);

  const done = () => {
    clearInterval(msgInterval);
    overlay?.classList.remove('active');
    if (findBtn) { findBtn.disabled = false; findBtn.textContent = originalFindText || 'Find Perfect Gifts'; }
    state.isFindingGifts = false;
  };

  const recipientMap = {
    partner: 'partner', friend: 'friend', mom: 'mom', dad: 'dad',
    sibling: 'sibling', colleague: 'colleague', child: 'child', grandparent: 'grandparent'
  };
  const recipient = recipientMap[state.inputs.recipient] || null;

  const getBudgetFallbackGifts = (limit = 6) => {
    const { minBudget, maxBudget } = getBudgetRange();
    const normalize = (v) => String(v || '').toLowerCase().trim();
    const selectedRecipient = normalize(state.inputs.recipient);
    const selectedOccasion = normalize(state.inputs.occasion);
    const selectedInterests = state.inputs.interests.map(normalize).filter(Boolean);
    const selectedPersonality = normalize(state.inputs.personality);
    const personalityTags = {
      funny: ['funny', 'playful', 'gaming', 'trendy'],
      romantic: ['romantic', 'sentimental', 'fashion', 'photography'],
      practical: ['practical', 'tech', 'fitness', 'cooking'],
      adventurous: ['adventurous', 'travel', 'fitness', 'nature'],
      artistic: ['artistic', 'art', 'photography', 'fashion'],
      intellectual: ['intellectual', 'books', 'tech', 'stationery'],
    };
    const scoredGifts = REAL_WORLD_GIFT_DATABASE
      .filter(gift => isWithinBudgetRange(gift.price))
      .map((gift) => {
        const giftTags = (gift.tags || []).map(normalize);
        const giftRecipients = (gift.recipients || []).map(normalize);
        const giftOccasions = (gift.occasions || []).map(normalize);
        let score = 0;
        const reasons = [];
        if (selectedRecipient && giftRecipients.includes(selectedRecipient)) { score += 35; reasons.push(`fits ${selectedRecipient}`); }
        if (selectedOccasion && giftOccasions.includes(selectedOccasion)) { score += 25; reasons.push(`works for ${selectedOccasion}`); }
        const matchedInterests = selectedInterests.filter(i => giftTags.includes(i) || normalize(gift.category) === i);
        if (matchedInterests.length > 0) { score += matchedInterests.length * 30; reasons.push(`matches ${matchedInterests.join(', ')}`); }
        const personalityMatches = selectedPersonality ? (personalityTags[selectedPersonality] || [selectedPersonality]).filter(tag => giftTags.includes(tag)) : [];
        if (personalityMatches.length > 0) { score += personalityMatches.length * 18; reasons.push(`${selectedPersonality} personality`); }
        const remainingBudget = maxBudget - Number(gift.price);
        if (remainingBudget <= 500) score += 10;
        else if (remainingBudget <= 1500) score += 6;
        return {
          ...gift, score, badge: gift.badge || 'Prototype Pick',
          reason: reasons.length
            ? `Selected because it ${reasons.join(', ')} and stays within Rs. ${minBudget.toLocaleString('en-IN')} to Rs. ${maxBudget.toLocaleString('en-IN')}.`
            : `Closest real-world pick within Rs. ${minBudget.toLocaleString('en-IN')} to Rs. ${maxBudget.toLocaleString('en-IN')}.`,
        };
      })
      .sort((a, b) => b.score - a.score || b.price - a.price || a.name.localeCompare(b.name));

    const preferredGifts = scoredGifts.filter(g => g.score > 0);
    const fallbackPool = (preferredGifts.length ? preferredGifts : scoredGifts).slice(0, Math.max(limit * 3, 18));
    const withinBudget = shuffleItems(fallbackPool).slice(0, limit).map(({ score, ...gift }) => ({ ...gift, badge: gift.badge || 'Trending' }));
    if (withinBudget.length > 0) return withinBudget.slice(0, limit);
    const fallbackPrice = Math.max(minBudget, Math.min(maxBudget || 500, minBudget || 500));
    return [{ id: `prototype-${fallbackPrice}`, name: 'Thoughtful Budget Gift Box', description: 'A ready-to-gift curated box.', emoji: '🎁', price: fallbackPrice, priceLabel: `Rs. ${fallbackPrice.toLocaleString('en-IN')}`, badge: 'Trending', reason: `Selected from popular picks within your budget.`, tags: [], link: '#' }];
  };

  try {
    const params = new URLSearchParams();
    if (recipient) params.set('recipient', recipient);
    if (state.inputs.minBudget) params.set('minBudget', state.inputs.minBudget);
    if (state.inputs.budget) params.set('budget', state.inputs.budget);
    if (state.inputs.interests.length) params.set('interests', state.inputs.interests.join(','));
    if (state.inputs.personality) params.set('personality', state.inputs.personality);
    if (state.inputs.occasion) params.set('occasion', state.inputs.occasion);
    params.set('preferOnline', 'true');
    params.set('limit', '9');

    const { ok, data } = await apiFetch(`/gifts/recommendations?${params}`);
    done();

    const apiResults = data?.data?.results || [];
    if (ok && data.success) {
      const gifts = apiResults.map(g => ({
        id: g.id, name: g.item_name || g.name, description: g.description,
        imageUrl: g.image_url || g.imageUrl || null, emoji: '🎁',
        price: g.price_npr || g.price,
        priceLabel: (g.price_npr || g.price) ? `Rs. ${Number(g.price_npr || g.price).toLocaleString('en-IN')}` : 'Price unavailable',
        category: g.category || 'Gift', badge: g.availability || g.price_range || null,
        reason: g.reason || `Rated ${g.rating ?? '4.0'}/5 · ${g.category || ''}`,
        link: g.daraz_search_link || g.link || '#',
        recipients: g.recipient || g.recipients || [], occasions: g.occasion || g.occasions || [],
        tags: g.tags || [], availability: g.availability || 'Available', priceRange: g.price_range,
        isLocalNepaliGift: Boolean(g.is_local_nepali_gift)
      })).map(gift => ({
        ...gift,
        reason: /^Rated\b/i.test(String(gift.reason || ''))
          ? buildDetailedGiftReason(gift, { rating: String(gift.reason).match(/Rated\s+([^/]+)/i)?.[1] || '4.0' })
          : gift.reason,
      })).filter(gift => isWithinBudgetRange(gift.price));

      const presentationGifts = apiResults.length ? [] : getBudgetFallbackGifts(9);
      const seenKeys = new Set();
      const displayGifts = [...gifts, ...presentationGifts]
        .filter(gift => { const key = String(gift.id || gift.name).toLowerCase(); if (seenKeys.has(key)) return false; seenKeys.add(key); return true; })
        .slice(0, 9);
      state.currentResults = displayGifts;
      displayResults(displayGifts);
      // Unlock AI rank button now that results are available
      const aiRankBtn = $('#aiAssistantBtn');
      if (aiRankBtn && displayGifts.length > 0) {
        aiRankBtn.disabled = false;
        aiRankBtn.title = 'Let AI re-order these results by best fit for your choices';
        const bar = document.querySelector('.ai-assistant-bar');
        if (bar) bar.style.opacity = '1';
      }
      if (displayGifts.length > 0) showToast(`Found ${displayGifts.length} gift ideas — use AI to rank them by best fit.`);
      else { const fb = getBudgetFallbackGifts(9); state.currentResults = fb; displayResults(fb); showToast('Fresh recommendations are ready.'); }
      return;
    }
    throw new Error(data.message || 'No results from API');
  } catch (err) {
    done();
    console.warn('API recommendations failed:', err.message);
    const fallbackGifts = getBudgetFallbackGifts();
    state.currentResults = fallbackGifts;
    displayResults(fallbackGifts);
    const aiRankBtnFallback = $('#aiAssistantBtn');
    if (aiRankBtnFallback && fallbackGifts.length > 0) {
      aiRankBtnFallback.disabled = false;
      aiRankBtnFallback.title = 'Let AI re-order these results by best fit for your choices';
      const bar = document.querySelector('.ai-assistant-bar');
      if (bar) bar.style.opacity = '1';
    }
    showToast('Recommendations ready — use AI to rank them by best fit.');
  }
};

window.IncantoFindGifts = (event) => {
  event?.preventDefault?.();
  event?.stopPropagation?.();
  generateResults().catch(() => {
    const fallbackGifts = shuffleItems(REAL_WORLD_GIFT_DATABASE).slice(0, 9);
    state.currentResults = fallbackGifts;
    displayResults(fallbackGifts);
    showToast('Fresh recommendations are ready.');
  });
  return false;
};

document.addEventListener('click', (event) => {
  const btn = event.target.closest?.('#findGifts');
  if (!btn) return;
  event.preventDefault();
  event.stopPropagation();
  window.IncantoFindGifts(event);
}, true);

/* ─── AI ASSISTANT RANKING ───────────────── */
// Scores a single gift against the preferences chosen in the finder.
// Returns the numeric score plus human-readable reasons for the match.
window.scoreGiftForInputs = function(gift) {
  const normalize = (v) => String(v || '').toLowerCase().trim();
  const selectedRecipient = normalize(state.inputs.recipient);
  const selectedOccasion = normalize(state.inputs.occasion);
  const selectedInterests = (state.inputs.interests || []).map(normalize).filter(Boolean);
  const selectedPersonality = normalize(state.inputs.personality);
  const personalityTags = {
    funny: ['funny', 'playful', 'gaming', 'trendy'],
    romantic: ['romantic', 'sentimental', 'fashion', 'photography'],
    practical: ['practical', 'tech', 'fitness', 'cooking'],
    adventurous: ['adventurous', 'travel', 'fitness', 'nature'],
    artistic: ['artistic', 'art', 'photography', 'fashion'],
    intellectual: ['intellectual', 'books', 'tech', 'stationery'],
  };
  const giftTags = (gift.tags || []).map(normalize);
  const giftRecipients = (gift.recipients || []).map(normalize);
  const giftOccasions = (gift.occasions || []).map(normalize);

  let score = 0;
  const reasons = [];
  if (selectedRecipient && giftRecipients.includes(selectedRecipient)) { score += 35; reasons.push(`it's a strong fit for your ${selectedRecipient}`); }
  if (selectedOccasion && giftOccasions.includes(selectedOccasion)) { score += 25; reasons.push(`it suits a ${selectedOccasion}`); }
  const matchedInterests = selectedInterests.filter(i => giftTags.includes(i) || normalize(gift.category) === i);
  if (matchedInterests.length) { score += matchedInterests.length * 30; reasons.push(`it matches their interest in ${matchedInterests.join(', ')}`); }
  const personalityMatches = selectedPersonality ? (personalityTags[selectedPersonality] || [selectedPersonality]).filter(tag => giftTags.includes(tag)) : [];
  if (personalityMatches.length) { score += personalityMatches.length * 18; reasons.push(`it works for a ${selectedPersonality} personality`); }

  const { maxBudget } = getBudgetRange();
  const price = Number(gift.price);
  if (Number.isFinite(price) && isWithinBudgetRange(price)) {
    score += 4;
    const remaining = maxBudget - price;
    if (remaining >= 0 && remaining <= 500) score += 10;
    else if (remaining >= 0 && remaining <= 1500) score += 6;
  }
  // light tie-breaker so identical matches still rank deterministically
  if (Number.isFinite(Number(gift.rating))) score += Math.min(Number(gift.rating), 5);
  return { score, reasons };
};

// Ranks the gifts currently on screen, highlights the single best pick, and
// keeps every other recommendation visible (just re-ordered).
window.rankResultsWithAI = function() {
  const gifts = Array.isArray(state.currentResults) ? state.currentResults.slice() : [];
  if (!gifts.length) { showToast('Find some gifts first, then let the AI rank them.'); return; }

  state.aiUsed = true;
  const btn = $('#aiAssistantBtn');
  if (btn) { btn.disabled = true; btn.classList.add('loading'); btn.innerHTML = '<span class="ai-spark">✦</span> AI is ranking...'; }

  // tiny delay so the button state reads as "thinking"
  window.setTimeout(() => {
    const ranked = gifts
      .map(g => { const { score, reasons } = scoreGiftForInputs(g); return { ...g, aiScore: score, aiReasons: reasons }; })
      .sort((a, b) => b.aiScore - a.aiScore || (Number(b.price) || 0) - (Number(a.price) || 0) || String(a.name).localeCompare(String(b.name)));

    ranked.forEach((g, i) => {
      g.aiPick = i === 0;
      if (i === 0) {
        const why = g.aiReasons && g.aiReasons.length ? g.aiReasons.slice(0, 3).join(', ') : 'it gives the best overall balance of fit and value within your budget';
        g.aiReason = `The AI ranked this #1 because ${why}.`;
      }
    });

    state.currentResults = ranked;
    state.aiRanked = true;
    displayResults(ranked);
    showAiRankBanner(ranked[0], ranked.length);

    if (btn) {
      btn.disabled = false;
      btn.classList.remove('loading');
      btn.classList.add('done');
      btn.innerHTML = '<span class="ai-spark">✦</span> Re-rank with AI';
      btn.title = 'Run AI ranking again';
    }
    showToast(`AI Assistant ranked ${ranked.length} gifts — top pick: ${ranked[0].name}.`);
  }, 450);
};

window.showAiRankBanner = function(topGift, total) {
  const banner = $('#aiRankBanner');
  if (!banner || !topGift) return;
  const why = topGift.aiReasons && topGift.aiReasons.length
    ? topGift.aiReasons.slice(0, 3).join(', ')
    : 'it best balances fit and value within your budget';
  banner.innerHTML = `
    <div class="ai-rank-banner-icon">✦</div>
    <div class="ai-rank-banner-body">
      <strong>AI Assistant ranked your ${total} matches.</strong>
      <span>Top pick: <em>${escapeHtml(topGift.name || 'this gift')}</em> — chosen because ${escapeHtml(why)}. The rest stay listed below in ranked order.</span>
    </div>`;
  banner.style.display = 'flex';
};