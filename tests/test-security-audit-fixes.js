import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { spawnSync } from 'node:child_process';
import express from 'express';
import ejs from 'ejs';
import sharp from 'sharp';

if (!process.env.NODE_ENV) {
  process.env.NODE_ENV = 'test';
}

const { default: app } = await import('../app.js');
const { pool } = await import('../config/database.js');
const { closeSessionStore } = await import('../config/session.js');
const secretsModule = await import('../config/secrets.js');
const { validateProductionSecrets } = secretsModule;
const authServiceModule = await import('../services/authService.js');
const { default: storage } = await import('../config/storage.js');
const { default: sanitizer } = await import('../utils/sanitizer.js');
const { verifyTurnstileToken } = await import('../utils/turnstileVerifier.js');
const { seoMiddleware } = await import('../middleware/seoMiddleware.js');
const {
  processAndSaveImage,
  saveSettingUpload,
  saveVideoFile,
  saveDocumentFile,
  uploadMedia,
  uploadLargeMedia,
  validateMagicBytes
} = await import('../middleware/uploadMiddleware.js');

after(async () => {
  await closeSessionStore();
  await pool.end();
});

const ROOT_DIR = process.cwd();
const DUMMY_TURNSTILE_SECRET = '1x0000000000000000000000000000000AA';
const XSS_PAYLOAD = '</script><img src=x onerror=alert(1)>';

function startTempServer(handler) {
  return new Promise((resolve) => {
    const server = http.createServer(handler);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

function closeServer(server) {
  server.closeAllConnections?.();
  return new Promise((resolve) => server.close(resolve));
}

function runInlineNode(code, envOverrides = {}) {
  const childEnv = { ...process.env, ...envOverrides };
  return spawnSync(process.execPath, ['--input-type=module', '-e', code], {
    cwd: ROOT_DIR,
    env: childEnv,
    encoding: 'utf8',
    timeout: 25000
  });
}

function extractScriptBlock(relPath, scriptId) {
  const html = fs.readFileSync(path.join(ROOT_DIR, relPath), 'utf8');
  const pattern = new RegExp(`<script\\s+type="application\\/json"\\s+id="${scriptId}">[\\s\\S]*?<\\/script>`);
  const match = html.match(pattern);
  assert.ok(match, `Missing #${scriptId} block in ${relPath}`);
  return match[0];
}

test('1. Rate limiters ignore spoofed x-test-bypass-rate-limit outside NODE_ENV=test', () => {
  const probeScript = `
    import http from 'node:http';
    import express from 'express';
    import { loginLimiter, leadLimiter } from './middleware/rateLimiter.js';
    const mini = express();
    mini.post('/login', loginLimiter, (_req, res) => res.status(200).json({ ok: true }));
    mini.post('/lead', leadLimiter, (_req, res) => res.status(200).json({ ok: true }));
    const srv = http.createServer(mini);
    srv.listen(0, '127.0.0.1', async () => {
      const base = 'http://127.0.0.1:' + srv.address().port;
      const h = { 'x-test-bypass-rate-limit': 'true' };
      const loginStatuses = [];
      for (let i = 0; i < 6; i += 1) {
        const r = await fetch(base + '/login', { method: 'POST', headers: h });
        loginStatuses.push(r.status);
      }
      const leadStatuses = [];
      for (let i = 0; i < 4; i += 1) {
        const r = await fetch(base + '/lead', { method: 'POST', headers: h, redirect: 'manual' });
        leadStatuses.push(r.status);
      }
      srv.closeAllConnections?.();
      srv.close();
      console.log(JSON.stringify({ loginStatuses, leadStatuses }));
      process.exit(0);
    });
  `;

  const devRun = runInlineNode(probeScript, { NODE_ENV: 'development' });
  assert.equal(devRun.status, 0, devRun.stderr);
  const devRes = JSON.parse(devRun.stdout.trim());
  assert.equal(devRes.loginStatuses[5], 429, `Expected 6th login throttled to 429, got ${devRes.loginStatuses}`);
  assert.equal(devRes.leadStatuses[3], 302, `Expected 4th lead throttled to 302, got ${devRes.leadStatuses}`);

  const testRun = runInlineNode(probeScript, { NODE_ENV: 'test' });
  assert.equal(testRun.status, 0, testRun.stderr);
  const testRes = JSON.parse(testRun.stdout.trim());
  assert.equal(testRes.loginStatuses[5], 200, 'NODE_ENV=test should remain exempt from throttling');
});

test('2. Safe JSON serializer prevents stored script breakout across admin, about, and JSON-LD', () => {
  assert.equal(typeof sanitizer.safeJsonForHtml, 'function', 'safeJsonForHtml must be exported');
  const encoded = sanitizer.safeJsonForHtml({ name: XSS_PAYLOAD, extra: 'a & b > c' });
  assert.equal(encoded.includes('<'), false);
  assert.equal(encoded.includes('>'), false);
  assert.equal(encoded.includes('&'), false);
  assert.deepEqual(JSON.parse(encoded), { name: XSS_PAYLOAD, extra: 'a & b > c' });

  const templates = [
    ['views/admin/inquiries/index.ejs', 'inquiriesDataJson'],
    ['views/admin/dashboard.ejs', 'dashboardInquiriesJson'],
    ['views/partials/about/gallery-bento.ejs', 'bentoGalleryData']
  ];
  const locals = {
    inquiries: [{ id: 1, name: XSS_PAYLOAD, message: XSS_PAYLOAD }],
    recentInquiries: [{ id: 1, company_name: XSS_PAYLOAD }],
    gallerySlides: [{ image_url: '/a.webp', category_id: XSS_PAYLOAD, title_id: XSS_PAYLOAD }],
    galleryJsonData: [{ image_url: '/a.webp', category: XSS_PAYLOAD, title: XSS_PAYLOAD }],
    currentLang: 'id',
    lang: 'id',
    safeJson: sanitizer.safeJsonForHtml,
    serializeJson: sanitizer.safeJsonForHtml
  };

  for (const [relPath, scriptId] of templates) {
    const block = extractScriptBlock(relPath, scriptId);
    const rendered = ejs.render(block, locals);
    assert.equal(rendered.includes('<img'), false, `Raw HTML breakout in ${relPath}`);
    assert.equal(rendered.split('</script>').length - 1, 1, `Closing script breakout in ${relPath}`);
  }

  const req = {
    path: '/contact',
    originalUrl: '/contact',
    headers: {},
    protocol: 'http',
    get: () => '127.0.0.1:3000',
    settings: { site_name: XSS_PAYLOAD }
  };
  const res = { locals: { settings: { site_name: XSS_PAYLOAD }, currentLang: 'id' } };
  seoMiddleware(req, res, () => {});
  res.locals.seo.addSchema({ '@type': 'Organization', name: XSS_PAYLOAD });
  const ldHtml = res.locals.seo.renderJsonLd();
  assert.equal(ldHtml.includes('<img'), false, 'JSON-LD output must escape < chars');
});

async function assertRejectsWithoutArtifact(fn) {
  let resolved = null;
  let caughtErr = null;
  try {
    resolved = await fn();
  } catch (err) {
    caughtErr = err;
  }
  const savedUrl = typeof resolved === 'string' ? resolved : resolved?.url || null;
  if (savedUrl && savedUrl.startsWith('/uploads/')) {
    const abs = path.join(ROOT_DIR, 'public', savedUrl);
    if (fs.existsSync(abs)) fs.unlinkSync(abs);
  }
  assert.ok(caughtErr, 'Expected SVG upload operation to reject');
}

test('3. Raw SVG uploads are rejected and existing /uploads/*.svg are sandboxed', async () => {
  const svgBuf = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"></svg>');
  await assertRejectsWithoutArtifact(() => processAndSaveImage(svgBuf, 'media', 'evil.svg', 'image/svg+xml'));
  await assertRejectsWithoutArtifact(() => processAndSaveImage(svgBuf, 'media', 'spoof.svg', 'image/png'));
  await assertRejectsWithoutArtifact(() => saveSettingUpload({ originalname: 'logo.svg', mimetype: 'image/svg+xml', buffer: svgBuf }, 'logo'));
  await assertRejectsWithoutArtifact(() => saveSettingUpload({ originalname: 'logo.svg', mimetype: 'image/png', buffer: svgBuf }, 'logo'));

  const mini = express();
  mini.post('/up', (req, res) => {
    uploadMedia.single('file')(req, res, (err) => {
      res.status(err ? 400 : 200).json({ rejected: Boolean(err) });
    });
  });
  const { server: upSrv, baseUrl: upUrl } = await startTempServer(mini);
  try {
    for (const mime of ['image/svg+xml', 'image/png']) {
      const form = new FormData();
      form.append('file', new Blob([svgBuf], { type: mime }), 'xss.svg');
      const r = await fetch(`${upUrl}/up`, { method: 'POST', body: form });
      const body = await r.json();
      assert.equal(r.status, 400, `Multer accepted .svg with MIME ${mime}`);
      assert.equal(body.rejected, true);
    }
  } finally {
    await closeServer(upSrv);
  }

  const uploadsDir = path.join(ROOT_DIR, 'public', 'uploads');
  fs.mkdirSync(uploadsDir, { recursive: true });
  const tempSvgPath = path.join(uploadsDir, '__tdd_security_svg_probe.svg');
  fs.writeFileSync(tempSvgPath, '<svg xmlns="http://www.w3.org/2000/svg"></svg>');
  const { server: appSrv, baseUrl: appUrl } = await startTempServer(app);
  try {
    const res = await fetch(`${appUrl}/uploads/__tdd_security_svg_probe.svg`);
    assert.equal(res.status, 200);
    assert.match(res.headers.get('content-security-policy') || '', /sandbox/i);
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.match(res.headers.get('content-disposition') || '', /attachment/i);
  } finally {
    await closeServer(appSrv);
    if (fs.existsSync(tempSvgPath)) fs.unlinkSync(tempSvgPath);
  }
});

test('4. Turnstile verifier fails closed on missing/dummy secret in production and network errors', async () => {
  const prevEnv = process.env.NODE_ENV;
  const prevSecret = process.env.TURNSTILE_SECRET_KEY;
  const prevFetch = globalThis.fetch;

  try {
    process.env.NODE_ENV = 'production';
    delete process.env.TURNSTILE_SECRET_KEY;
    const prodMissing = await verifyTurnstileToken('any-token', '127.0.0.1');
    assert.equal(prodMissing.success, false, 'Production missing secret must fail closed');

    process.env.TURNSTILE_SECRET_KEY = DUMMY_TURNSTILE_SECRET;
    const prodDummy = await verifyTurnstileToken('XXXX.DUMMY.TOKEN.XXXX', '127.0.0.1');
    assert.equal(prodDummy.success, false, 'Production dummy secret must fail closed');

    process.env.NODE_ENV = 'development';
    delete process.env.TURNSTILE_SECRET_KEY;
    const devMissing = await verifyTurnstileToken('any-token', '127.0.0.1');
    assert.equal(devMissing.success, false, 'Missing secret in non-test must fail closed');

    process.env.TURNSTILE_SECRET_KEY = DUMMY_TURNSTILE_SECRET;
    globalThis.fetch = async () => { throw new Error('ECONNRESET'); };
    const devNetErr = await verifyTurnstileToken('real-looking-token', '127.0.0.1');
    assert.equal(devNetErr.success, false, 'Non-test network error must fail closed');

    process.env.NODE_ENV = 'test';
    const testDummy = await verifyTurnstileToken('XXXX.DUMMY.TOKEN.XXXX', '127.0.0.1');
    assert.equal(testDummy.success, true, 'NODE_ENV=test dummy token must continue passing');
  } finally {
    globalThis.fetch = prevFetch;
    if (prevEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = prevEnv;
    if (prevSecret === undefined) delete process.env.TURNSTILE_SECRET_KEY;
    else process.env.TURNSTILE_SECRET_KEY = prevSecret;
  }
});

test('5. Hardcoded dev secret fallbacks removed, legacy JWT exports gone, and production boot enforces COOKIE_SECRET/SESSION_SECRET/TRUST_PROXY', () => {
  for (const rel of ['app.js', 'middleware/authMiddleware.js', 'controllers/admin/authController.js']) {
    const content = fs.readFileSync(path.join(ROOT_DIR, rel), 'utf8');
    assert.equal(content.includes('euodoo_jwt_secret_dev'), false, `${rel} retains hardcoded JWT fallback`);
    assert.equal(content.includes('euodoo_cookie_secret_dev'), false, `${rel} retains hardcoded cookie fallback`);
  }

  assert.equal('getJwtSecret' in secretsModule, false, 'config/secrets.js must not export getJwtSecret');
  assert.equal('signAdminSessionToken' in authServiceModule, false, 'services/authService.js must not export signAdminSessionToken');
  assert.equal('buildSessionCookieOptions' in authServiceModule, false, 'services/authService.js must not export buildSessionCookieOptions');
  assert.equal('signAdminSessionToken' in authServiceModule.default, false, 'authService default export must not include signAdminSessionToken');
  assert.equal('buildSessionCookieOptions' in authServiceModule.default, false, 'authService default export must not include buildSessionCookieOptions');

  const strongB = 'euodoo_prod_cookie_secret_1a2b3c4d5e6f708192a3b4c5d6e7f8';
  const strongC = 'euodoo_prod_session_secret_5f4e3d2c1b0a9876543210fedcba';
  const bootCode = "import './app.js';";

  const shortCookie = runInlineNode(bootCode, {
    NODE_ENV: 'production',
    COOKIE_SECRET: 'too_short',
    TRUST_PROXY: '1'
  });
  assert.notEqual(shortCookie.status, 0, 'Production boot must fail on weak COOKIE_SECRET');

  const emptyCookie = runInlineNode(bootCode, {
    NODE_ENV: 'production',
    COOKIE_SECRET: '',
    TRUST_PROXY: '1'
  });
  assert.notEqual(emptyCookie.status, 0, 'Production boot must fail on empty COOKIE_SECRET');

  const weakSessionValues = ['test123', '   ', 'super_secret_cookie_key_change_in_production'];
  for (const badSession of weakSessionValues) {
    assert.throws(
      () => validateProductionSecrets({
        NODE_ENV: 'production',
        COOKIE_SECRET: strongB,
        SESSION_SECRET: badSession
      }),
      /SESSION_SECRET/,
      `validateProductionSecrets must reject SESSION_SECRET="${badSession}"`
    );
    const badSessionBoot = runInlineNode(bootCode, {
      NODE_ENV: 'production',
      COOKIE_SECRET: strongB,
      SESSION_SECRET: badSession,
      TRUST_PROXY: '1'
    });
    assert.notEqual(badSessionBoot.status, 0, `Production boot must fail on SESSION_SECRET="${badSession}"`);
    assert.match(badSessionBoot.stderr, /SESSION_SECRET/);
  }

  for (const badProxy of ['', '9', 'abc']) {
    const badProxyBoot = runInlineNode(bootCode, {
      NODE_ENV: 'production',
      COOKIE_SECRET: strongB,
      TRUST_PROXY: badProxy
    });
    assert.notEqual(badProxyBoot.status, 0, `Production boot must fail on TRUST_PROXY="${badProxy}"`);
    assert.match(badProxyBoot.stderr, /TRUST_PROXY/);
  }

  assert.throws(() => validateProductionSecrets({ NODE_ENV: 'production' }), /COOKIE_SECRET/);
  assert.doesNotThrow(
    () => validateProductionSecrets({ NODE_ENV: 'production', COOKIE_SECRET: strongB }),
    'validateProductionSecrets must succeed in production without JWT_SECRET'
  );

  const validProdCode = "import './app.js'; import { closeSessionStore } from './config/session.js'; import { pool } from './config/database.js'; await closeSessionStore(); await pool.end(); process.exit(0);";
  const validProd = runInlineNode(validProdCode, {
    NODE_ENV: 'production',
    JWT_SECRET: '',
    COOKIE_SECRET: strongB,
    SESSION_SECRET: '',
    TRUST_PROXY: '1'
  });
  assert.equal(validProd.status, 0, `Production boot failed without JWT_SECRET and empty SESSION_SECRET fallback: ${validProd.stderr}`);

  const validProdWithSession = runInlineNode(validProdCode, {
    NODE_ENV: 'production',
    JWT_SECRET: '',
    COOKIE_SECRET: strongB,
    SESSION_SECRET: strongC,
    TRUST_PROXY: '1'
  });
  assert.equal(validProdWithSession.status, 0, `Production boot failed without JWT_SECRET and strong SESSION_SECRET: ${validProdWithSession.stderr}`);
});

test('6. Open redirect via Referrer header on /lang/:code is blocked', async () => {
  const { server, baseUrl } = await startTempServer(app);
  const { port } = server.address();
  try {
    const blockedRefs = ['https://evil.example/phish', '//evil.example/phish', '/\\evil.example', 'javascript:alert(1)'];
    for (const ref of blockedRefs) {
      const resEn = await fetch(`${baseUrl}/lang/en`, { redirect: 'manual', headers: { Referrer: ref } });
      assert.equal(resEn.status, 302);
      assert.equal(resEn.headers.get('location'), '/en', `Ref '${ref}' on /lang/en must fallback to '/en'`);

      const resId = await fetch(`${baseUrl}/lang/id`, { redirect: 'manual', headers: { Referrer: ref } });
      assert.equal(resId.status, 302);
      assert.equal(resId.headers.get('location'), '/', `Ref '${ref}' on /lang/id must fallback to '/'`);
    }

    const sameOrigin = await fetch(`${baseUrl}/lang/en`, {
      redirect: 'manual',
      headers: { Referrer: `http://127.0.0.1:${port}/products?page=2` }
    });
    assert.equal(sameOrigin.status, 302);
    assert.equal(sameOrigin.headers.get('location'), '/en/products?page=2');

    const localRel = await fetch(`${baseUrl}/lang/id`, { redirect: 'manual', headers: { Referrer: '/news?type=pers' } });
    assert.equal(localRel.status, 302);
    assert.equal(localRel.headers.get('location'), '/news?type=pers');

    const staleLangRef = await fetch(`${baseUrl}/lang/en`, { redirect: 'manual', headers: { Referrer: '/products?lang=id&page=2' } });
    assert.equal(staleLangRef.status, 302);
    assert.equal(staleLangRef.headers.get('location'), '/en/products?page=2');
    assert.equal(staleLangRef.headers.get('cache-control'), 'no-store');
  } finally {
    await closeServer(server);
  }
});

test('7. Admin enforces no-store headers while public HTML uses private no-cache with Vary: Cookie and static keeps max-age', async () => {
  const { server, baseUrl } = await startTempServer(app);
  try {
    const adminRes = await fetch(`${baseUrl}/admin/login`);
    assert.equal(adminRes.status, 200);
    assert.equal(adminRes.headers.get('cache-control'), 'no-store, no-cache, must-revalidate, private');
    assert.equal(adminRes.headers.get('pragma'), 'no-cache');
    assert.equal(adminRes.headers.get('expires'), '0');

    const pubRes = await fetch(`${baseUrl}/contact`);
    assert.equal(pubRes.status, 200);
    assert.equal(pubRes.headers.get('cache-control'), 'private, no-cache, must-revalidate');
    assert.ok((pubRes.headers.get('vary') || '').toLowerCase().includes('cookie'));

    const staticRes = await fetch(`${baseUrl}/css/tokens.css`);
    assert.equal(staticRes.status, 200);
    assert.ok((staticRes.headers.get('cache-control') || '').includes('public, max-age=86400'));

    const robotsRes = await fetch(`${baseUrl}/robots.txt`);
    assert.equal(robotsRes.status, 200);
    assert.equal(robotsRes.headers.get('cache-control'), 'public, max-age=86400');
  } finally {
    await closeServer(server);
  }
});

test('8. Fake magic bytes rejected for MP4, WebM, PDF, PNG, and ICO with temp cleanup and PNG re-encoding', async () => {
  const spoofPayloads = [
    ['text', Buffer.from('plain text masquerading as binary upload')],
    ['html', Buffer.from('<!doctype html><script>alert(1)</script>')],
    ['elf', Buffer.from([0x7f, 0x45, 0x4c, 0x46, 0x02, 0x01, 0x01, 0x00, 0x00, 0x00, 0x00, 0x00])]
  ];

  for (const [label, buf] of spoofPayloads) {
    await assertRejectsWithoutArtifact(() => saveVideoFile(buf, `fake-${label}.mp4`, 'media', 'video/mp4'));
    await assertRejectsWithoutArtifact(() => saveVideoFile(buf, `fake-${label}.webm`, 'media', 'video/webm'));
    await assertRejectsWithoutArtifact(() => saveDocumentFile(buf, `fake-${label}.pdf`, 'media'));
    await assertRejectsWithoutArtifact(() => saveSettingUpload({ originalname: `fake-${label}.png`, mimetype: 'image/png', buffer: buf }, 'logo'));
    await assertRejectsWithoutArtifact(() => saveSettingUpload({ originalname: `fake-${label}.ico`, mimetype: 'image/x-icon', buffer: buf }, 'favicon'));

    const tmpVideo = path.join(os.tmpdir(), `t589-spoof-${label}-${Date.now()}.mp4`);
    fs.writeFileSync(tmpVideo, buf);
    await assertRejectsWithoutArtifact(() => saveVideoFile(tmpVideo, `fake-${label}.mp4`, 'media', 'video/mp4'));
    assert.equal(fs.existsSync(tmpVideo), false, `Temp file ${tmpVideo} must be deleted after magic-byte rejection`);

    const tmpPdf = path.join(os.tmpdir(), `t589-spoof-${label}-${Date.now()}.pdf`);
    fs.writeFileSync(tmpPdf, buf);
    await assertRejectsWithoutArtifact(() => saveDocumentFile(tmpPdf, `fake-${label}.pdf`, 'media'));
    assert.equal(fs.existsSync(tmpPdf), false, `Temp file ${tmpPdf} must be deleted after PDF magic-byte rejection`);
  }

  const zeroCountIco = Buffer.from([0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x10, 0x10]);
  await assertRejectsWithoutArtifact(() => saveSettingUpload({ originalname: 'empty.ico', mimetype: 'image/x-icon', buffer: zeroCountIco }, 'favicon'));

  const capturedPaths = [];
  const mini = express();
  mini.post('/large-up', uploadLargeMedia.single('file'), async (req, res) => {
    if (req.file?.path) capturedPaths.push(req.file.path);
    try {
      if (req.file.mimetype === 'application/pdf') {
        await saveDocumentFile(req.file.path, req.file.originalname, 'media');
      } else {
        await saveVideoFile(req.file.path, req.file.originalname, 'media', req.file.mimetype);
      }
      return res.status(200).json({ ok: true });
    } catch (err) {
      return res.status(400).json({ ok: false, error: err.message });
    }
  });

  const { server: upSrv, baseUrl: upUrl } = await startTempServer(mini);
  try {
    const cases = [
      ['spoof.mp4', 'video/mp4', spoofPayloads[2][1]],
      ['spoof.webm', 'video/webm', spoofPayloads[1][1]],
      ['spoof.pdf', 'application/pdf', spoofPayloads[1][1]]
    ];
    for (const [fname, mime, payload] of cases) {
      const form = new FormData();
      form.append('file', new Blob([payload], { type: mime }), fname);
      const r = await fetch(`${upUrl}/large-up`, { method: 'POST', body: form });
      assert.equal(r.status, 400, `Expected 400 for spoofed ${fname}`);
    }
    assert.equal(capturedPaths.length, 3);
    for (const p of capturedPaths) {
      assert.equal(fs.existsSync(p), false, `uploadLargeMedia temp file ${p} must be cleaned up on rejection`);
    }
  } finally {
    await closeServer(upSrv);
  }

  const basePng = await sharp({
    create: { width: 8, height: 8, channels: 4, background: { r: 0, g: 117, b: 90, alpha: 1 } }
  }).png().toBuffer();
  const taintedPng = Buffer.concat([basePng, Buffer.from('<script>alert(1)</script>')]);
  let savedUrl = null;
  try {
    savedUrl = await saveSettingUpload(
      { originalname: 'clean-logo.png', mimetype: 'image/png', buffer: taintedPng },
      't589-reencode'
    );
    assert.ok(savedUrl && savedUrl.startsWith('/uploads/settings/') && savedUrl.endsWith('.png'));
    const diskBuf = fs.readFileSync(path.join(ROOT_DIR, 'public', savedUrl));
    assert.equal(validateMagicBytes(diskBuf, 'png'), true);
    assert.equal(diskBuf.includes('<script>alert(1)</script>'), false, 'Sharp re-encode must strip trailing payload');
  } finally {
    if (savedUrl) await storage.delete(savedUrl).catch(() => {});
  }
});
