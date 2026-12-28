import { Router } from 'express';
import authController from '../controllers/admin/authController.js';
import dashboardController from '../controllers/admin/dashboardController.js';
import userController from '../controllers/admin/userController.js';
import brandController from '../controllers/admin/brandController.js';
import mediaController from '../controllers/admin/mediaController.js';
import productCategoryController from '../controllers/admin/productCategoryController.js';
import productController from '../controllers/admin/productController.js';
import postCategoryController from '../controllers/admin/postCategoryController.js';
import postController from '../controllers/admin/postController.js';
import inquiryController from '../controllers/admin/inquiryController.js';
import settingController from '../controllers/admin/settingController.js';
import seoSettingsController from '../controllers/admin/seoSettingsController.js';
import seoAnalyzerController from '../controllers/admin/seoAnalyzerController.js';
import aboutController from '../controllers/admin/aboutController.js';
import contactCmsController from '../controllers/admin/contactCmsController.js';
import { requireAuth, optionalAuth } from '../middleware/authMiddleware.js';
import { roleMiddleware } from '../middleware/roleMiddleware.js';
import { loginLimiter } from '../middleware/rateLimiter.js';
import { uploadMedia, uploadLargeMedia } from '../middleware/uploadMiddleware.js';
import { verifyCsrfToken } from '../middleware/csrfMiddleware.js';
import bannerController from '../controllers/admin/bannerController.js';
import pageHeroBannerController from '../controllers/admin/pageHeroBannerController.js';
import homeContentController from '../controllers/admin/homeContentController.js';

const router = Router();

const MULTIPART_EXACT_PATHS = new Set([
  '/brands',
  '/api/media/upload',
  '/media/upload',
  '/products',
  '/posts/upload-image',
  '/posts',
  '/settings',
  '/banners',
  '/about'
]);

const NON_MULTIPART_PREFIX_COLLISIONS = new Set([
  '/brands/section-title',
  '/brands/bulk-delete',
  '/media/bulk-delete',
  '/products/bulk-delete',
  '/posts/bulk-delete',
  '/banners/bulk-delete'
]);

const MULTIPART_PARAM_PATTERNS = [
  /^\/brands\/[^/]+$/,
  /^\/products\/[^/]+$/,
  /^\/posts\/[^/]+$/,
  /^\/banners\/[^/]+$/,
  /^\/hero-banners\/[^/]+$/
];

function normalizeAdminPath(rawPath) {
  try {
    const decoded = decodeURIComponent(String(rawPath || ''));
    return decoded.length > 1 ? decoded.replace(/\/+$/, '') : decoded;
  } catch {
    return null;
  }
}

function isMultipartUploadRoute(req) {
  if (req.method !== 'POST' || !req.is('multipart/form-data')) return false;
  const normalized = normalizeAdminPath(req.path);
  if (!normalized || NON_MULTIPART_PREFIX_COLLISIONS.has(normalized)) return false;
  if (MULTIPART_EXACT_PATHS.has(normalized)) return true;
  return MULTIPART_PARAM_PATTERNS.some((re) => re.test(normalized));
}

router.use((req, res, next) => {
  if (isMultipartUploadRoute(req)) return next();
  return verifyCsrfToken(req, res, next);
});

// Guest & Login Routes
router.get('/login', optionalAuth, authController.loginView);
router.post('/login', loginLimiter, authController.login);
router.post('/logout', requireAuth, authController.logout);

// Change Password Routes (All Authenticated Users)
router.get('/change-password', requireAuth, authController.changePasswordView);
router.post('/change-password', requireAuth, authController.changePassword);

// Admin Dashboard (All Authenticated Users: superadmin, admin, editor)
router.get(['/', '/dashboard'], requireAuth, dashboardController.index);

// T-43: Users Management (Superadmin Only)
router.get('/users', requireAuth, roleMiddleware(['superadmin']), userController.index);
router.get('/users/create', requireAuth, roleMiddleware(['superadmin']), userController.createView);
router.post('/users', requireAuth, roleMiddleware(['superadmin']), userController.store);
router.get('/users/:id/edit', requireAuth, roleMiddleware(['superadmin']), userController.editView);
router.post('/users/:id', requireAuth, roleMiddleware(['superadmin']), userController.update);
router.post('/users/:id/delete', requireAuth, roleMiddleware(['superadmin']), userController.destroy);

// T-44: Brands Management (Superadmin & Admin)
router.get('/brands', requireAuth, roleMiddleware(['superadmin', 'admin']), brandController.index);
router.get('/brands/create', requireAuth, roleMiddleware(['superadmin', 'admin']), brandController.createView);
router.post('/brands', requireAuth, roleMiddleware(['superadmin', 'admin']), uploadMedia.single('logo_file'), verifyCsrfToken, brandController.store);
router.post('/brands/section-title', requireAuth, roleMiddleware(['superadmin', 'admin']), brandController.updateSectionTitle);
router.post('/brands/bulk-delete', requireAuth, roleMiddleware(['superadmin', 'admin']), brandController.bulkDestroy);
router.get('/brands/:id/edit', requireAuth, roleMiddleware(['superadmin', 'admin']), brandController.editView);
router.post('/brands/:id', requireAuth, roleMiddleware(['superadmin', 'admin']), uploadMedia.single('logo_file'), verifyCsrfToken, brandController.update);
router.post('/brands/:id/toggle', requireAuth, roleMiddleware(['superadmin', 'admin']), brandController.toggleStatus);
router.post('/brands/:id/delete', requireAuth, roleMiddleware(['superadmin', 'admin']), brandController.destroy);

// T-45 & T-87: Media Library & Universal Picker (Editor, Admin, Superadmin; Deletion Admin+)
router.get('/media', requireAuth, roleMiddleware(['superadmin', 'admin', 'editor']), mediaController.index);
router.get('/media/api', requireAuth, roleMiddleware(['superadmin', 'admin', 'editor']), mediaController.apiList);
router.get('/api/media', requireAuth, roleMiddleware(['superadmin', 'admin', 'editor']), mediaController.apiList);
router.post('/api/media/upload', requireAuth, roleMiddleware(['superadmin', 'admin', 'editor']), uploadLargeMedia.single('file'), verifyCsrfToken, mediaController.apiUpload);
router.post('/api/media/check-usage', requireAuth, roleMiddleware(['superadmin', 'admin', 'editor']), mediaController.apiCheckUsage);
router.post('/api/media/check-usage-batch', requireAuth, roleMiddleware(['superadmin', 'admin', 'editor']), mediaController.apiCheckUsageBatch);
router.post('/media/upload', requireAuth, roleMiddleware(['superadmin', 'admin', 'editor']), uploadLargeMedia.single('file'), verifyCsrfToken, mediaController.upload);
router.post('/media/youtube', requireAuth, roleMiddleware(['superadmin', 'admin', 'editor']), mediaController.addYoutube);
router.post('/media/bulk-delete', requireAuth, roleMiddleware(['superadmin', 'admin']), mediaController.bulkDestroy);
router.post('/media/:id/delete', requireAuth, roleMiddleware(['superadmin', 'admin']), mediaController.destroy);
router.delete('/api/media/:id', requireAuth, roleMiddleware(['superadmin', 'admin']), mediaController.destroy);


// T-46: Product Categories & Products (Superadmin & Admin)
router.get('/product-categories', requireAuth, roleMiddleware(['superadmin', 'admin']), productCategoryController.index);
router.get('/product-categories/create', requireAuth, roleMiddleware(['superadmin', 'admin']), productCategoryController.createView);
router.post('/product-categories', requireAuth, roleMiddleware(['superadmin', 'admin']), productCategoryController.store);
router.post('/product-categories/bulk-delete', requireAuth, roleMiddleware(['superadmin', 'admin']), productCategoryController.bulkDestroy);
router.get('/product-categories/:id/edit', requireAuth, roleMiddleware(['superadmin', 'admin']), productCategoryController.editView);
router.post('/product-categories/:id', requireAuth, roleMiddleware(['superadmin', 'admin']), productCategoryController.update);
router.post('/product-categories/:id/toggle', requireAuth, roleMiddleware(['superadmin', 'admin']), productCategoryController.toggleStatus);
router.post('/product-categories/:id/delete', requireAuth, roleMiddleware(['superadmin', 'admin']), productCategoryController.destroy);

router.get('/products', requireAuth, roleMiddleware(['superadmin', 'admin']), productController.index);
router.get('/products/export', requireAuth, roleMiddleware(['superadmin', 'admin']), productController.exportCsv);
router.get('/products/create', requireAuth, roleMiddleware(['superadmin', 'admin']), productController.createView);
router.post('/products', requireAuth, roleMiddleware(['superadmin', 'admin']), uploadMedia.single('image_file'), verifyCsrfToken, productController.store);
router.post('/products/bulk-delete', requireAuth, roleMiddleware(['superadmin', 'admin']), productController.bulkDestroy);
router.get('/products/:id/edit', requireAuth, roleMiddleware(['superadmin', 'admin']), productController.editView);
router.get('/products/:id/size-table-columns', requireAuth, roleMiddleware(['superadmin', 'admin']), productController.getSizeTableColumns);
router.post('/products/:id', requireAuth, roleMiddleware(['superadmin', 'admin']), uploadMedia.single('image_file'), verifyCsrfToken, productController.update);
router.post('/products/:id/delete', requireAuth, roleMiddleware(['superadmin', 'admin']), productController.destroy);

// T-47: Post Categories & Posts (Editor, Admin, Superadmin)
router.get('/post-categories', requireAuth, roleMiddleware(['superadmin', 'admin', 'editor']), postCategoryController.index);
router.get('/post-categories/create', requireAuth, roleMiddleware(['superadmin', 'admin', 'editor']), postCategoryController.createView);
router.post('/post-categories', requireAuth, roleMiddleware(['superadmin', 'admin', 'editor']), postCategoryController.store);
router.post('/post-categories/bulk-delete', requireAuth, roleMiddleware(['superadmin', 'admin', 'editor']), postCategoryController.bulkDestroy);
router.get('/post-categories/:id/edit', requireAuth, roleMiddleware(['superadmin', 'admin', 'editor']), postCategoryController.editView);
router.post('/post-categories/:id', requireAuth, roleMiddleware(['superadmin', 'admin', 'editor']), postCategoryController.update);
router.post('/post-categories/:id/delete', requireAuth, roleMiddleware(['superadmin', 'admin', 'editor']), postCategoryController.destroy);

router.get('/posts', requireAuth, roleMiddleware(['superadmin', 'admin', 'editor']), postController.index);
router.get('/posts/create', requireAuth, roleMiddleware(['superadmin', 'admin', 'editor']), postController.createView);
router.post('/posts/upload-image', requireAuth, roleMiddleware(['superadmin', 'admin', 'editor']), uploadMedia.single('file'), verifyCsrfToken, postController.uploadEditorImage);
router.post('/posts', requireAuth, roleMiddleware(['superadmin', 'admin', 'editor']), uploadMedia.single('cover_file'), verifyCsrfToken, postController.store);
router.post('/posts/bulk-delete', requireAuth, roleMiddleware(['superadmin', 'admin', 'editor']), postController.bulkDestroy);
router.get('/posts/:id/edit', requireAuth, roleMiddleware(['superadmin', 'admin', 'editor']), postController.editView);
router.post('/posts/:id', requireAuth, roleMiddleware(['superadmin', 'admin', 'editor']), uploadMedia.single('cover_file'), verifyCsrfToken, postController.update);
router.post('/posts/:id/delete', requireAuth, roleMiddleware(['superadmin', 'admin', 'editor']), postController.destroy);

// T-48: Inquiries & RFQ Management (Superadmin & Admin) + alias /leads
router.get(['/inquiries', '/leads'], requireAuth, roleMiddleware(['superadmin', 'admin']), inquiryController.index);
router.get(['/inquiries/export', '/leads/export'], requireAuth, roleMiddleware(['superadmin', 'admin']), inquiryController.exportCsv);
router.post(['/inquiries/bulk-delete', '/leads/bulk-delete'], requireAuth, roleMiddleware(['superadmin', 'admin']), inquiryController.bulkDestroy);
router.get(['/inquiries/:id', '/leads/:id'], requireAuth, roleMiddleware(['superadmin', 'admin']), inquiryController.detail);
router.post(['/inquiries/:id/status', '/leads/:id/status'], requireAuth, roleMiddleware(['superadmin', 'admin']), inquiryController.updateStatus);
router.post(['/inquiries/:id/delete', '/leads/:id/delete'], requireAuth, roleMiddleware(['superadmin', 'admin']), inquiryController.destroy);

// T-49, T-64, T-65: Settings (Superadmin Only)
router.get('/settings', requireAuth, roleMiddleware(['superadmin']), settingController.index);
router.post(
  '/settings',
  requireAuth,
  roleMiddleware(['superadmin']),
  uploadMedia.fields([
    { name: 'favicon_file', maxCount: 1 },
    { name: 'logo_header_file', maxCount: 1 },
    { name: 'logo_footer_file', maxCount: 1 }
  ]),
  verifyCsrfToken,
  settingController.update
);

// SEO Settings per Halaman (Superadmin Only)
router.get('/seo-settings', requireAuth, roleMiddleware(['superadmin']), seoSettingsController.index);
router.post('/seo-settings', requireAuth, roleMiddleware(['superadmin']), seoSettingsController.update);

// SEO Content Analyzer & Cannibalization Guard API (RBAC per sourceType enforced in controller)
router.post('/seo-analyzer/analyze', requireAuth, roleMiddleware(['superadmin', 'admin', 'editor']), seoAnalyzerController.analyze);
router.post('/seo-analyzer/check-duplicate', requireAuth, roleMiddleware(['superadmin', 'admin', 'editor']), seoAnalyzerController.checkDuplicate);

// T-50: Banners Management (Superadmin & Admin)
router.get('/banners', requireAuth, roleMiddleware(['superadmin', 'admin']), bannerController.index);
router.get('/banners/create', requireAuth, roleMiddleware(['superadmin', 'admin']), bannerController.createView);
router.post('/banners', requireAuth, roleMiddleware(['superadmin', 'admin']), uploadLargeMedia.single('media_file'), verifyCsrfToken, bannerController.store);
router.post('/banners/bulk-delete', requireAuth, roleMiddleware(['superadmin', 'admin']), bannerController.bulkDestroy);
router.get('/banners/:id/edit', requireAuth, roleMiddleware(['superadmin', 'admin']), bannerController.editView);
router.post('/banners/:id', requireAuth, roleMiddleware(['superadmin', 'admin']), uploadLargeMedia.single('media_file'), verifyCsrfToken, bannerController.update);
router.post('/banners/:id/status', requireAuth, roleMiddleware(['superadmin', 'admin']), bannerController.toggleStatus);
router.post('/banners/:id/delete', requireAuth, roleMiddleware(['superadmin', 'admin']), bannerController.destroy);

// About Us Content Management (Superadmin & Admin)
router.get('/about', requireAuth, roleMiddleware(['superadmin', 'admin']), aboutController.index);
router.post('/about', requireAuth, roleMiddleware(['superadmin', 'admin']), uploadMedia.single('about_image'), verifyCsrfToken, aboutController.update);

// Gallery Slides CRUD
router.post('/about/gallery', requireAuth, roleMiddleware(['superadmin', 'admin']), aboutController.storeGallerySlide);
router.post('/about/gallery/:id/update', requireAuth, roleMiddleware(['superadmin', 'admin']), aboutController.updateGallerySlide);
router.post('/about/gallery/:id/delete', requireAuth, roleMiddleware(['superadmin', 'admin']), aboutController.deleteGallerySlide);

// Statistics CRUD
router.post('/about/stats', requireAuth, roleMiddleware(['superadmin', 'admin']), aboutController.storeStats);
router.post('/about/stats/:id/update', requireAuth, roleMiddleware(['superadmin', 'admin']), aboutController.updateStats);
router.post('/about/stats/:id/delete', requireAuth, roleMiddleware(['superadmin', 'admin']), aboutController.deleteStats);

// Timeline CRUD
router.post('/about/timeline', requireAuth, roleMiddleware(['superadmin', 'admin']), aboutController.storeTimeline);
router.post('/about/timeline/:id/update', requireAuth, roleMiddleware(['superadmin', 'admin']), aboutController.updateTimeline);
router.post('/about/timeline/:id/delete', requireAuth, roleMiddleware(['superadmin', 'admin']), aboutController.deleteTimeline);

// T-63: CMS Halaman Kontak (Superadmin & Admin)
router.get('/contact', requireAuth, roleMiddleware(['superadmin', 'admin']), contactCmsController.index);
router.post('/contact', requireAuth, roleMiddleware(['superadmin', 'admin']), contactCmsController.update);

// T-66: CMS Hero Banner Per Halaman (Superadmin & Admin)
router.get('/hero-banners', requireAuth, roleMiddleware(['superadmin', 'admin']), pageHeroBannerController.index);
router.post('/hero-banners/:pageKey', requireAuth, roleMiddleware(['superadmin', 'admin']), uploadMedia.single('image_file'), verifyCsrfToken, pageHeroBannerController.update);

// T-105: CMS Konten Homepage (Superadmin & Admin)
router.get('/home-content', requireAuth, roleMiddleware(['superadmin', 'admin']), homeContentController.index);
router.post('/home-content', requireAuth, roleMiddleware(['superadmin', 'admin']), homeContentController.update);

export default router;
