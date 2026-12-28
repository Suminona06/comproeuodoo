import { query, execute } from '../config/database.js';

const MEDIA_SELECT_SQL = `
      SELECT m.*,
        CASE
          WHEN m.mime_type = 'video/youtube' THEN 'youtube'
          WHEN m.mime_type LIKE 'image/%' THEN 'image'
          WHEN m.mime_type LIKE 'video/%' THEN 'video'
          ELSE 'document'
        END as media_type,
        CASE
          WHEN m.mime_type = 'video/youtube' THEN m.alt_text
          ELSE NULL
        END as youtube_id
      FROM media m
`;

function normalizeMediaIds(ids) {
  if (!Array.isArray(ids) || ids.length === 0) return [];
  return [...new Set(
    ids.map((id) => parseInt(id, 10)).filter((id) => Number.isInteger(id) && id > 0)
  )];
}

function addMatchedIdsByUrl(targetSet, urlToIds, rawUrl) {
  if (typeof rawUrl !== 'string') return;
  const ids = urlToIds.get(rawUrl.trim());
  if (!ids) return;
  for (const id of ids) targetSet.add(id);
}

function parseGalleryEntries(raw) {
  if (Array.isArray(raw)) return raw;
  if (typeof raw !== 'string' || !raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function recordUsageMatches(usageMap, matchedIds, source, label) {
  for (const id of matchedIds) {
    usageMap.get(id)?.push({ source, label });
  }
}

function registerUrlId(urlToIds, rawUrl, id) {
  const trimmedUrl = typeof rawUrl === 'string' ? rawUrl.trim() : '';
  if (!trimmedUrl) return;
  if (!urlToIds.has(trimmedUrl)) urlToIds.set(trimmedUrl, []);
  urlToIds.get(trimmedUrl).push(id);
}

function buildUsageLookup(mediaItems) {
  const usageMap = new Map();
  const urlToIds = new Map();
  for (const item of mediaItems) {
    const id = parseInt(item?.id, 10);
    if (!Number.isInteger(id) || id <= 0) continue;
    usageMap.set(id, []);
    registerUrlId(urlToIds, item?.file_url, id);
  }
  return { usageMap, urlToIds, idSet: new Set(usageMap.keys()), urls: [...urlToIds.keys()] };
}

async function queryBatchUsageRows(urls) {
  const hasUrls = urls.length > 0;
  const ph = hasUrls ? urls.map(() => '?').join(',') : '';
  const urlOnly = (sql, params) => (hasUrls ? query(sql, params) : Promise.resolve([]));
  const productSql = hasUrls
    ? `SELECT name_id as label, main_image, og_image, gallery_images FROM products
       WHERE main_image IN (${ph}) OR og_image IN (${ph})
          OR (gallery_images IS NOT NULL AND JSON_VALID(gallery_images))`
    : 'SELECT name_id as label, main_image, og_image, gallery_images FROM products WHERE gallery_images IS NOT NULL AND JSON_VALID(gallery_images)';
  const [banners, heroBanners, products, posts, brands, gallerySlides, settings] = await Promise.all([
    urlOnly(`SELECT title_id as label, file_url, poster_url FROM banners WHERE file_url IN (${ph}) OR poster_url IN (${ph})`, [...urls, ...urls]),
    urlOnly(`SELECT page_key as label, image_url FROM page_hero_banners WHERE image_url IN (${ph})`, urls),
    query(productSql, hasUrls ? [...urls, ...urls] : []),
    urlOnly(`SELECT title_id as label, cover_image, og_image FROM posts WHERE cover_image IN (${ph}) OR og_image IN (${ph})`, [...urls, ...urls]),
    urlOnly(`SELECT name as label, logo_url FROM brands WHERE logo_url IN (${ph})`, urls),
    urlOnly(`SELECT title_id as label, image_url FROM about_gallery_slides WHERE image_url IN (${ph})`, urls),
    urlOnly(`SELECT setting_key as label, setting_value FROM settings WHERE setting_value IN (${ph})`, urls)
  ]);
  return { banners, heroBanners, products, posts, brands, gallerySlides, settings };
}

function collectProductMatches(row, urlToIds, idSet) {
  const matched = new Set();
  addMatchedIdsByUrl(matched, urlToIds, row.main_image);
  addMatchedIdsByUrl(matched, urlToIds, row.og_image);
  for (const entry of parseGalleryEntries(row.gallery_images)) {
    if (typeof entry === 'string') addMatchedIdsByUrl(matched, urlToIds, entry);
    else if (typeof entry === 'number' && idSet.has(entry)) matched.add(entry);
  }
  return matched;
}

function applyBatchUsageRows(rows, usageMap, urlToIds, idSet) {
  const mapRows = (list, source, getMatches) => {
    for (const row of list) recordUsageMatches(usageMap, getMatches(row), source, row.label);
  };
  const fromFields = (...fields) => (row) => {
    const matched = new Set();
    for (const field of fields) addMatchedIdsByUrl(matched, urlToIds, row[field]);
    return matched;
  };
  mapRows(rows.banners, 'Banner', fromFields('file_url', 'poster_url'));
  mapRows(rows.heroBanners, 'Hero Banner', fromFields('image_url'));
  mapRows(rows.products, 'Katalog Produk', (row) => collectProductMatches(row, urlToIds, idSet));
  mapRows(rows.posts, 'Artikel Berita', fromFields('cover_image', 'og_image'));
  mapRows(rows.brands, 'Merek', fromFields('logo_url'));
  mapRows(rows.gallerySlides, 'Galeri Tentang Kami', fromFields('image_url'));
  mapRows(rows.settings, 'Pengaturan', fromFields('setting_value'));
}

export const mediaModel = {
  async findAll({ mediaType = null, search = '', limit = 50, offset = 0 } = {}) {
    let sql = `${MEDIA_SELECT_SQL} WHERE 1=1`;
    const params = [];

    if (mediaType && mediaType !== 'all') {
      if (mediaType === 'youtube') {
        sql += " AND m.mime_type = 'video/youtube'";
      } else if (mediaType === 'image') {
        sql += " AND m.mime_type LIKE 'image/%'";
      } else if (mediaType === 'video') {
        sql += " AND m.mime_type LIKE 'video/%' AND m.mime_type != 'video/youtube'";
      } else if (mediaType === 'document') {
        sql += " AND (m.mime_type LIKE 'application/%' OR (m.mime_type NOT LIKE 'image/%' AND m.mime_type NOT LIKE 'video/%'))";
      }
    }

    if (search) {
      sql += ' AND (m.filename LIKE ? OR m.original_name LIKE ? OR m.file_url LIKE ?)';
      params.push(`%${search}%`, `%${search}%`, `%${search}%`);
    }

    sql += ' ORDER BY m.created_at DESC LIMIT ? OFFSET ?';
    params.push(parseInt(limit, 10), parseInt(offset, 10));

    return await query(sql, params);
  },

  async count({ mediaType = null, search = '' } = {}) {
    let sql = 'SELECT COUNT(*) as total FROM media m WHERE 1=1';
    const params = [];

    if (mediaType && mediaType !== 'all') {
      if (mediaType === 'youtube') {
        sql += " AND m.mime_type = 'video/youtube'";
      } else if (mediaType === 'image') {
        sql += " AND m.mime_type LIKE 'image/%'";
      } else if (mediaType === 'video') {
        sql += " AND m.mime_type LIKE 'video/%' AND m.mime_type != 'video/youtube'";
      } else if (mediaType === 'document') {
        sql += " AND (m.mime_type LIKE 'application/%' OR (m.mime_type NOT LIKE 'image/%' AND m.mime_type NOT LIKE 'video/%'))";
      }
    }

    if (search) {
      sql += ' AND (m.filename LIKE ? OR m.original_name LIKE ? OR m.file_url LIKE ?)';
      params.push(`%${search}%`, `%${search}%`, `%${search}%`);
    }

    const rows = await query(sql, params);
    return rows[0]?.total || 0;
  },

  async findById(id) {
    const rows = await query(`${MEDIA_SELECT_SQL} WHERE m.id = ? LIMIT 1`, [id]);
    return rows.length > 0 ? rows[0] : null;
  },

  async findByIds(ids) {
    const validIds = normalizeMediaIds(ids);
    if (validIds.length === 0) return [];
    const placeholders = validIds.map(() => '?').join(',');
    return await query(`${MEDIA_SELECT_SQL} WHERE m.id IN (${placeholders}) ORDER BY m.created_at DESC`, validIds);
  },

  async create(data) {
    const mimeType = data.mime_type || (data.media_type === 'youtube' ? 'video/youtube' : 'application/octet-stream');
    const altText = data.alt_text || data.youtube_id || data.filename || null;
    const originalName = data.original_name || data.filename || 'media';
    const storageDriver = data.storage_driver || 'local';

    const sql = `
      INSERT INTO media (filename, original_name, file_url, mime_type, file_size, storage_driver, alt_text)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `;
    const params = [
      data.filename,
      originalName,
      data.file_url,
      mimeType,
      data.file_size || 0,
      storageDriver,
      altText
    ];
    const result = await execute(sql, params);
    return result.insertId;
  },

  async delete(id) {
    const result = await execute('DELETE FROM media WHERE id = ?', [id]);
    return result.affectedRows > 0;
  },

  async deleteMany(ids) {
    const validIds = normalizeMediaIds(ids);
    if (validIds.length === 0) return 0;
    const placeholders = validIds.map(() => '?').join(',');
    const result = await execute(`DELETE FROM media WHERE id IN (${placeholders})`, validIds);
    return result.affectedRows || 0;
  },

  async countByType() {
    const sql = `
      SELECT
        COALESCE(SUM(CASE WHEN mime_type LIKE 'image/%' THEN 1 ELSE 0 END), 0) as image_count,
        COALESCE(SUM(CASE WHEN mime_type LIKE 'video/%' AND mime_type != 'video/youtube' THEN 1 ELSE 0 END), 0) as video_count,
        COALESCE(SUM(CASE WHEN mime_type = 'video/youtube' THEN 1 ELSE 0 END), 0) as youtube_count,
        COALESCE(SUM(CASE WHEN mime_type LIKE 'application/%' OR (mime_type NOT LIKE 'image/%' AND mime_type NOT LIKE 'video/%') THEN 1 ELSE 0 END), 0) as doc_count,
        COUNT(*) as total_count
      FROM media
    `;
    const rows = await query(sql);
    const row = rows[0] || {};
    return {
      all: parseInt(row.total_count || 0, 10),
      image: parseInt(row.image_count || 0, 10),
      video: parseInt(row.video_count || 0, 10),
      document: parseInt(row.doc_count || 0, 10),
      youtube: parseInt(row.youtube_count || 0, 10)
    };
  },

  async isRegisteredByUrl(fileUrl) {
    if (!fileUrl) return false;
    const rows = await query('SELECT id FROM media WHERE file_url = ? LIMIT 1', [fileUrl]);
    return rows.length > 0;
  },

  async findUrlsByIds(ids) {
    const validIds = normalizeMediaIds(ids);
    if (validIds.length === 0) return [];
    const placeholders = validIds.map(() => '?').join(',');
    return await query(`SELECT id, file_url FROM media WHERE id IN (${placeholders})`, validIds);
  },

  async findIdByUrl(fileUrl) {
    if (!fileUrl) return null;
    const rows = await query('SELECT id FROM media WHERE file_url = ? LIMIT 1', [fileUrl]);
    return rows[0]?.id || null;
  },

  async checkUsage(fileUrl, mediaId = null) {
    if (!fileUrl && !mediaId) return [];
    const resolvedId = mediaId || (fileUrl ? await this.findIdByUrl(fileUrl) : null);
    const trimmedUrl = typeof fileUrl === 'string' ? fileUrl.trim() : '';
    const urlTarget = trimmedUrl || null;
    const jsonUrlParam = trimmedUrl ? JSON.stringify(trimmedUrl) : null;
    const parsedId = parseInt(resolvedId, 10);
    const hasId = Number.isInteger(parsedId) && parsedId > 0;
    const idJsonParam = hasId ? String(parsedId) : 'null';

    const sql = `
      SELECT 'Banner' as source, title_id as label FROM banners WHERE file_url = ? OR poster_url = ?
      UNION ALL
      SELECT 'Hero Banner' as source, page_key as label FROM page_hero_banners WHERE image_url = ?
      UNION ALL
      SELECT 'Katalog Produk' as source, name_id as label FROM products
      WHERE main_image = ?
         OR og_image = ?
         OR (gallery_images IS NOT NULL AND JSON_VALID(gallery_images) AND (
              JSON_CONTAINS(gallery_images, CAST(? AS JSON))
              OR (? = 1 AND JSON_CONTAINS(gallery_images, CAST(? AS JSON)))
            ))
      UNION ALL
      SELECT 'Artikel Berita' as source, title_id as label FROM posts WHERE cover_image = ? OR og_image = ?
      UNION ALL
      SELECT 'Merek' as source, name as label FROM brands WHERE logo_url = ?
      UNION ALL
      SELECT 'Galeri Tentang Kami' as source, title_id as label FROM about_gallery_slides WHERE image_url = ?
      UNION ALL
      SELECT 'Pengaturan' as source, setting_key as label FROM settings WHERE setting_value = ?
    `;
    const params = [
      urlTarget, urlTarget,
      urlTarget,
      urlTarget, urlTarget, jsonUrlParam, hasId ? 1 : 0, idJsonParam,
      urlTarget, urlTarget,
      urlTarget,
      urlTarget,
      urlTarget
    ];
    return await query(sql, params);
  },

  async checkUsageBatch(mediaItems) {
    if (!Array.isArray(mediaItems) || mediaItems.length === 0) return new Map();
    const { usageMap, urlToIds, idSet, urls } = buildUsageLookup(mediaItems);
    if (usageMap.size === 0) return usageMap;
    const rows = await queryBatchUsageRows(urls);
    applyBatchUsageRows(rows, usageMap, urlToIds, idSet);
    return usageMap;
  }
};

export default mediaModel;

