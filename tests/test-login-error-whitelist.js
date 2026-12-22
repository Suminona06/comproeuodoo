import assert from 'node:assert/strict';
import { describe, it } from 'node:test';

process.env.NODE_ENV = 'test';

const { APP_CONFIG } = await import('../config/constants.js');
const {
  authController,
  LOGIN_ERROR_MESSAGES,
  resolveLoginQueryError
} = await import('../controllers/admin/authController.js');
const { requireAuth } = await import('../middleware/authMiddleware.js');
const { default: userModel } = await import('../models/userModel.js');

function createMockRes() {
  return {
    statusCode: 200,
    locals: { csrfToken: 'test-csrf' },
    rendered: null,
    redirectedTo: null,
    jsonPayload: null,
    clearedCookies: [],
    status(code) { this.statusCode = code; return this; },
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
