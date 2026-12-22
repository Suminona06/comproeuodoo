import assert from 'assert';
import fs from 'fs';
import path from 'path';

console.log('--- STARTING TEST FOR T-144 (UI POLISH FOOTER & DESIGN.MD) ---');

// 1. Verify layout.css footer styling
const cssPath = path.resolve('public/css/layout.css');
const cssContent = fs.readFileSync(cssPath, 'utf8');

console.log('\n[TEST 1] Verifying Zero Blue in layout.css for Footer (T-144)...');

// Extract footer section from layout.css
const footerStart = cssContent.indexOf('PT Euodoo Footer Layout');
const footerEnd = cssContent.indexOf('Responsive Media Queries for Header & Footer');
assert(footerStart !== -1, 'Must find PT Euodoo Footer Layout in layout.css');
assert(footerEnd !== -1, 'Must find end of main footer block in layout.css');

const footerCss = cssContent.substring(footerStart, footerEnd);

// Check that no --sky or #38bdf8 exists in the footer section
assert(!footerCss.includes('var(--sky'), 'Footer must not use var(--sky)');
assert(!footerCss.includes('#38bdf8'), 'Footer must not use #38bdf8');
assert(!footerCss.includes('#0055b8'), 'Footer must not use #0055b8');
console.log('  1a. Complete elimination of blue tints in footer CSS: PASSED');

// Check specific element styles (T-662 redesign: clean 2-col layout without boxes, dotless bold headings, WCAG AA contrast)
assert(!footerCss.includes('.ft-office-dot'), 'Footer CSS must remove decorative .ft-office-dot');
assert(footerCss.includes('.ft-company-name {\n  margin: 0 0 18px;\n  font-size: 1.25rem;\n  font-weight: 700;'), '.ft-company-name must use bold 1.25rem typography');
assert(footerCss.includes('color: var(--color-text-inverse);'), 'Footer headings and primary text must use inverse token');
assert(footerCss.includes('.ft-office-label {\n  margin: 0 0 10px;\n  font-size: 1.0625rem;\n  font-weight: 700;'), '.ft-office-label must use larger normal-case bold typography');
assert(!footerCss.includes('text-transform: uppercase'), '.ft-office-label must not be forced uppercase');
assert(!footerCss.includes('font-size: 11px;\n  font-weight: 700;\n  color: var(--color-text-inverse);\n  text-transform: uppercase'), '.ft-office-label must not stay 11px uppercase');
assert(footerCss.includes('.ft-office-addr {\n  margin: 0 0 12px;\n  font-size: 0.875rem;\n  font-weight: 400;\n  line-height: 1.65;\n  color: var(--color-on-primary-container);'), '.ft-office-addr must use regular weight and high-contrast token');
assert(footerCss.includes('.ft-office-card a,\n.ft-phone-val {\n  color: var(--color-text-inverse);'), '.ft-phone-val must use inverse token');
assert(footerCss.includes('.ft-office-card a:hover,\n  .ft-phone-val:hover {\n    color: var(--color-text-inverse);\n    text-decoration: underline;'), '.ft-phone-val:hover must have underline affordance');
assert(footerCss.includes('.ft-nav-arrow {\n  width: 20px;\n  height: 20px;\n  color: var(--color-text-inverse);'), '.ft-nav-arrow must use 20px icon with inverse token');
assert(!footerCss.includes('rgba(255, 255, 255, 0.65)'), 'Footer CSS must eliminate faded rgba(255, 255, 255, 0.65) contrast');
assert(footerCss.includes('.ft-bottom {\n  display: grid;\n  grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);\n  align-items: center;\n  gap: 16px 24px;\n  padding-top: 24px;\n  font-size: 0.8125rem;\n  line-height: 1.5;\n  color: var(--color-on-primary-container);'), '.ft-bottom must use 3-zone grid with high-contrast token');
assert(footerCss.includes('.ft-legal-link {\n  display: inline-flex;\n  align-items: center;\n  min-height: 44px;\n  padding: 8px 0;\n  color: var(--color-on-primary-container);'), '.ft-legal-link must enforce 44px touch target and high-contrast token');
console.log('  1b. Typography hierarchy, high-contrast tokens, and click affordances: PASSED');

// Check accessibility & motion
assert(footerCss.includes('.ft-nav-link:focus-visible'), 'Navigation links must support :focus-visible');
assert(footerCss.includes('.ft-phone-val:focus-visible'), 'Phone links must support :focus-visible');
assert(footerCss.includes('.ft-legal-link:focus-visible'), 'Legal links must support :focus-visible');
assert(footerCss.includes('.social-btn:focus-visible'), 'Social buttons must support :focus-visible');
assert(footerCss.includes('@media (prefers-reduced-motion: reduce)'), 'Footer must respect prefers-reduced-motion');
console.log('  1c. Keyboard accessibility focus outlines and motion reduction: PASSED');

// 2. Verify DESIGN.md documentation
console.log('\n[TEST 2] Verifying Design/DESIGN.md rules for Footer (T-144)...');
const designPath = path.resolve('Design/DESIGN.md');
const designContent = fs.readFileSync(designPath, 'utf8');

assert(designContent.includes('Aturan Sistem Warna, Tipografi & Isolasi Footer (`.site-footer`)'), 'DESIGN.md must contain footer rules section');
assert(designContent.includes('Eliminasi Total Warna Biru pada Teks Footer'), 'DESIGN.md must document blue elimination rule');
assert(designContent.includes('Hierarki Visual Berbasis Bobot (Font-Weight) & Opasitas (Opacity)'), 'DESIGN.md must document visual hierarchy rule');
assert(designContent.includes('Keterbacaan & Aksesibilitas WCAG AA'), 'DESIGN.md must document WCAG AA contrast rules');
assert(designContent.includes('Aturan Isolasi CSS Footer (Footer Scoping Policy)'), 'DESIGN.md must document CSS isolation policy');
console.log('  2a. DESIGN.md documentation complete and aligned: PASSED');

console.log('\n--- ALL T-144 TESTS PASSED SUCCESSFULLY! ---');
