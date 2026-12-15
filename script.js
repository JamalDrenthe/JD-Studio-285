/* ==========================================================================
   JD Studio 285 — Shared Site Interactions
   - Standard Hamburger Menu & Slide-over Drawer
   - Interactive Parametric EQ Mix Preset Preview
   - JD Legacy 10-slot Rack Toggles
   - Hero Vocal Studio / Production Screenshot Switcher
   - Signup Plan Pre-selection & Form Feedback
   ========================================================================== */

(() => {
  /* ------------------------------------------------------------------------
     1. Standard Hamburger Menu Drawer
     ------------------------------------------------------------------------ */
  const hamburgerBtn = document.getElementById('hamburger-btn');
  const navDrawer = document.getElementById('nav-drawer');
  const drawerBackdrop = document.getElementById('drawer-backdrop');
  const drawerCloseBtn = document.getElementById('drawer-close');

  function setDrawerOpen(open) {
    if (!hamburgerBtn || !navDrawer || !drawerBackdrop) return;
    hamburgerBtn.setAttribute('aria-expanded', open ? 'true' : 'false');
    navDrawer.classList.toggle('is-open', open);
    navDrawer.setAttribute('aria-hidden', open ? 'false' : 'true');
    drawerBackdrop.classList.toggle('is-open', open);
    document.body.style.overflow = open ? 'hidden' : '';
  }

  if (hamburgerBtn && navDrawer && drawerBackdrop && !hamburgerBtn.dataset.bound) {
    hamburgerBtn.dataset.bound = '1';
    hamburgerBtn.addEventListener('click', () => {
      const isOpen = navDrawer.classList.contains('is-open');
      setDrawerOpen(!isOpen);
    });

    drawerBackdrop.addEventListener('click', () => setDrawerOpen(false));

    if (drawerCloseBtn) {
      drawerCloseBtn.addEventListener('click', () => setDrawerOpen(false));
    }

    navDrawer.querySelectorAll('a').forEach((link) => {
      link.addEventListener('click', () => setDrawerOpen(false));
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && navDrawer.classList.contains('is-open')) {
        setDrawerOpen(false);
        hamburgerBtn.focus();
      }
    });
  }

  /* ------------------------------------------------------------------------
     2. Interactive Parametric EQ Mix Presets
     ------------------------------------------------------------------------ */
  const PRESETS = {
    cleanLead: {
      name: 'Clean Lead',
      lowCut: 'Strak',
      body: 'Direct',
      presence: 'Hoog',
      air: 'Fris',
      room: 'Subtiel',
      delay: 'Clean',
      note: 'Strakke, heldere lead-sound die direct boven elke beat uitkomt.',
      points: [
        [0, 138],
        [45, 92],
        [110, 78],
        [205, 76],
        [275, 65],
        [355, 62],
        [420, 61],
      ],
    },
    rapFocus: {
      name: 'Rap Focus',
      lowCut: 'Tight',
      body: 'Krachtig',
      presence: 'Scherp',
      air: 'Helder',
      room: 'Droog',
      delay: 'Minimaal',
      note: 'Hard, scherp en recht vooruit — elke bar komt direct binnen.',
      points: [
        [0, 144],
        [58, 96],
        [115, 72],
        [205, 74],
        [275, 53],
        [355, 65],
        [420, 67],
      ],
    },
    silkRnb: {
      name: 'Silk R&B',
      lowCut: 'Warm',
      body: 'Vol',
      presence: 'Zacht',
      air: 'Glans',
      room: 'Diep',
      delay: 'Sfeervol',
      note: 'Warme, zijdezachte klank met rijke sfeer voor melodie en zang.',
      points: [
        [0, 132],
        [40, 86],
        [110, 65],
        [205, 78],
        [275, 70],
        [355, 50],
        [420, 48],
      ],
    },
    wideDoubles: {
      name: 'Wide Hooks',
      lowCut: 'Licht',
      body: 'Breed',
      presence: 'Open',
      air: 'Helder',
      room: 'Ruim',
      delay: 'Zacht',
      note: 'Maakt je refrein en dubbels groot en breed zonder je hoofd-vocal weg te drukken.',
      points: [
        [0, 146],
        [72, 102],
        [128, 86],
        [205, 80],
        [275, 68],
        [355, 58],
        [420, 56],
      ],
    },
    airyAdlibs: {
      name: 'Airy Ad-libs',
      lowCut: 'Luchtig',
      body: 'Zwevend',
      presence: 'Fris',
      air: 'Extra',
      room: 'Groot',
      delay: 'Echo',
      note: 'Luchtige, ruimtelijke energie die je ad-libs laat zweven door de track.',
      points: [
        [0, 148],
        [86, 114],
        [140, 90],
        [210, 78],
        [275, 60],
        [355, 45],
        [420, 44],
      ],
    },
    jdLegacy: {
      name: 'JD Signature',
      lowCut: 'Vol',
      body: 'Heavy',
      presence: 'Krachtig',
      air: 'Glans',
      room: 'Studio',
      delay: 'Vibe',
      note: 'De herkenbare JD Studio 285 signatuur: vol, krachtig en direct klaar voor release.',
      points: [
        [0, 140],
        [50, 92],
        [112, 68],
        [205, 72],
        [275, 56],
        [355, 52],
        [420, 51],
      ],
    },
  };

  function buildSmoothPath(pts) {
    if (!pts.length) return '';
    let d = `M ${pts[0][0]} ${pts[0][1]}`;
    for (let i = 1; i < pts.length; i++) {
      const prev = pts[i - 1];
      const curr = pts[i];
      const midX = (prev[0] + curr[0]) / 2;
      d += ` C ${midX} ${prev[1]}, ${midX} ${curr[1]}, ${curr[0]} ${curr[1]}`;
    }
    return d;
  }

  function initEqConsole(root) {
    const curveEl = root.querySelector('#eq-curve');
    const areaEl = root.querySelector('#eq-area');
    if (!curveEl || !areaEl) return;

    const dot1 = root.querySelector('#eq-dot-1');
    const dot2 = root.querySelector('#eq-dot-2');
    const dot3 = root.querySelector('#eq-dot-3');
    const activeTag = root.querySelector('#eq-active-preset');
    const noteEl = root.querySelector('#eq-preset-note');
    const lowCutEl = root.querySelector('#param-lowcut');
    const bodyEl = root.querySelector('#param-body');
    const presenceEl = root.querySelector('#param-presence');
    const airEl = root.querySelector('#param-air');
    const roomEl = root.querySelector('#param-room');
    const delayEl = root.querySelector('#param-delay');
    const presetButtons = root.querySelectorAll('.preset-btn');

    function applyPreset(key) {
      const preset = PRESETS[key];
      if (!preset) return;
      const linePath = buildSmoothPath(preset.points);
      curveEl.setAttribute('d', linePath);
      areaEl.setAttribute('d', `${linePath} L 420 150 L 0 150 Z`);

      const [, , pBody, , pPresence, pAir] = preset.points;
      if (dot1) { dot1.setAttribute('cx', pBody[0]); dot1.setAttribute('cy', pBody[1]); }
      if (dot2) { dot2.setAttribute('cx', pPresence[0]); dot2.setAttribute('cy', pPresence[1]); }
      if (dot3) { dot3.setAttribute('cx', pAir[0]); dot3.setAttribute('cy', pAir[1]); }

      if (activeTag) activeTag.textContent = preset.name;
      if (lowCutEl) lowCutEl.textContent = preset.lowCut;
      if (bodyEl) bodyEl.textContent = preset.body;
      if (presenceEl) presenceEl.textContent = preset.presence;
      if (airEl) airEl.textContent = preset.air;
      if (roomEl) roomEl.textContent = preset.room;
      if (delayEl) delayEl.textContent = preset.delay;
      if (noteEl) noteEl.textContent = preset.note;

      presetButtons.forEach((btn) => {
        btn.setAttribute('aria-pressed', btn.dataset.preset === key ? 'true' : 'false');
      });
    }

    presetButtons.forEach((btn) => {
      btn.addEventListener('click', () => applyPreset(btn.dataset.preset));
    });

    applyPreset('cleanLead');
  }

  document.querySelectorAll('.eq-console').forEach(initEqConsole);

  /* ------------------------------------------------------------------------
     3. Interactive JD Legacy 10-slot Rack Toggles
     ------------------------------------------------------------------------ */
  document.querySelectorAll('.panel-card').forEach((card) => {
    const slots = card.querySelectorAll('.legacy-slot');
    const countEl = card.querySelector('#legacy-count, .js-legacy-count');
    if (!slots.length) return;

    function updateCount() {
      if (!countEl) return;
      const active = card.querySelectorAll('.legacy-slot.is-active').length;
      countEl.textContent = `${active} / ${slots.length} ACTIEF`;
    }

    slots.forEach((slot) => {
      slot.addEventListener('click', () => {
        const next = !slot.classList.contains('is-active');
        slot.classList.toggle('is-active', next);
        slot.setAttribute('aria-pressed', next ? 'true' : 'false');
        updateCount();
      });
    });

    updateCount();
  });

  /* ------------------------------------------------------------------------
     4. Hero Vocal Studio / Production Screenshot Switcher
     ------------------------------------------------------------------------ */
  const modeTabs = document.querySelectorAll('.mode-tab');
  const previewImg = document.getElementById('studio-preview-img');
  const previewStatus = document.getElementById('studio-preview-status');

  modeTabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      if (!previewImg) return;
      if (tab.dataset.src) previewImg.src = tab.dataset.src;
      if (tab.dataset.alt) previewImg.alt = tab.dataset.alt;
      if (previewStatus && tab.dataset.status) {
        previewStatus.textContent = tab.dataset.status;
      }
      modeTabs.forEach((btn) => {
        btn.setAttribute('aria-pressed', btn === tab ? 'true' : 'false');
      });
    });
  });

  /* ------------------------------------------------------------------------
     5. Extended Signup Form (?plan=starter|pro|studio), Validation & Forms
     ------------------------------------------------------------------------ */
  const PLAN_LABELS = {
    starter: { name: 'Starter', price: '€30 / maand' },
    pro: { name: 'Pro', price: '€100 / maand' },
    studio: { name: 'Studio', price: '€200 / maand' },
  };

  const signupForm = document.getElementById('signup-form');
  if (signupForm) {
    const planRadios = signupForm.querySelectorAll('input[name="plan"]');
    const planCards = signupForm.querySelectorAll('.plan-radio-card');
    const summaryPlanEl = document.getElementById('summary-plan-label');
    const summaryPriceEl = document.getElementById('summary-plan-price');
    const billingSelect = document.getElementById('signup-billing');
    const businessFields = document.getElementById('business-fields');
    const pwInput = document.getElementById('signup-password');
    const pwConfirmInput = document.getElementById('signup-password-confirm');
    const pwHint = document.getElementById('password-match-hint');
    const errorBox = document.getElementById('signup-error');
    const feedbackBox = signupForm.querySelector('.form-feedback');

    function syncSelectedPlan(planKey) {
      const key = PLAN_LABELS[planKey] ? planKey : 'pro';
      planRadios.forEach((radio) => {
        radio.checked = radio.value === key;
      });
      planCards.forEach((card) => {
        const input = card.querySelector('input[name="plan"]');
        card.classList.toggle('is-selected', Boolean(input && input.value === key));
      });
      if (summaryPlanEl) summaryPlanEl.textContent = `JD Studio 285 · ${PLAN_LABELS[key].name}`;
      if (summaryPriceEl) summaryPriceEl.textContent = PLAN_LABELS[key].price;
    }

    const params = new URLSearchParams(window.location.search);
    const urlPlan = params.get('plan');
    syncSelectedPlan(urlPlan || 'pro');

    planRadios.forEach((radio) => {
      radio.addEventListener('change', () => syncSelectedPlan(radio.value));
    });

    if (billingSelect && businessFields) {
      const toggleBusiness = () => {
        const isBusiness = billingSelect.value === 'business';
        businessFields.classList.toggle('is-visible', isBusiness);
      };
      billingSelect.addEventListener('change', toggleBusiness);
      toggleBusiness();
    }

    function checkPasswords() {
      if (!pwInput || !pwConfirmInput || !pwHint) return true;
      if (!pwConfirmInput.value) {
        pwHint.textContent = 'Minimaal 8 tekens, gebruik bij voorkeur cijfers en hoofdletters.';
        pwHint.className = 'password-hint';
        return true;
      }
      if (pwInput.value === pwConfirmInput.value) {
        pwHint.textContent = 'Wachtwoorden komen overeen.';
        pwHint.className = 'password-hint is-ok';
        return true;
      }
      pwHint.textContent = 'Wachtwoorden komen nog niet overeen.';
      pwHint.className = 'password-hint is-err';
      return false;
    }

    if (pwInput && pwConfirmInput) {
      pwInput.addEventListener('input', checkPasswords);
      pwConfirmInput.addEventListener('input', checkPasswords);
    }

    signupForm.addEventListener('submit', (e) => {
      e.preventDefault();
      if (errorBox) errorBox.classList.remove('is-visible');

      if (!checkPasswords()) {
        if (errorBox) {
          errorBox.textContent = 'Controleer je wachtwoord: beide wachtwoordvelden moeten exact gelijk zijn.';
          errorBox.classList.add('is-visible');
        }
        if (pwConfirmInput) pwConfirmInput.focus();
        return;
      }

      const firstName = (document.getElementById('signup-firstname')?.value || '').trim();
      const email = (document.getElementById('signup-email')?.value || '').trim();
      const chosenRadio = signupForm.querySelector('input[name="plan"]:checked');
      const planInfo = PLAN_LABELS[chosenRadio?.value || 'pro'] || PLAN_LABELS.pro;

      if (feedbackBox) {
        feedbackBox.innerHTML =
          `Aanmelding ontvangen voor <strong>${firstName || 'je account'}</strong> (${email}) · ` +
          `<strong>${planInfo.name} (${planInfo.price})</strong>. ` +
          `Ga naar <a href="inloggen.html" style="color: var(--accent-teal); text-decoration: underline;">Inloggen</a> om met je account toegang te krijgen tot JD Studio 285.`;
        feedbackBox.classList.add('is-visible');
      }
    });
  }

  document.querySelectorAll('.js-studio-form').forEach((form) => {
    if (form.id === 'signup-form') return;
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const feedback = form.querySelector('.form-feedback');
      if (feedback) {
        feedback.classList.add('is-visible');
      }
    });
  });

  /* ------------------------------------------------------------------------
     6. Login Password Toggle & Forgot Password Panel
     ------------------------------------------------------------------------ */
  const togglePwBtn = document.getElementById('toggle-login-password');
  const loginPwInput = document.getElementById('login-password');
  if (togglePwBtn && loginPwInput) {
    togglePwBtn.addEventListener('click', () => {
      const showing = loginPwInput.type === 'text';
      loginPwInput.type = showing ? 'password' : 'text';
      togglePwBtn.textContent = showing ? 'Toon' : 'Verberg';
      togglePwBtn.setAttribute('aria-pressed', showing ? 'false' : 'true');
      togglePwBtn.setAttribute('aria-label', showing ? 'Toon wachtwoord' : 'Verberg wachtwoord');
    });
  }

  const forgotBtn = document.getElementById('forgot-password-btn');
  const resetPanel = document.getElementById('reset-panel');
  if (forgotBtn && resetPanel) {
    forgotBtn.addEventListener('click', () => {
      const isOpen = resetPanel.classList.toggle('is-open');
      resetPanel.setAttribute('aria-hidden', isOpen ? 'false' : 'true');
      forgotBtn.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
    });
  }
})();
