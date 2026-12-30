import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

process.env.NODE_ENV = 'test';

const { APP_CONFIG } = await import('../config/constants.js');
const {
  authController,
  LOGIN_ERROR_MESSAGES,
  LOGIN_ALERT_META,
  buildLoginAlert,
  resolveLoginQueryError,
  resolveLoginQueryAlert
} = await import('../controllers/admin/authController.js');
const { requireAuth } = await import('../middleware/authMiddleware.js');
const {
  handleLoginRateLimit,
  resolveRetryAfterSeconds
} = await import('../middleware/rateLimiter.js');
const { default: userModel } = await import('../models/userModel.js');

function createMockRes() {
  return {
    statusCode: 200,
    locals: { csrfToken: 'test-csrf' },
    headers: {},
    rendered: null,
    redirectedTo: null,
    jsonPayload: null,
    clearedCookies: [],
    status(code) { this.statusCode = code; return this; },
    set(key, val) { this.headers[String(key).toLowerCase()] = String(val); return this; },
    setHeader(key, val) { this.headers[String(key).toLowerCase()] = String(val); return this; },
    render(view, data) { this.rendered = { view, data }; return this; },
    redirect(url) { this.redirectedTo = url; return this; },
    json(payload) { this.jsonPayload = payload; return this; },
    clearCookie(name, opts) { this.clearedCookies.push({ name, opts }); return this; }
  };
}

describe('Login Error Whitelist & requireAuth Redirect (T-651)', () => {
  it('resolveLoginQueryError maps valid whitelisted codes only', () => {
    assert.equal(Object.isFrozen(LOGIN_ERROR_MESSAGES), true);
    assert.equal(
      resolveLoginQueryError('session_expired'),
      'Sesi Anda telah berakhir. Silakan masuk kembali.'
    );
    assert.equal(
      resolveLoginQueryError('auth_required'),
      'Silakan masuk terlebih dahulu untuk mengakses halaman tersebut.'
    );
  });

  it('resolveLoginQueryError rejects free text, phishing, arrays, objects, and prototype keys', () => {
    const rejected = [
      undefined,
      null,
      '',
      123,
      'Akun Anda diblokir, klik link ini untuk verifikasi',
      '<script>alert(1)</script>',
      ['session_expired'],
      { toString: () => 'session_expired' },
      'toString',
      'constructor',
      '__proto__',
      'hasOwnProperty',
      'valueOf'
    ];
    for (const input of rejected) {
      assert.equal(resolveLoginQueryError(input), null, `Expected null for ${String(input)}`);
    }
  });

  it('authController.loginView never forwards raw req.query.error to the view', () => {
    const resValid = createMockRes();
    authController.loginView({ query: { error: 'session_expired' } }, resValid);
    assert.equal(resValid.rendered.view, 'admin/login');
    assert.equal(resValid.rendered.data.error, LOGIN_ERROR_MESSAGES.session_expired);

    const resAuth = createMockRes();
    authController.loginView({ query: { error: 'auth_required' } }, resAuth);
    assert.equal(resAuth.rendered.data.error, LOGIN_ERROR_MESSAGES.auth_required);

    const resSpoof = createMockRes();
    authController.loginView({ query: { error: 'Hubungi admin di phishing.example' } }, resSpoof);
    assert.equal(resSpoof.rendered.data.error, null);

    const resProto = createMockRes();
    authController.loginView({ query: { error: '__proto__' } }, resProto);
    assert.equal(resProto.rendered.data.error, null);

    const resArr = createMockRes();
    authController.loginView({ query: { error: ['session_expired'] } }, resArr);
    assert.equal(resArr.rendered.data.error, null);

    const resAuthed = createMockRes();
    authController.loginView({ user: { id: 1 }, query: { error: 'session_expired' } }, resAuthed);
    assert.equal(resAuthed.redirectedTo, '/admin/dashboard');
  });

  it('requireAuth redirects plainly when visitor never carried a session cookie', async () => {
    const cases = [
      { cookies: {}, headers: {} },
      { cookies: { euodoo_lang: 'id' }, headers: { cookie: 'euodoo_lang=id' } },
      { cookies: {}, headers: { cookie: `fake_${APP_CONFIG.SESSION_COOKIE_NAME}=abc` } },
      { cookies: {}, headers: { cookie: `${APP_CONFIG.SESSION_COOKIE_NAME}=` } }
    ];
    for (const reqCase of cases) {
      const res = createMockRes();
      await requireAuth(reqCase, res, () => {
        throw new Error('next() must not be called');
      });
      assert.equal(res.redirectedTo, '/admin/login');
      assert.equal(res.clearedCookies.length, 0);
    }
  });

  it('requireAuth clears stale cookie and redirects with ?error=session_expired when stale session cookie exists', async () => {
    const resCookieObj = createMockRes();
    await requireAuth(
      { cookies: { [APP_CONFIG.SESSION_COOKIE_NAME]: 'stale-sid' }, headers: {} },
      resCookieObj,
      () => { throw new Error('next() must not be called'); }
    );
    assert.equal(resCookieObj.clearedCookies.length, 1);
    assert.equal(resCookieObj.clearedCookies[0].name, APP_CONFIG.SESSION_COOKIE_NAME);
    assert.equal(resCookieObj.redirectedTo, '/admin/login?error=session_expired');

    const resHeader = createMockRes();
    await requireAuth(
      { headers: { cookie: `euodoo_lang=en; ${APP_CONFIG.SESSION_COOKIE_NAME}=stale-sid-2` } },
      resHeader,
      () => { throw new Error('next() must not be called'); }
    );
    assert.equal(resHeader.clearedCookies.length, 1);
    assert.equal(resHeader.clearedCookies[0].name, APP_CONFIG.SESSION_COOKIE_NAME);
    assert.equal(resHeader.redirectedTo, '/admin/login?error=session_expired');
  });

  it('requireAuth clears session and redirects with ?error=session_expired when user no longer exists', async () => {
    const origFindById = userModel.findById;
    userModel.findById = async () => null;
    let destroyed = false;
    const req = {
      session: {
        userId: 999,
        destroy(cb) {
          destroyed = true;
          cb(null);
        }
      },
      headers: {}
    };
    const res = createMockRes();
    try {
      await requireAuth(req, res, () => { throw new Error('next() must not be called'); });
    } finally {
      userModel.findById = origFindById;
    }
    assert.equal(destroyed, true);
    assert.equal(res.clearedCookies.length, 1);
    assert.equal(res.clearedCookies[0].name, APP_CONFIG.SESSION_COOKIE_NAME);
    assert.equal(res.redirectedTo, '/admin/login?error=session_expired');
  });

  it('requireAuth preserves HTTP 401 JSON contract on expired session', async () => {
    const res = createMockRes();
    await requireAuth(
      {
        cookies: { [APP_CONFIG.SESSION_COOKIE_NAME]: 'stale-sid' },
        headers: { accept: 'application/json' }
      },
      res,
      () => { throw new Error('next() must not be called'); }
    );
    assert.equal(res.statusCode, 401);
    assert.deepEqual(res.jsonPayload, {
      success: false,
      error: 'Sesi kedaluwarsa. Silakan login kembali.'
    });
  });
});

describe('Login Alert Metadata & Rate Limit 429 Handler (T-678)', () => {
  it('resolveLoginQueryAlert only emits metadata for whitelisted query codes', () => {
    assert.equal(Object.isFrozen(LOGIN_ALERT_META), true);
    assert.deepEqual(resolveLoginQueryAlert('session_expired'), {
      code: 'session_expired',
      title: 'Sesi Berakhir',
      icon: 'info',
      retryAfterSeconds: 0
    });
    assert.deepEqual(resolveLoginQueryAlert('auth_required'), {
      code: 'auth_required',
      title: 'Akses Memerlukan Login',
      icon: 'info',
      retryAfterSeconds: 0
    });

    const rejected = [
      undefined,
      null,
      'invalid_credentials',
      'validation_error',
      'server_error',
      'rate_limited',
      'Teks bebas phishing',
      ['session_expired'],
      '__proto__'
    ];
    for (const input of rejected) {
      assert.equal(resolveLoginQueryAlert(input), null, `Expected null loginAlert for ${String(input)}`);
    }

    const resValid = createMockRes();
    authController.loginView({ query: { error: 'session_expired' } }, resValid);
    assert.deepEqual(resValid.rendered.data.loginAlert, buildLoginAlert('session_expired'));

    const resSpoof = createMockRes();
    authController.loginView({ query: { error: 'server_error' } }, resSpoof);
    assert.equal(resSpoof.rendered.data.error, null);
    assert.equal(resSpoof.rendered.data.loginAlert, null);
  });

  it('authController.login emits validation_error metadata with HTTP 400', async () => {
    const res = createMockRes();
    await authController.login({ body: { email: '', password: '' } }, res);
    assert.equal(res.statusCode, 400);
    assert.deepEqual(res.rendered.data.loginAlert, {
      code: 'validation_error',
      title: 'Input Login Belum Valid',
      icon: 'warning',
      retryAfterSeconds: 0
    });
  });

  it('authController.login emits identical anti-enumeration error and loginAlert for locked and unauthorized accounts', async () => {
    const origFindByEmail = userModel.findByEmail;
    const origIsAccountLocked = userModel.isAccountLocked;
    try {
      userModel.findByEmail = async () => null;
      const resUnauthorized = createMockRes();
      await authController.login({ body: { email: 'missing@example.com', password: 'wrong-password' } }, resUnauthorized);

      userModel.findByEmail = async () => ({
        id: 42,
        email: 'locked@example.com',
        password_hash: '$2a$12$Y2vjbeh1x.pweS4RrHinRu9A3LdL9cpzgt4YGeMlBQH2QPbRLEqc2',
        locked_until: new Date(Date.now() + 10 * 60 * 1000),
        failed_attempts: 5
      });
      userModel.isAccountLocked = () => true;
      const resLocked = createMockRes();
      await authController.login({ body: { email: 'locked@example.com', password: 'wrong-password' } }, resLocked);

      assert.equal(resUnauthorized.statusCode, 401);
      assert.equal(resLocked.statusCode, 401);
      assert.equal(resLocked.rendered.data.error, resUnauthorized.rendered.data.error);
      assert.deepEqual(resLocked.rendered.data.loginAlert, resUnauthorized.rendered.data.loginAlert);
      assert.deepEqual(resLocked.rendered.data.loginAlert, {
        code: 'invalid_credentials',
        title: 'Login Gagal',
        icon: 'error',
        retryAfterSeconds: 0
      });
      assert.equal('remainingMinutes' in resLocked.rendered.data, false);
      assert.equal('attemptsLeft' in resLocked.rendered.data, false);
      assert.equal('remainingMinutes' in resLocked.rendered.data.loginAlert, false);
      assert.equal('attemptsLeft' in resLocked.rendered.data.loginAlert, false);
    } finally {
      userModel.findByEmail = origFindByEmail;
      userModel.isAccountLocked = origIsAccountLocked;
    }
  });

  it('authController.login emits server_error metadata with HTTP 500 on unexpected failure', async () => {
    const origFindByEmail = userModel.findByEmail;
    try {
      userModel.findByEmail = async () => {
        throw new Error('Simulated DB error');
      };
      const res = createMockRes();
      await authController.login({ body: { email: 'admin@example.com', password: 'valid-password' } }, res);
      assert.equal(res.statusCode, 500);
      assert.deepEqual(res.rendered.data.loginAlert, {
        code: 'server_error',
        title: 'Gangguan Sistem Autentikasi',
        icon: 'error',
        retryAfterSeconds: 0
      });
    } finally {
      userModel.findByEmail = origFindByEmail;
    }
  });

  it('resolveRetryAfterSeconds and handleLoginRateLimit compute Retry-After and render rate_limited loginAlert', () => {
    const nowMs = Date.UTC(2026, 11, 30, 8, 0, 0);
    assert.equal(resolveRetryAfterSeconds(new Date(nowMs + 125_200), 900, nowMs), 126);
    assert.equal(resolveRetryAfterSeconds(new Date(nowMs - 5_000), 900, nowMs), 1);
    assert.equal(resolveRetryAfterSeconds(undefined, 900, nowMs), 900);
    assert.equal(resolveRetryAfterSeconds('not-a-date', 900, nowMs), 900);

    const resWithReset = createMockRes();
    const futureReset = new Date(Date.now() + 90_000);
    handleLoginRateLimit({ rateLimit: { resetTime: futureReset } }, resWithReset);
    assert.equal(resWithReset.statusCode, 429);
    assert.equal(resWithReset.rendered.view, 'admin/login');
    const retrySec = Number(resWithReset.headers['retry-after']);
    assert.equal(Number.isInteger(retrySec), true);
    assert.ok(retrySec >= 88 && retrySec <= 91, `Expected retry-after ~90s, got ${retrySec}`);
    assert.deepEqual(resWithReset.rendered.data.loginAlert, {
      code: 'rate_limited',
      title: 'Terlalu Banyak Percobaan Login',
      icon: 'warning',
      retryAfterSeconds: retrySec
    });
    assert.equal(resWithReset.rendered.data.csrfToken, 'test-csrf');

    const resFallback = createMockRes();
    handleLoginRateLimit({}, resFallback);
    assert.equal(resFallback.statusCode, 429);
    assert.equal(resFallback.headers['retry-after'], '900');
    assert.equal(resFallback.rendered.data.loginAlert.retryAfterSeconds, 900);
  });
});
