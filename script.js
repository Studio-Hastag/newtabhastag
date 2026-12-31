const PIXABAY_API_KEY = '41786644-54fdf0d146371fcf1880769af';
const DEFAULT_QUERY = 'nature landscape mountains';
const SLIDE_INTERVAL = 5000;
let savedUserName = '';

// Utilitaire de traduction avec texte par défaut en français
function t(key, fallback) {
  if (typeof browser !== 'undefined' && browser.i18n) {
    const msg = browser.i18n.getMessage(key);
    if (msg) return msg;
  }
  return fallback;
}

// Traduit automatiquement les éléments HTML ayant l'attribut data-i18n
function translateHTML() {
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const key = el.getAttribute('data-i18n');
    const msg = browser.i18n.getMessage(key);
    if (msg) el.textContent = msg;
  });

  document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
    const key = el.getAttribute('data-i18n-placeholder');
    const msg = browser.i18n.getMessage(key);
    if (msg) el.placeholder = msg;
  });
}

// 1. Gestion de l'horloge et du message d'accueil dynamique
function updateGreeting(hour) {
  const greetingEl = document.getElementById('greeting');
  if (!greetingEl) return;

  let baseGreeting = t('greetingMorning', 'Bonjour');
  if (hour >= 5 && hour < 11) {
    baseGreeting = t('greetingMorning', 'Bonjour');
  } else if (hour >= 11 && hour < 14) {
    baseGreeting = t('greetingLunch', 'Bon Appétit');
  } else if (hour >= 14 && hour < 18) {
    baseGreeting = t('greetingAfternoon', 'Bon Après-midi');
  } else if (hour >= 18 && hour < 22) {
    baseGreeting = t('greetingEvening', 'Bonsoir');
  } else {
    baseGreeting = t('greetingNight', 'Bonne Nuit');
  }

  greetingEl.textContent = savedUserName
    ? `${baseGreeting} ${savedUserName} !`
    : `${baseGreeting} !`;
}

function updateClock() {
  const clockEl = document.getElementById('clock');
  const now = new Date();

  if (clockEl) {
    const hours = String(now.getHours()).padStart(2, '0');
    const minutes = String(now.getMinutes()).padStart(2, '0');
    clockEl.textContent = `${hours}:${minutes}`;
  }

  updateGreeting(now.getHours());
}

// Détermine les mots-clés en fonction de l'heure actuelle
function getTimeBasedQuery() {
  const hour = new Date().getHours();

  if (hour >= 8 && hour < 11) {
    return 'sunrise cow morning';
  } else if (hour >= 11 && hour < 14) {
    return 'food lunch meal';
  } else if (hour >= 14 && hour < 18) {
    return 'evening sunset golden hour';
  } else {
    return 'night stars night sky';
  }
}

// Récupère la requête active selon les préférences
async function getActiveQuery() {
  const { keywordsMode = 'default', customKeywords = '' } = await browser.storage.local.get([
    'keywordsMode',
    'customKeywords'
  ]);

  if (keywordsMode === 'time') {
    return getTimeBasedQuery();
  }
  if (keywordsMode === 'custom' && customKeywords.trim() !== '') {
    return customKeywords.trim();
  }
  return DEFAULT_QUERY;
}

// 2. Récupération et mise en cache de 50 images Pixabay
async function fetchAndCacheImages() {
  const activeQuery = await getActiveQuery();
  const host = ['pixa', 'bay', '.com'].join('');
  const apiEndpoint = ['https:/', host, 'api', ''].join('/');
  const params = new URLSearchParams({
    key: PIXABAY_API_KEY,
    q: activeQuery,
    image_type: 'photo',
    orientation: 'horizontal',
    min_width: '1920',
    per_page: '50'
  });

  const url = `${apiEndpoint}?${params.toString()}`;

  try {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);

    const data = await response.json();
    if (data.hits && data.hits.length > 0) {
      const images = data.hits.map(hit => ({
        url: hit.largeImageURL,
        user: hit.user
      }));

      images.forEach(img => {
        const preloader = new Image();
        preloader.src = img.url;
      });

      await browser.storage.local.set({
        cachedImages: images,
        cachedQuery: activeQuery
      });
      return images;
    }
  } catch (error) {
    console.error("Erreur Pixabay :", error);
  }
  return [];
}

// 3. Animation de glissement de droite à gauche
function showSlide(imageObj, instant = false) {
  const slider = document.getElementById('bg-slider');
  if (!slider) return;

  const currentSlide = slider.querySelector('.bg-slide.active');
  const nextSlide = document.createElement('div');
  nextSlide.className = 'bg-slide';
  nextSlide.style.backgroundImage = `url('${imageObj.url}')`;

  if (instant) {
    nextSlide.style.transition = 'none';
    nextSlide.classList.add('active');
    slider.appendChild(nextSlide);
    requestAnimationFrame(() => {
      nextSlide.style.transition = '';
    });
  } else {
    slider.appendChild(nextSlide);
    nextSlide.offsetWidth;
    nextSlide.classList.add('active');

    if (currentSlide) {
      currentSlide.classList.remove('active');
      currentSlide.classList.add('exit');
      setTimeout(() => currentSlide.remove(), 850);
    }
  }

  const creditsEl = document.getElementById('credits');
  if (creditsEl) {
    const photoBy = t('photoBy', 'Photo par');
    creditsEl.textContent = `${photoBy} ${imageObj.user}, Pixabay`;
  }
}

// 4. Rotation des images
async function nextBackground(instant = false) {
  try {
    const currentQuery = await getActiveQuery();
    let { cachedImages, cachedQuery } = await browser.storage.local.get([
      'cachedImages',
      'cachedQuery'
    ]);

    if (!cachedImages || cachedImages.length === 0 || cachedQuery !== currentQuery) {
      cachedImages = await fetchAndCacheImages();
    }

    if (cachedImages && cachedImages.length > 0) {
      const currentImage = cachedImages.shift();
      showSlide(currentImage, instant);
      await browser.storage.local.set({ cachedImages });
    }
  } catch (error) {
    console.error("Erreur fond :", error);
  }
}

// 5. Récupération du Défi Flash directement via /flash-event-api
let defiLoaded = false;
let countdownTimer = null;

async function loadDefiFlash() {
  if (defiLoaded) return;

  const gameNameEl = document.getElementById('flash-game-name');
  const detailsEl = document.getElementById('flash-details');
  const metaEl = document.getElementById('flash-meta');
  const wonBadgeEl = document.getElementById('flash-won-badge');

  try {
    const apiUrl = ['https:/', 'minisjeux.hastag.fr', 'flash-event-api'].join('/');
    const response = await fetch(apiUrl, { credentials: 'include' });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);

    const data = await response.json();

    if (data.active) {
      gameNameEl.textContent = data.gameName || t('flashChallengeTitle', 'Défi Flash');

      detailsEl.textContent = '';
      detailsEl.append(t('reachPrefix', 'Atteins') + ' ');
      const strongScore = document.createElement('strong');
      strongScore.textContent = data.excellentScore || '0';
      detailsEl.append(strongScore, ' ' + t('winXpSuffix', 'points et gagne 1000 XP !'));

      if (data.hasWon) {
        wonBadgeEl.classList.remove('hidden');
      } else {
        wonBadgeEl.classList.add('hidden');
      }

      let remainingSeconds = data.endsIn || 0;
      const winners = data.winnersCount || 0;

      function updateMeta() {
        let timeText = t('endedText', 'Terminé');
        if (remainingSeconds > 0) {
          const days = Math.floor(remainingSeconds / 86400);
          const hours = Math.floor((remainingSeconds % 86400) / 3600);
          const minutes = Math.floor((remainingSeconds % 3600) / 60);
          const dayUnit = t('dayUnit', 'j');
          let parts = [];
          if (days > 0) parts.push(`${days}${dayUnit}`);
          if (hours > 0 || days > 0) parts.push(`${hours}h`);
          parts.push(`${minutes}min`);
          timeText = parts.join(' ');
          remainingSeconds--;
        }
        const remainingLabel = t('timeRemaining', 'Temps restant :');
        const winnerLabel = winners > 1 ? t('winnersPlural', 'gagnants') : t('winnerSingular', 'gagnant');
        metaEl.textContent = `${remainingLabel} ${timeText} - ${winners} ${winnerLabel}`;
      }

      updateMeta();
      if (countdownTimer) clearInterval(countdownTimer);
      countdownTimer = setInterval(updateMeta, 1000);
    } else {
      gameNameEl.textContent = t('noActiveChallenge', 'Aucun défi en cours');
      detailsEl.textContent = t('comeBackSoon', 'Reviens bientôt pour tenter de gagner 1000 XP !');
      metaEl.textContent = t('accessMiniGames', 'Accéder aux Minis Jeux');
    }

    defiLoaded = true;
  } catch (error) {
    console.error("Erreur Défi Flash :", error);
    gameNameEl.textContent = t('miniGamesTitle', 'Minis Jeux - Studio Hastag');
    detailsEl.textContent = t('clickToAccessGames', 'Clique ici pour accéder aux jeux et défis');
  }
}
// 6. Gestion des préférences utilisateur
async function initSettings() {
  const settingsBtn = document.getElementById('settings-btn');
  const settingsPanel = document.getElementById('settings-panel');
  const userNameInput = document.getElementById('user-name-input');
  const toggleDefi = document.getElementById('toggle-defi');
  const defiWidget = document.getElementById('defi-flash-widget');

  const keywordsModeSelect = document.getElementById('keywords-mode');
  const customKeywordsBox = document.getElementById('custom-keywords-box');
  const customKeywordsInput = document.getElementById('custom-keywords-input');
  const saveKeywordsBtn = document.getElementById('save-keywords-btn');

  defiWidget.href = ['https:/', 'minisjeux.hastag.fr', ''].join('/');

  settingsBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    settingsPanel.classList.toggle('hidden');
  });

  document.addEventListener('click', (e) => {
    if (!settingsPanel.contains(e.target) && e.target !== settingsBtn) {
      settingsPanel.classList.add('hidden');
    }
  });

  // Chargement des réglages enregistrés
  const {
    userName = '',
    showDefiFlash = true,
    keywordsMode = 'default',
    customKeywords = ''
  } = await browser.storage.local.get([
    'userName',
    'showDefiFlash',
    'keywordsMode',
    'customKeywords'
  ]);

  // Initialisation du prénom
  savedUserName = userName;
  userNameInput.value = userName;
  updateClock();

  userNameInput.addEventListener('input', async () => {
    savedUserName = userNameInput.value.trim();
    updateClock();
    await browser.storage.local.set({ userName: savedUserName });
  });

  // Initialisation Défi Flash
  toggleDefi.checked = showDefiFlash;
  if (showDefiFlash) {
    defiWidget.classList.remove('hidden');
    loadDefiFlash();
  } else {
    defiWidget.classList.add('hidden');
  }

  toggleDefi.addEventListener('change', async () => {
    const isEnabled = toggleDefi.checked;
    await browser.storage.local.set({ showDefiFlash: isEnabled });

    if (isEnabled) {
      defiWidget.classList.remove('hidden');
      loadDefiFlash();
    } else {
      defiWidget.classList.add('hidden');
    }
  });

  // Initialisation Mots Clés Images
  keywordsModeSelect.value = keywordsMode;
  customKeywordsInput.value = customKeywords;
  if (keywordsMode === 'custom') {
    customKeywordsBox.classList.remove('hidden');
  }

  keywordsModeSelect.addEventListener('change', async () => {
    const mode = keywordsModeSelect.value;
    await browser.storage.local.set({ keywordsMode: mode });

    if (mode === 'custom') {
      customKeywordsBox.classList.remove('hidden');
      customKeywordsInput.focus();
      if (customKeywordsInput.value.trim() !== '') {
        await browser.storage.local.remove(['cachedImages', 'cachedQuery']);
        nextBackground(false);
      }
    } else {
      customKeywordsBox.classList.add('hidden');
      await browser.storage.local.remove(['cachedImages', 'cachedQuery']);
      nextBackground(false);
    }
  });

  async function applyCustomKeywords() {
    const value = customKeywordsInput.value.trim();
    await browser.storage.local.set({
      keywordsMode: 'custom',
      customKeywords: value
    });
    await browser.storage.local.remove(['cachedImages', 'cachedQuery']);
    nextBackground(false);
  }

  saveKeywordsBtn.addEventListener('click', applyCustomKeywords);
  customKeywordsInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      applyCustomKeywords();
    }
  });
}

// 7. Démarrage
document.addEventListener('DOMContentLoaded', () => {
  translateHTML();
  updateClock();
  setInterval(updateClock, 1000);

  nextBackground(true);
  setInterval(() => nextBackground(false), SLIDE_INTERVAL);

  initSettings();
});

