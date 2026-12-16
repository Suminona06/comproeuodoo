import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { describe, it } from 'node:test';

const ROOT_DIR = process.cwd();
const ADMIN_JS_PATH = path.join(ROOT_DIR, 'public/js/admin.js');

function createFakeElement(tag) {
  return {
    tagName: tag.toUpperCase(),
    id: '',
    className: '',
    textContent: '',
    children: [],
    attributes: {},
    classList: {
      items: new Set(),
      add(...cls) { cls.forEach((c) => this.items.add(c)); },
      remove(...cls) { cls.forEach((c) => this.items.delete(c)); },
      toggle(c) {
        if (this.items.has(c)) {
          this.items.delete(c);
          return false;
        }
        this.items.add(c);
        return true;
      },
      contains(c) { return this.items.has(c); }
    },
    setAttribute(k, v) { this.attributes[k] = String(v); },
    getAttribute(k) { return this.attributes[k] ?? null; },
    appendChild(child) { this.children.push(child); return child; },
    replaceChildren(...nodes) { this.children = nodes; },
    addEventListener() {}
  };
}

function runAdminFlashListener({ search, pathname = '/admin/settings', hash = '', withSwal = true }) {
  const adminJs = fs.readFileSync(ADMIN_JS_PATH, 'utf8');
  const domReadyHandlers = [];
  const toastNodes = new Map();
  const swalToastCalls = [];
  const replaceStateCalls = [];

  const fakeDoc = {
    documentElement: { lang: 'id' },
    readyState: 'complete',
    body: createFakeElement('body'),
    getElementById(id) { return toastNodes.get(id) || null; },
    createElement(tag) {
      const el = createFakeElement(tag);
      Object.defineProperty(el, 'id', {
        get() { return el._id || ''; },
        set(val) { el._id = val; toastNodes.set(val, el); }
      });
      return el;
    },
    createElementNS(_ns, tag) { return createFakeElement(tag); },
    querySelector() { return null; },
    querySelectorAll() { return []; },
    addEventListener(eventName, handler) {
      if (eventName === 'DOMContentLoaded') {
        domReadyHandlers.push(handler);
      }
    }
  };

  const fakeWin = {
    innerWidth: 1280,
    location: { search, pathname, hash, origin: 'http://127.0.0.1' },
    history: {
      replaceState(state, title, url) {
        replaceStateCalls.push({ state, title, url });
      }
    },
    addEventListener() {},
    fetch: async () => ({ ok: true })
  };

  const sandbox = {
    window: fakeWin,
    document: fakeDoc,
    localStorage: { getItem: () => null, setItem() {} },
    sessionStorage: { getItem: () => null, setItem() {} },
    URL,
    URLSearchParams,
    Headers,
    setTimeout: () => 1,
    clearTimeout: () => {},
    console
  };

  if (withSwal) {
    sandbox.Swal = {
      stopTimer() {},
      resumeTimer() {},
      mixin() {
        return {
          fire(config) {
            swalToastCalls.push(config);
            return Promise.resolve({ isConfirmed: true });
          }
        };
      }
    };
  }

  fakeWin.window = fakeWin;
  vm.runInNewContext(adminJs, sandbox, { filename: 'public/js/admin.js' });

  for (const handler of domReadyHandlers) {
    handler();
  }

  return {
    swalToastCalls,
    replaceStateCalls,
    toastNode: toastNodes.get('adminToast') || null
  };
}

describe('Admin Flash Toast Query Decoding (T-593)', () => {
  it('meneruskan pesan error dengan karakter % literal tanpa melempar URIError', () => {
    const result = runAdminFlashListener({
      search: '?error=Total%20bobot%20wajib%20tepat%20100%25',
      pathname: '/admin/settings',
      hash: '#wa-section'
    });

    assert.equal(result.swalToastCalls.length, 1);
    assert.equal(result.swalToastCalls[0].icon, 'error');
    assert.equal(result.swalToastCalls[0].titleText, 'Total bobot wajib tepat 100%');
    assert.equal(result.replaceStateCalls.length, 1);
    assert.equal(result.replaceStateCalls[0].url, '/admin/settings#wa-section');
  });

  it('meneruskan pesan success dengan karakter % literal tanpa melempar URIError', () => {
    const result = runAdminFlashListener({
      search: '?tab=promo&success=Diskon%2050%25%20aktif',
      pathname: '/admin/products'
    });

    assert.equal(result.swalToastCalls.length, 1);
    assert.equal(result.swalToastCalls[0].icon, 'success');
    assert.equal(result.swalToastCalls[0].titleText, 'Diskon 50% aktif');
    assert.equal(result.replaceStateCalls.length, 1);
    assert.equal(result.replaceStateCalls[0].url, '/admin/products?tab=promo');
  });

  it('merender pesan fallback showAdminToast via textContent secara utuh dan bebas XSS', () => {
    const result = runAdminFlashListener({
      search: '?error=Gagal%3A%20wajib%20tepat%20100%25',
      pathname: '/admin/settings',
      withSwal: false
    });

    assert.ok(result.toastNode, 'Expected fallback #adminToast element');
    assert.equal(result.toastNode.children.length, 2);
    assert.equal(result.toastNode.children[1].tagName, 'SPAN');
    assert.equal(result.toastNode.children[1].textContent, 'Gagal: wajib tepat 100%');
    assert.equal(result.replaceStateCalls.length, 1);
    assert.equal(result.replaceStateCalls[0].url, '/admin/settings');
  });

  it('tidak memanggil decodeURIComponent pada blok Flash Message Auto Listener dan mempertahankan modal About', () => {
    const adminJsSrc = fs.readFileSync(ADMIN_JS_PATH, 'utf8');
    const listenerMatch = adminJsSrc.match(
      /\/\/ Flash Message Auto Listener[\s\S]*?\n\}\);/
    );

    assert.ok(listenerMatch, 'Expected Flash Message Auto Listener block in public/js/admin.js');
    const listenerBlock = listenerMatch[0];

    assert.equal(listenerBlock.includes('decodeURIComponent'), false);
    assert.ok(listenerBlock.includes("adminToast('success', qSuccess)"));
    assert.ok(listenerBlock.includes("adminToast('error', qError)"));
    assert.ok(listenerBlock.includes('window.history.replaceState'));

    assert.ok(adminJsSrc.includes('openStatsModal(JSON.parse(decodeURIComponent(data)))'));
    assert.ok(adminJsSrc.includes('openTimelineModal(JSON.parse(decodeURIComponent(data)))'));
    assert.ok(adminJsSrc.includes('openGalleryModal(JSON.parse(decodeURIComponent(data)))'));
  });
});
