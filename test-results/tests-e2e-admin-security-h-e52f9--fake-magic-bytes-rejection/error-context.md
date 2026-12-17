# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: tests/e2e/admin-security-hardening.spec.js >> T-574 & T-592: Admin Security Hardening E2E Regression >> 6. Multipart CSRF rejection (403 without leaked temp files) and fake magic bytes rejection
- Location: tests/e2e/admin-security-hardening.spec.js:597:3

# Error details

```
Error: expect(received).toBe(expected) // Object.is equality

Expected: 500
Received: 400
```

# Test source

```ts
  554 |       ]);
  555 | 
  556 |       assertNoPageErrors(errors);
  557 |     } finally {
  558 |       await ctxSuper.close();
  559 |     }
  560 | 
  561 |     const ctxEditor = await browser.newContext();
  562 |     await installCspMonitor(ctxEditor);
  563 |     const editorPage = await ctxEditor.newPage();
  564 |     const editorErrors = await attachMonitors(editorPage);
  565 | 
  566 |     try {
  567 |       await loginViaUi(editorPage, editorUser.email, editorUser.password);
  568 |       assertNoPageErrors(editorErrors);
  569 | 
  570 |       const res403 = await editorPage.goto(`${baseUrl}/admin/users`, { waitUntil: 'load' });
  571 |       expect(res403.status()).toBe(403);
  572 |       assertStrictScriptCspHeader(res403, '/admin/403');
  573 |       await assertNoHorizontalOverflow(editorPage, '/admin/403');
  574 |       expect(
  575 |         editorErrors.console.filter((msg) => !msg.includes('status of 403 (Forbidden)'))
  576 |       ).toEqual([]);
  577 |       editorErrors.console.length = 0;
  578 | 
  579 |       const form403 = editorPage.locator('form.err403-logout-form');
  580 |       await expect(form403).toHaveAttribute('action', '/admin/logout');
  581 |       await expect(form403).toHaveAttribute('method', 'POST');
  582 |       await expect(form403.locator('input[name="_csrf"]')).toHaveValue(/^[0-9a-f]{64}$/);
  583 | 
  584 |       await Promise.all([
  585 |         editorPage.waitForURL(/\/admin\/login$/),
  586 |         editorPage.locator('.err403-logout-link').click()
  587 |       ]);
  588 | 
  589 |       await editorPage.goto(`${baseUrl}/admin/dashboard`, { waitUntil: 'load' });
  590 |       expect(editorPage.url()).toContain('/admin/login');
  591 |       assertNoPageErrors(editorErrors);
  592 |     } finally {
  593 |       await ctxEditor.close();
  594 |     }
  595 |   });
  596 | 
  597 |   test('6. Multipart CSRF rejection (403 without leaked temp files) and fake magic bytes rejection', async ({ browser }) => {
  598 |     const adminUser = await createTempUser('admin', 'uploadsec');
  599 |     const runId = Date.now();
  600 |     const pngBuffer = await buildTinyPngBuffer();
  601 |     const context = await browser.newContext();
  602 |     await installCspMonitor(context);
  603 |     const page = await context.newPage();
  604 |     const errors = await attachMonitors(page);
  605 | 
  606 |     try {
  607 |       await loginViaUi(page, adminUser.email, adminUser.password);
  608 |       await page.goto(`${baseUrl}/admin/media`, { waitUntil: 'load' });
  609 |       const csrfToken = await page.locator('form[action="/admin/media/upload"] input[name="_csrf"]').inputValue();
  610 |       expect(csrfToken).toMatch(/^[0-9a-f]{64}$/);
  611 | 
  612 |       const beforeTmp = listEuodooTempFiles();
  613 | 
  614 |       const noCsrfRes = await context.request.post(`${baseUrl}/admin/api/media/upload`, {
  615 |         headers: { Accept: 'application/json' },
  616 |         multipart: {
  617 |           file: { name: `e2e-nocsrf-${runId}.png`, mimeType: 'image/png', buffer: pngBuffer }
  618 |         }
  619 |       });
  620 |       expect(noCsrfRes.status()).toBe(403);
  621 |       expect((await noCsrfRes.json()).success).toBe(false);
  622 | 
  623 |       const wrongCsrfRes = await context.request.post(`${baseUrl}/admin/api/media/upload`, {
  624 |         headers: { Accept: 'application/json', 'X-CSRF-Token': 'invalid-csrf-token' },
  625 |         multipart: {
  626 |           _csrf: 'invalid-csrf-token',
  627 |           file: { name: `e2e-badcsrf-${runId}.png`, mimeType: 'image/png', buffer: pngBuffer }
  628 |         }
  629 |       });
  630 |       expect(wrongCsrfRes.status()).toBe(403);
  631 |       expect((await wrongCsrfRes.json()).success).toBe(false);
  632 | 
  633 |       const wrongHtmlCsrfRes = await context.request.post(`${baseUrl}/admin/media/upload`, {
  634 |         headers: { Accept: 'text/html', 'X-CSRF-Token': 'invalid-csrf-token' },
  635 |         multipart: {
  636 |           file: { name: `e2e-badhtml-${runId}.png`, mimeType: 'image/png', buffer: pngBuffer }
  637 |         }
  638 |       });
  639 |       expect(wrongHtmlCsrfRes.status()).toBe(403);
  640 |       const html403Body = await wrongHtmlCsrfRes.text();
  641 |       expect(html403Body).toContain('Permintaan Ditolak (403)');
  642 |       expect(html403Body).not.toContain('javascript:');
  643 | 
  644 |       const fakeMagicCases = [
  645 |         { name: `e2e-fake-pdf-${runId}.pdf`, mimeType: 'application/pdf', buffer: Buffer.from('NOT_A_REAL_PDF_FILE') },
  646 |         { name: `e2e-fake-mp4-${runId}.mp4`, mimeType: 'video/mp4', buffer: Buffer.from('NOT_A_REAL_MP4_FILE') },
  647 |         { name: `e2e-fake-png-${runId}.png`, mimeType: 'image/png', buffer: Buffer.from('NOT_A_REAL_PNG_FILE') }
  648 |       ];
  649 |       for (const fakeCase of fakeMagicCases) {
  650 |         const fakeRes = await context.request.post(`${baseUrl}/admin/api/media/upload`, {
  651 |           headers: { Accept: 'application/json', 'X-CSRF-Token': csrfToken },
  652 |           multipart: { file: fakeCase }
  653 |         });
> 654 |         expect(fakeRes.status()).toBe(500);
      |                                  ^ Error: expect(received).toBe(expected) // Object.is equality
  655 |         const fakeJson = await fakeRes.json();
  656 |         expect(fakeJson.success).toBe(false);
  657 |       }
  658 | 
  659 |       const afterTmp = listEuodooTempFiles();
  660 |       const leakedTmp = [...afterTmp].filter((name) => !beforeTmp.has(name));
  661 |       expect(leakedTmp).toEqual([]);
  662 | 
  663 |       const leftoverMedia = await mediaModel.findAll({ search: String(runId) });
  664 |       expect(leftoverMedia).toEqual([]);
  665 | 
  666 |       assertNoPageErrors(errors);
  667 |     } finally {
  668 |       await context.close();
  669 |     }
  670 |   });
  671 | 
  672 |   test('7. Public RFQ flow (/contact & /en/contact) across 320px and 1440px with zero console/CSP errors', async ({ browser }) => {
  673 |     const runId = Date.now();
  674 |     const context = await browser.newContext();
  675 |     await installCspMonitor(context);
  676 |     const page = await context.newPage();
  677 |     const errors = await attachMonitors(page);
  678 | 
  679 |     await page.route('https://challenges.cloudflare.com/turnstile/v0/api.js', async (route) => {
  680 |       await route.fulfill({
  681 |         status: 200,
  682 |         contentType: 'application/javascript',
  683 |         body: "document.querySelectorAll('.cf-turnstile').forEach((el) => { const inp = document.createElement('input'); inp.type = 'hidden'; inp.name = 'cf-turnstile-response'; inp.value = '1x00000000000000000000AA'; el.appendChild(inp); });"
  684 |       });
  685 |     });
  686 | 
  687 |     try {
  688 |       const locales = [
  689 |         { lang: 'id', path: '/contact', successUrlRe: /\/contact\?success=1/ },
  690 |         { lang: 'en', path: '/en/contact', successUrlRe: /\/en\/contact\?success=1/ }
  691 |       ];
  692 | 
  693 |       for (const loc of locales) {
  694 |         const res = await page.goto(`${baseUrl}${loc.path}`, { waitUntil: 'load' });
  695 |         expect(res.status()).toBe(200);
  696 |         assertStrictScriptCspHeader(res, loc.path);
  697 |         expect(await page.evaluate(() => document.documentElement.lang)).toBe(loc.lang);
  698 |         await assertNoHorizontalOverflow(page, loc.path);
  699 | 
  700 |         const rfqForm = page.locator('#rfqForm');
  701 |         const formAction = await rfqForm.getAttribute('action');
  702 |         expect(formAction).not.toContain('_csrf=');
  703 |         await expect(rfqForm.locator('input[name="_csrf"]')).toHaveValue(/^[0-9a-f]{64}$/);
  704 | 
  705 |         const inquiryDd = page.locator('.eu-dd:has(#inquiry_type)');
  706 |         await inquiryDd.locator('.eu-dd-trigger').click();
  707 |         await expect(inquiryDd).toHaveClass(/is-open/);
  708 |         await inquiryDd.locator('.eu-dd-item[data-value="partnership"]').click();
  709 |         await expect(page.locator('#inquiry_type')).toHaveValue('partnership');
  710 | 
  711 |         const email = `e2e-rfq-${loc.lang}-${runId}@euodoo.local`;
  712 |         await page.locator('#name').fill(`Budi E2E ${loc.lang.toUpperCase()}`);
  713 |         await page.locator('#company').fill(`PT Uji E2E ${runId}`);
  714 |         await page.locator('#email').fill(email);
  715 |         await page.locator('#phone').fill('081234567890');
  716 |         await page.locator('#quantity').fill('10000 pcs');
  717 |         await page.locator('#message').fill(`Permintaan penawaran uji regresi E2E (${loc.lang}) ${runId}.`);
  718 |         await expect(rfqForm.locator('input[name="cf-turnstile-response"]')).toHaveCount(1);
  719 | 
  720 |         await Promise.all([
  721 |           page.waitForURL(loc.successUrlRe),
  722 |           page.locator('#submitBtn').click()
  723 |         ]);
  724 | 
  725 |         const created = await inquiryModel.findAll({ search: email });
  726 |         created.forEach((row) => cleanup.inquiryIds.push(row.id));
  727 |         expect(created.length).toBe(1);
  728 | 
  729 |         await expect(page.locator('.cf-alert-success')).toBeVisible();
  730 |         await assertNoHorizontalOverflow(page, `${loc.path} (success)`);
  731 |       }
  732 | 
  733 |       assertNoPageErrors(errors);
  734 |     } finally {
  735 |       await context.close();
  736 |     }
  737 |   });
  738 | });
  739 | 
```