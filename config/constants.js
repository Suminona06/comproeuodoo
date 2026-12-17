/**
 * Application Constants
 * PT Euodoo - Website Company Profile & CMS
 */

export const APP_CONFIG = {
  NAME: 'PT Euodoo',
  DEFAULT_LANG: 'id',
  SUPPORTED_LANGS: ['id', 'en'],
  SESSION_COOKIE_NAME: 'euodoo_session',
  LANG_COOKIE_NAME: 'euodoo_lang'
};

export const ROLES = {
  SUPERADMIN: 'superadmin',
  ADMIN: 'admin',
  EDITOR: 'editor'
};

export const ALLOWED_ROLES = Object.values(ROLES);

export const BCRYPT_SALT_ROUNDS = 12;

export const BANNER_MEDIA_TYPE = {
  IMAGE: 'image',
  VIDEO: 'video'
};

export const POST_STATUS = {
  DRAFT: 'draft',
  PUBLISHED: 'published'
};

export const UPLOAD_CONFIG = {
  MAX_FILE_SIZE: 10 * 1024 * 1024, // 10 MB memory cap for image/doc uploads
  MAX_MEDIA_STREAM_SIZE: 30 * 1024 * 1024, // 30 MB disk-streamed cap for banners/media
  ALLOWED_IMAGE_TYPES: ['image/jpeg', 'image/png', 'image/webp'],
  ALLOWED_VIDEO_TYPES: ['video/mp4', 'video/webm'],
  DIRECTORIES: {
    BANNERS: 'public/uploads/banners',
    PRODUCTS: 'public/uploads/products',
    POSTS: 'public/uploads/posts'
  }
};

export const PAGINATION = {
  DEFAULT_PAGE: 1,
  DEFAULT_LIMIT: 10,
  MAX_LIMIT: 50
};
