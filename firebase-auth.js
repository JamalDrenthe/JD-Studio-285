/* ==========================================================================
   Studio 285 — Firebase Auth & Username Sync (Project: jd-studio-285)
   - Live username availability check against Firestore /usernames/{username}
   - Username + password registration & profile sync to Firestore
   - Username + password login with automatic redirect to studio.jamaldrenthe.com
   ========================================================================== */

import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import {
  browserLocalPersistence,
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  getAuth,
  sendPasswordResetEmail,
  setPersistence,
  signInWithEmailAndPassword,
  updateProfile,
} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import {
  doc,
  getDoc,
  getFirestore,
  serverTimestamp,
  setDoc,
} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore-lite.js';

const STUDIO_URL = 'https://studio.jamaldrenthe.com/';
const USERNAME_DOMAIN = 'users.studio285.app';
const USERNAME_REGEX = /^[a-z0-9._-]{3,24}$/;

// Existing Studio 285 Firebase browser config (project: jd-studio-285)
const app = initializeApp({
  apiKey: 'AIzaSyAYYWkMcdKWkXwig1dAqnU1UGqp3pNJK1M',
  authDomain: 'jd-studio-285.firebaseapp.com',
  projectId: 'jd-studio-285',
  appId: '1:52725920094:web:12a0436da7e1be2bc95fcf',
});

const auth = getAuth(app);
const db = getFirestore(app);

function normalizeUsername(raw) {
  return String(raw || '').trim().toLowerCase();
}

function isValidUsername(username) {
  return USERNAME_REGEX.test(username);
}

function toAuthEmail(rawInput) {
  const cleaned = normalizeUsername(rawInput);
  if (cleaned.includes('@')) return cleaned;
  return `${cleaned}@${USERNAME_DOMAIN}`;
}

function mapFirebaseError(err) {
  const code = err?.code || '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/user-not-found':
    case 'auth/wrong-password':
      return 'Onjuiste gebruikersnaam of wachtwoord. Controleer je gegevens en probeer opnieuw.';
    case 'auth/email-already-in-use':
      return 'Deze gebruikersnaam is al in gebruik. Kies een andere gebruikersnaam.';
    case 'auth/weak-password':
      return 'Kies een sterker wachtwoord (minimaal 8 tekens).';
    case 'auth/too-many-requests':
      return 'Te veel pogingen. Wacht heel even en probeer het daarna opnieuw.';
    case 'auth/network-request-failed':
      return 'Geen verbinding mogelijk. Controleer je internetverbinding.';
    case 'auth/operation-not-allowed':
      return 'Inloggen met gebruikersnaam en wachtwoord moet nog geactiveerd worden in het Studio 285 Firebase-project.';
    case 'permission-denied':
      return 'Firebase-regels voor gebruikersnamen zijn nog niet actief in jd-studio-285.';
    default:
      return err?.message || 'Er ging iets mis. Probeer het opnieuw.';
  }
}

async function checkUsernameAvailability(raw) {
  const username = normalizeUsername(raw);
  if (!username) {
    return { status: 'empty', username, message: 'Kies een gebruikersnaam (3–24 tekens: letters, cijfers, . _ -).' };
  }
  if (!isValidUsername(username)) {
    return {
      status: 'invalid',
      username,
      message: 'Gebruik 3 tot 24 tekens: alleen kleine letters, cijfers, punt, streepje of underscore.',
    };
  }

  try {
    const snap = await getDoc(doc(db, 'usernames', username));
    if (snap.exists()) {
      return {
        status: 'taken',
        username,
        message: `@${username} is al bezet. Kies een andere gebruikersnaam.`,
      };
    }
    return {
      status: 'available',
      username,
      message: `@${username} is beschikbaar!`,
    };
  } catch (err) {
    return {
      status: 'error',
      username,
      message: mapFirebaseError(err),
    };
  }
}

function redirectToStudio(username) {
  const target = new URL(STUDIO_URL);
  if (username) {
    target.hash = `studio_user=${encodeURIComponent(username)}`;
  }
  window.location.assign(target.toString());
}

/* ==========================================================================
   1. Signup Form (#signup-form) — Username Check + Firebase Account Creation
   ========================================================================== */
const signupForm = document.getElementById('signup-form');
if (signupForm) {
  const usernameInput = document.getElementById('signup-username');
  const checkBtn = document.getElementById('check-username-btn');
  const statusEl = document.getElementById('username-status');
  const pwInput = document.getElementById('signup-password');
  const pwConfirmInput = document.getElementById('signup-password-confirm');
  const errorBox = document.getElementById('signup-error');
  const feedbackBox = signupForm.querySelector('.form-feedback');
  const submitBtn = document.getElementById('signup-submit');

  let lastCheck = { status: 'empty', username: '' };
  let debounceTimer = null;

  function setStatus(status, message) {
    if (!statusEl) return;
    statusEl.textContent = message;
    statusEl.className = `username-status is-${status}`;
  }

  async function runUsernameCheck() {
    if (!usernameInput) return lastCheck;
    const username = normalizeUsername(usernameInput.value);
    usernameInput.value = username;

    if (!username) {
      lastCheck = { status: 'empty', username: '' };
      setStatus('idle', 'Kies een unieke gebruikersnaam — hiermee log je straks in.');
      return lastCheck;
    }

    if (!isValidUsername(username)) {
      lastCheck = { status: 'invalid', username };
      setStatus('taken', 'Gebruik 3–24 tekens: alleen letters, cijfers, punt, _ of -.');
      return lastCheck;
    }

    setStatus('checking', `Controleren of @${username} beschikbaar is...`);
    const result = await checkUsernameAvailability(username);
    lastCheck = result;
    setStatus(result.status, result.message);
    return result;
  }

  if (usernameInput) {
    usernameInput.addEventListener('input', () => {
      clearTimeout(debounceTimer);
      lastCheck = { status: 'checking', username: normalizeUsername(usernameInput.value) };
      debounceTimer = setTimeout(runUsernameCheck, 450);
    });
    usernameInput.addEventListener('blur', () => {
      clearTimeout(debounceTimer);
      if (usernameInput.value.trim()) runUsernameCheck();
    });
  }

  if (checkBtn) {
    checkBtn.addEventListener('click', () => {
      clearTimeout(debounceTimer);
      runUsernameCheck();
    });
  }

  signupForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (errorBox) errorBox.classList.remove('is-visible');
    if (feedbackBox) feedbackBox.classList.remove('is-visible');

    if (pwInput && pwConfirmInput && pwInput.value !== pwConfirmInput.value) {
      if (errorBox) {
        errorBox.textContent = 'Beide wachtwoordvelden moeten exact gelijk zijn.';
        errorBox.classList.add('is-visible');
      }
      pwConfirmInput.focus();
      return;
    }

    const check = await runUsernameCheck();
    if (check.status !== 'available') {
      if (errorBox) {
        errorBox.textContent =
          check.status === 'taken'
            ? `De gebruikersnaam @${check.username} is al bezet. Kies een andere gebruikersnaam.`
            : check.message || 'Kies eerst een beschikbare gebruikersnaam.';
        errorBox.classList.add('is-visible');
      }
      usernameInput?.focus();
      return;
    }

    const username = check.username;
    const password = pwInput?.value || '';
    const firstName = (document.getElementById('signup-firstname')?.value || '').trim();
    const lastName = (document.getElementById('signup-lastname')?.value || '').trim();
    const artistName = (document.getElementById('signup-artist')?.value || '').trim();
    const phone = (document.getElementById('signup-phone')?.value || '').trim();
    const email = (document.getElementById('signup-email')?.value || '').trim();
    const plan = signupForm.querySelector('input[name="plan"]:checked')?.value || 'pro';
    const billingType = document.getElementById('signup-billing')?.value || 'personal';
    const country = document.getElementById('signup-country')?.value || 'NL';
    const company = (document.getElementById('signup-company')?.value || '').trim();
    const vat = (document.getElementById('signup-vat')?.value || '').trim();
    const role = document.getElementById('signup-role')?.value || 'vocalist';
    const genre = document.getElementById('signup-genre')?.value || 'hiphop';
    const goal = document.getElementById('signup-goal')?.value || 'regular';
    const experience = document.getElementById('signup-experience')?.value || 'intermediate';
    const notes = (document.getElementById('signup-notes')?.value || '').trim();
    const updatesOptIn = Boolean(document.getElementById('signup-updates')?.checked);
    const focus = Array.from(signupForm.querySelectorAll('input[name="focus"]:checked')).map((el) => el.value);

    const originalLabel = submitBtn?.innerHTML;
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = 'Account aanmaken...';
    }

    try {
      await setPersistence(auth, browserLocalPersistence);
      const cred = await createUserWithEmailAndPassword(auth, toAuthEmail(username), password);
      await updateProfile(cred.user, { displayName: username });

      await setDoc(doc(db, 'usernames', username), {
        uid: cred.user.uid,
        createdAt: serverTimestamp(),
      });

      await setDoc(doc(db, 'studioUsers', cred.user.uid, 'profile', 'account'), {
        username,
        firstName,
        lastName,
        artistName,
        email,
        phone,
        plan,
        billingType,
        country,
        company,
        vat,
        role,
        genre,
        focus,
        goal,
        experience,
        notes,
        updatesOptIn,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      if (feedbackBox) {
        feedbackBox.innerHTML = `Welkom <strong>@${username}</strong>! Je account is aangemaakt. Je wordt nu doorgestuurd naar Studio 285...`;
        feedbackBox.classList.add('is-visible');
      }

      setTimeout(() => redirectToStudio(username), 900);
    } catch (err) {
      if (errorBox) {
        errorBox.textContent = mapFirebaseError(err);
        errorBox.classList.add('is-visible');
      }
      if (submitBtn && originalLabel) {
        submitBtn.disabled = false;
        submitBtn.innerHTML = originalLabel;
      }
    }
  });
}

/* ==========================================================================
   2. Login Form (#login-form) — Username + Password -> Auto Redirect
   ========================================================================== */
const loginForm = document.getElementById('login-form');
if (loginForm) {
  const usernameInput = document.getElementById('login-username');
  const pwInput = document.getElementById('login-password');
  const rememberInput = document.getElementById('login-remember');
  const errorBox = document.getElementById('login-error');
  const feedbackBox = loginForm.querySelector('.form-feedback');
  const submitBtn = document.getElementById('login-submit');

  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (errorBox) errorBox.classList.remove('is-visible');
    if (feedbackBox) feedbackBox.classList.remove('is-visible');

    const rawUsername = normalizeUsername(usernameInput?.value);
    const password = pwInput?.value || '';

    if (!rawUsername || !password) {
      if (errorBox) {
        errorBox.textContent = 'Vul je gebruikersnaam en wachtwoord in.';
        errorBox.classList.add('is-visible');
      }
      return;
    }

    const originalLabel = submitBtn?.innerHTML;
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = 'Inloggen...';
    }

    try {
      await setPersistence(
        auth,
        rememberInput?.checked ? browserLocalPersistence : browserSessionPersistence
      );
      const cred = await signInWithEmailAndPassword(auth, toAuthEmail(rawUsername), password);
      const signedInName = cred.user.displayName || rawUsername;

      if (feedbackBox) {
        feedbackBox.innerHTML = `Ingelogd als <strong>@${signedInName}</strong> — je wordt automatisch doorgestuurd naar Studio 285...`;
        feedbackBox.classList.add('is-visible');
      }

      setTimeout(() => redirectToStudio(signedInName), 650);
    } catch (err) {
      if (errorBox) {
        errorBox.textContent = mapFirebaseError(err);
        errorBox.classList.add('is-visible');
      }
      if (submitBtn && originalLabel) {
        submitBtn.disabled = false;
        submitBtn.innerHTML = originalLabel;
      }
    }
  });
}

/* ==========================================================================
   3. Password Reset Form (#reset-form)
   ========================================================================== */
const resetForm = document.getElementById('reset-form');
if (resetForm) {
  const resetInput = document.getElementById('reset-email');
  const feedbackBox = resetForm.querySelector('.form-feedback');

  resetForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const val = (resetInput?.value || '').trim();
    if (!val) return;
    try {
      await sendPasswordResetEmail(auth, toAuthEmail(val));
    } catch (_) {
      // Avoid account enumeration
    }
    if (feedbackBox) {
      feedbackBox.classList.add('is-visible');
    }
  });
}
