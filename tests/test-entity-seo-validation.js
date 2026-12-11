import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  SEO_META_TITLE_MAX_LEN,
  SEO_META_DESC_MAX_LEN,
  SEO_OG_IMAGE_MAX_LEN
} from '../utils/pageSeoMeta.js';
import {
  validateEntitySeoFields,
  resolveEntitySeoValues,
  pickPresentEntitySeoFields
} from '../utils/entitySeoHelper.js';

function hasAnyControlChar(value) {
  return [...value].some((ch) => ch.charCodeAt(0) <= 31 || ch.charCodeAt(0) === 127);
}

describe('T-527: entitySeoHelper validation & resolution', () => {
  it('normalizes empty, missing, null, or whitespace inputs to null', () => {
    const expectedEmpty = {
      error: null,
      seoFields: {
        meta_title_id: null,
        meta_title_en: null,
        meta_description_id: null,
        meta_description_en: null,
        focus_keyphrase_id: null,
        focus_keyphrase_en: null,
        secondary_keywords_id: null,
        secondary_keywords_en: null,
        og_image: null
      }
    };

    assert.deepEqual(validateEntitySeoFields(undefined), expectedEmpty);
    assert.deepEqual(validateEntitySeoFields(null), expectedEmpty);
    assert.deepEqual(validateEntitySeoFields({}), expectedEmpty);
    assert.deepEqual(
      validateEntitySeoFields({
        meta_title_id: '   ',
        meta_title_en: null,
        meta_description_id: '',
        meta_description_en: '  \t\n ',
        og_image: '   '
      }),
      expectedEmpty
    );
  });

  it('accepts valid SEO fields at exact 70/160 boundaries and trims whitespace', () => {
    const title70 = 'T'.repeat(SEO_META_TITLE_MAX_LEN);
    const desc160 = 'D'.repeat(SEO_META_DESC_MAX_LEN);

    const result = validateEntitySeoFields({
      meta_title_id: `  ${title70}  `,
      meta_title_en: title70,
      meta_description_id: `  ${desc160}  `,
      meta_description_en: desc160,
      og_image: '  /uploads/seo/product-og.webp  '
    });

    assert.equal(result.error, null);
    assert.deepEqual(result.seoFields, {
      meta_title_id: title70,
      meta_title_en: title70,
      meta_description_id: desc160,
      meta_description_en: desc160,
      focus_keyphrase_id: null,
      focus_keyphrase_en: null,
      secondary_keywords_id: null,
      secondary_keywords_en: null,
      og_image: '/uploads/seo/product-og.webp'
    });
  });

  it('rejects meta_title_* > 70 chars and meta_description_* > 160 chars', () => {
    const overTitle = 'A'.repeat(SEO_META_TITLE_MAX_LEN + 1);
    const overDesc = 'B'.repeat(SEO_META_DESC_MAX_LEN + 1);

    for (const payload of [
      { meta_title_id: overTitle },
      { meta_title_en: overTitle },
      { meta_description_id: overDesc },
      { meta_description_en: overDesc },
      { meta_desc_id: overDesc },
      { meta_desc_en: overDesc }
    ]) {
      const res = validateEntitySeoFields(payload);
      assert.equal(typeof res.error, 'string');
      assert.ok(res.error.length > 0);
      assert.equal(res.seoFields, undefined);
    }
  });

  it('strips HTML tags and control characters before length checks', () => {
    const wrapped70 = `<b>${'X'.repeat(SEO_META_TITLE_MAX_LEN)}</b>`;
    const wrapped71 = `<b>${'X'.repeat(SEO_META_TITLE_MAX_LEN + 1)}</b>`;

    const res = validateEntitySeoFields({
      meta_title_id: `<strong>Judul</strong>\x00\x07\n\tProduk`,
      meta_title_en: wrapped70,
      meta_description_id: '  <script>alert(1)</script> Ringkasan\r\nResmi\x7f  ',
      meta_description_en: '<span>   </span>'
    });

    assert.equal(res.error, null);
    assert.equal(res.seoFields.meta_title_id, 'Judul    Produk');
    assert.equal(hasAnyControlChar(res.seoFields.meta_title_id), false);
    assert.equal(res.seoFields.meta_title_en, 'X'.repeat(SEO_META_TITLE_MAX_LEN));
    assert.equal(res.seoFields.meta_description_id.includes('<script>'), false);
    assert.equal(hasAnyControlChar(res.seoFields.meta_description_id), false);
    assert.equal(res.seoFields.meta_description_en, null);

    const overRes = validateEntitySeoFields({ meta_title_id: wrapped71 });
    assert.ok(overRes.error);
  });

  it('accepts valid /uploads, /images, and https:// OG images and rejects unsafe URLs', () => {
    const validOgUrls = [
      '/uploads/product-og.webp',
      '/images/hero-factory-precision.webp',
      '/uploads/banner.jpg',
      '/uploads/banner.png',
      'https://cdn.euodoo.co.id/assets/og-1200x630.webp'
    ];

    for (const ogUrl of validOgUrls) {
      const res = validateEntitySeoFields({ og_image: ` ${ogUrl} ` });
      assert.equal(res.error, null);
      assert.equal(res.seoFields.og_image, ogUrl);
    }

    const unsafeOgUrls = [
      'javascript:alert(1)',
      'JavaScript:alert(1)',
      'data:image/png;base64,iVBORw0KGgo=',
      'http://cdn.euodoo.co.id/og.webp',
      '/uploads/../secret.webp',
      '//evil.com/og.webp',
      '/uploads/document.pdf',
      '/uploads/vector.svg',
      `/uploads/${'a'.repeat(SEO_OG_IMAGE_MAX_LEN)}.webp`,
      'https://cdn.euodoo.co.id/og\n.webp',
      { nested: '/uploads/og.webp' }
    ];

    for (const badUrl of unsafeOgUrls) {
      const res = validateEntitySeoFields({ og_image: badUrl });
      assert.ok(res.error, `Expected rejection for OG image: ${String(badUrl)}`);
    }
  });

  it('rejects non-string/non-number text inputs cleanly', () => {
    const res = validateEntitySeoFields({ meta_title_id: { bad: true } });
    assert.ok(res.error);
  });

  it('supports backward-compatible meta_desc_* fallback and prioritizes canonical meta_description_*', () => {
    const fallbackRes = validateEntitySeoFields({
      meta_desc_id: 'Deskripsi lama ID',
      meta_desc_en: 'Legacy EN description'
    });
    assert.equal(fallbackRes.error, null);
    assert.equal(fallbackRes.seoFields.meta_description_id, 'Deskripsi lama ID');
    assert.equal(fallbackRes.seoFields.meta_description_en, 'Legacy EN description');

    const canonicalRes = validateEntitySeoFields({
      meta_description_id: 'Deskripsi baru ID',
      meta_desc_id: 'Deskripsi lama ID',
      meta_description_en: '',
      meta_desc_en: 'Legacy EN description'
    });
    assert.equal(canonicalRes.error, null);
    assert.equal(canonicalRes.seoFields.meta_description_id, 'Deskripsi baru ID');
    assert.equal(canonicalRes.seoFields.meta_description_en, null);
  });

  it('resolves entity SEO values with empty string defaults and legacy fallback', () => {
    assert.deepEqual(resolveEntitySeoValues(null), {
      meta_title_id: '',
      meta_title_en: '',
      meta_description_id: '',
      meta_description_en: '',
      focus_keyphrase_id: '',
      focus_keyphrase_en: '',
      secondary_keywords_id: '',
      secondary_keywords_en: '',
      og_image: ''
    });

    assert.deepEqual(
      resolveEntitySeoValues({
        meta_title_id: 'Judul ID',
        meta_description_id: null,
        meta_desc_id: 'Fallback ID',
        meta_description_en: 'Canonical EN',
        meta_desc_en: 'Fallback EN',
        og_image: '/uploads/og.webp'
      }),
      {
        meta_title_id: 'Judul ID',
        meta_title_en: '',
        meta_description_id: 'Fallback ID',
        meta_description_en: 'Canonical EN',
        focus_keyphrase_id: '',
        focus_keyphrase_en: '',
        secondary_keywords_id: '',
        secondary_keywords_en: '',
        og_image: '/uploads/og.webp'
      }
    );

    assert.deepEqual(
      resolveEntitySeoValues({
        meta_description_id: '',
        meta_desc_id: 'Should not override explicit empty'
      }).meta_description_id,
      ''
    );
  });

  it('picks only present SEO fields on partial update and maps explicit empty to null', () => {
    assert.deepEqual(pickPresentEntitySeoFields({ name_id: 'Only Name' }), {});
    assert.deepEqual(
      pickPresentEntitySeoFields({ meta_title_id: 'Judul', og_image: '' }),
      { meta_title_id: 'Judul', og_image: null }
    );
    assert.deepEqual(
      pickPresentEntitySeoFields({ meta_desc_en: 'Legacy EN' }),
      { meta_description_en: 'Legacy EN' }
    );
  });
});
