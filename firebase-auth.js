import { studioFirebaseConfig } from './studio-firebase-config.js';
/* ==========================================================================
   Studio 285 — Firebase Auth & Username Sync (Project: jd-studio-285)
   - Live username availability check against Firestore /usernames/{username}
   - Username + password registration & profile sync to Firestore
   - Username + password login with automatic redirect to studio.jamaldrenthe.com
   ========================================================================== */

import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js';
import {
  getAuth,
  GoogleAuthProvider,
  signInWithPopup,
  setPersistence,
  browserSessionPersistence,
  sendPasswordResetEmail,
} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js';
import {
  doc,
  getDoc,
  getFirestore,
} from 'https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore-lite.js';

const STUDIO_URL = 'https://studio.jamaldrenthe.com/';
const USERNAME_DOMAIN = 'users.studio285.app';
const USERNAME_REGEX = /^[a-z0-9._-]{3,24}$/;

// Existing Studio 285 Firebase browser config (project: jd-studio-285)
const app = initializeApp(studioFirebaseConfig);

const auth = getAuth(app);
const db = getFirestore(app);

function normalizeUsername(raw) {
  return String(raw || '').trim().toLowerCase();
}

function isValidUsername(username) {
  return USERNAME_REGEX.test(username) && !/^__.*__$|^[.]|[.]$|[.][.]/.test(username);
}

function toAuthEmail(rawInput) {
  const cleaned = normalizeUsername(rawInput);
  if (cleaned.includes('@')) return cleaned;
  return `${cleaned}@${USERNAME_DOMAIN}`;
}

function mapFirebaseError(err) {
  const code = err?.code || '';
  switch (code) {
    case 'studio/handoff':
      return 'Je account bestaat, maar de studio kon de aanmelding niet overnemen. Probeer opnieuw in te loggen.';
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
      return 'Er ging iets mis. Probeer het opnieuw.';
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

// The exact Studio origin handles the Firebase login in this tab. The
// private MessageChannel never posts credentials to the server or a URL.
async function redirectToStudio(username, password, remember, profile) {
  const iframe = document.createElement('iframe');
  iframe.hidden = true;
  iframe.referrerPolicy = 'no-referrer';
  iframe.src = new URL('studio-transfer.html', STUDIO_URL).href;
  const {port1,port2} = new MessageChannel();
  const fail = () => Object.assign(new Error(), {code:'studio/handoff'});
  function receive() {
    return new Promise((resolve,reject) => {
      const timeout = setTimeout(()=>reject(fail()),30000);
      port1.onmessage = ({data}) => {
        clearTimeout(timeout);
        if (data.error) reject(Object.assign(new Error(), {code:data.error}));
        else resolve(data);
      };
    });
  }
  try {
    const connected = receive();
    iframe.onload = () => iframe.contentWindow.postMessage('studio285.connect',new URL(STUDIO_URL).origin,[port2]);
    document.body.appendChild(iframe);
    if (!(await connected).connected) throw fail();
    port1.postMessage({username,password,profile});
    const {idToken} = await receive();
    if (!idToken) throw fail();
    const response = await fetch(new URL('api/studio/handoff', STUDIO_URL), {
      method: 'POST', credentials: 'include', redirect: 'error', cache: 'no-store',
      headers: { Authorization: 'Bearer ' + idToken, 'X-Studio-Remember': remember ? '1' : '0' },
      signal: AbortSignal.timeout(20000),
    });
    if (!response.ok) throw Error();
    const { code } = await response.json();
    if (typeof code !== 'string' || !/^[a-f0-9]{64}$/.test(code)) throw Error();
    port1.postMessage({code});
    if (!(await receive()).ready) throw fail();
    window.location.replace(STUDIO_URL + '#handoff=' + code);
  } catch (error) {
    port1.postMessage({cancel:true});
    throw error?.code ? error : fail();
  } finally {
    port1.close();
    iframe.remove();
  }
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
  let checkId = 0;

  function setStatus(status, message) {
    if (!statusEl) return;
    statusEl.textContent = message;
    statusEl.className = `username-status is-${status}`;
  }

  async function runUsernameCheck() {
    if (!usernameInput) return lastCheck;
    const id = ++checkId;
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
    if (id !== checkId || normalizeUsername(usernameInput.value) !== username) return {status:'stale'};
    lastCheck = result;
    setStatus(result.status, result.message);
    return result;
  }

  if (usernameInput) {
    usernameInput.addEventListener('input', () => {
      ++checkId;
      clearTimeout(debounceTimer);
      setStatus('idle', '');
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

    if (submitBtn.disabled) return;
    clearTimeout(debounceTimer);
    submitBtn.disabled = true;
    const check = await runUsernameCheck();
    submitBtn.disabled = false;
    if (check.status === 'stale') return;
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
      await redirectToStudio(username,password,true,{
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
      });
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

    if (submitBtn.disabled) return;
    if (!isValidUsername(rawUsername) || !password) {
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
      await redirectToStudio(rawUsername,password,Boolean(rememberInput?.checked));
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

// Enable submission only after Firebase and every event handler have loaded.
for (const form of [signupForm, loginForm, resetForm]) {
  if (form) form.querySelector('button[type="submit"]').disabled = false;
}


// Google uses the existing Firebase project and a first-party auth session on
// this domain. No provider token or credentials are placed into the URL.
const googleButton = document.getElementById('login-google');
if (googleButton) {
  googleButton.disabled = false;
  googleButton.addEventListener('click', async () => {
    const status = document.getElementById('login-google-status');
    googleButton.disabled = true;
    status.textContent = 'Google openen…';
    try {
      const provider = new GoogleAuthProvider();
      provider.setCustomParameters({prompt:'select_account'});
      await signInWithPopup(auth, provider);
      if (!document.getElementById('login-remember')?.checked) {
        try { await setPersistence(auth, browserSessionPersistence); } catch { /* sign-in already succeeded */ }
      }
      location.assign(new URL('account.html', location.href).href);
    } catch (error) {
      status.textContent = error?.code === 'auth/popup-blocked'
        ? 'Je browser blokkeerde het Google venster. Sta pop-ups toe en probeer opnieuw.'
        : error?.code === 'auth/popup-closed-by-user' ? 'Google aanmelden geannuleerd.' : 'Google aanmelden is niet gelukt. Probeer opnieuw.';
      googleButton.disabled = false;
    }
  });
}
