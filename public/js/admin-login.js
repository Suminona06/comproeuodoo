const ALLOWED_SWAL_ICONS = new Set(['info', 'warning', 'error', 'success', 'question']);
const QUERY_CLEANUP_CODES = new Set(['session_expired', 'auth_required']);
const DEFAULT_SUBMIT_LABEL = 'Masuk';
const COOLDOWN_NOTE_TEXT = 'Tombol masuk akan aktif kembali otomatis setelah waktu tunggu selesai.';
const SWAL_CUSTOM_CLASSES = {
  popup: 'swal2-custom-popup',
  title: 'swal2-custom-title',
  htmlContainer: 'swal2-custom-html adm-swal-preline',
  confirmButton: 'adm-btn adm-btn-primary',
  actions: 'swal2-custom-actions'
};

function initLogoFallback() {
  const logoImg = document.querySelector('.brand-logo-header');
  if (!logoImg) return;
  logoImg.addEventListener('error', () => {
    logoImg.classList.add('is-hidden');
    const fallback = logoImg.nextElementSibling;
    if (fallback) fallback.classList.add('is-visible');
  });
}

function normalizeAlertIcon(rawIcon) {
  const icon = (rawIcon || '').trim();
  return ALLOWED_SWAL_ICONS.has(icon) ? icon : 'error';
}

function parseRetrySeconds(rawValue) {
  const parsed = Number.parseInt(rawValue || '0', 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

function readLoginAlertPayload(cardEl) {
  if (!cardEl) return null;
  const message = (cardEl.dataset.loginAlertMessage || '').trim();
  if (!message) return null;
  const title = (cardEl.dataset.loginAlertTitle || '').trim();
  return {
    code: (cardEl.dataset.loginAlertCode || '').trim(),
    title: title || 'Informasi Login',
    message,
    icon: normalizeAlertIcon(cardEl.dataset.loginAlertIcon),
    retryAfterSeconds: parseRetrySeconds(cardEl.dataset.loginAlertRetryAfter)
  };
}

function formatCountdown(totalSeconds) {
  const safeSeconds = Math.max(0, Math.ceil(totalSeconds));
  const minutes = Math.floor(safeSeconds / 60);
  const seconds = safeSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

function clearLoginErrorQuery(code) {
  if (!QUERY_CLEANUP_CODES.has(code)) return;
  if (!window.history || typeof window.history.replaceState !== 'function') return;
  const currentUrl = new URL(window.location.href);
  if (!currentUrl.searchParams.has('error')) return;
  currentUrl.searchParams.delete('error');
  const nextUrl = `${currentUrl.pathname}${currentUrl.search}${currentUrl.hash}`;
  window.history.replaceState(window.history.state, '', nextUrl);
}

function buildCooldownModalContent(message, initialSeconds) {
  const container = document.createElement('div');
  const msgEl = document.createElement('div');
  msgEl.textContent = message;
  const badgeEl = document.createElement('div');
  badgeEl.className = 'adm-login-cooldown-badge';
  badgeEl.setAttribute('role', 'timer');
  badgeEl.setAttribute('aria-live', 'off');
  badgeEl.textContent = formatCountdown(initialSeconds);
  const noteEl = document.createElement('div');
  noteEl.className = 'adm-login-cooldown-note';
  noteEl.textContent = COOLDOWN_NOTE_TEXT;
  container.append(msgEl, badgeEl, noteEl);
  return { container, badgeEl };
}

function ensureInlineCooldownNote(formEl) {
  if (!formEl) return null;
  let noteEl = formEl.querySelector('.adm-login-cooldown-note');
  if (!noteEl) {
    noteEl = document.createElement('div');
    noteEl.className = 'adm-login-cooldown-note';
    noteEl.textContent = COOLDOWN_NOTE_TEXT;
    formEl.appendChild(noteEl);
  }
  return noteEl;
}

function setSubmitCooldownState(submitBtn, labelSpan, originalLabel, remainingSeconds) {
  if (!submitBtn) return;
  const formatted = formatCountdown(remainingSeconds);
  const isLocked = remainingSeconds > 0;
  submitBtn.disabled = isLocked;
  submitBtn.setAttribute('aria-disabled', String(isLocked));
  if (labelSpan) {
    labelSpan.textContent = isLocked ? `Tunggu ${formatted}` : originalLabel;
  }
}

function startLoginCooldown(seconds, badgeEl) {
  const formEl = document.querySelector('.adm-login-card form');
  const submitBtn = document.querySelector('.adm-login-btn-submit');
  const labelSpan = submitBtn ? submitBtn.querySelector('span') : null;
  const originalLabel = labelSpan ? labelSpan.textContent.trim() || DEFAULT_SUBMIT_LABEL : DEFAULT_SUBMIT_LABEL;
  const noteEl = ensureInlineCooldownNote(formEl);
  const deadlineMs = Date.now() + (seconds * 1000);
  let timerId = null;

  const blockSubmit = (event) => {
    event.preventDefault();
    event.stopImmediatePropagation();
  };

  if (formEl) formEl.addEventListener('submit', blockSubmit, true);

  const stopCooldown = () => {
    if (timerId !== null) {
      window.clearInterval(timerId);
      timerId = null;
    }
    if (formEl) formEl.removeEventListener('submit', blockSubmit, true);
    if (noteEl) noteEl.remove();
    setSubmitCooldownState(submitBtn, labelSpan, originalLabel, 0);
  };

  const tick = () => {
    const remaining = Math.max(0, Math.ceil((deadlineMs - Date.now()) / 1000));
    if (badgeEl) badgeEl.textContent = formatCountdown(remaining);
    setSubmitCooldownState(submitBtn, labelSpan, originalLabel, remaining);
    if (remaining <= 0) stopCooldown();
  };

  tick();
  timerId = window.setInterval(tick, 1000);
  window.addEventListener('pagehide', () => {
    if (timerId !== null) {
      window.clearInterval(timerId);
      timerId = null;
    }
  }, { once: true });
}

function showLoginAlertModal(alertPayload, cooldownContent) {
  if (typeof Swal === 'undefined' || typeof Swal.fire !== 'function') return;
  const options = {
    titleText: alertPayload.title,
    icon: alertPayload.icon,
    confirmButtonText: 'Mengerti',
    allowEscapeKey: true,
    buttonsStyling: false,
    customClass: SWAL_CUSTOM_CLASSES
  };
  if (cooldownContent) {
    options.html = cooldownContent.container;
  } else {
    options.text = alertPayload.message;
  }
  Swal.fire(options);
}

function initLoginAlert() {
  const cardEl = document.querySelector('.adm-login-card');
  const alertPayload = readLoginAlertPayload(cardEl);
  if (!alertPayload) return;

  const isCooldown = alertPayload.code === 'rate_limited' && alertPayload.retryAfterSeconds > 0;
  const cooldownContent = isCooldown
    ? buildCooldownModalContent(alertPayload.message, alertPayload.retryAfterSeconds)
    : null;

  if (isCooldown) startLoginCooldown(alertPayload.retryAfterSeconds, cooldownContent.badgeEl);
  showLoginAlertModal(alertPayload, cooldownContent);
  clearLoginErrorQuery(alertPayload.code);
}

document.addEventListener('DOMContentLoaded', () => {
  initLogoFallback();
  initLoginAlert();
});

