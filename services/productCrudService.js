import productModel, { normalizeSizeTable } from '../models/productModel.js';
import productCategoryModel from '../models/productCategoryModel.js';
import slugRedirectModel from '../models/slugRedirectModel.js';
import mediaModel from '../models/mediaModel.js';
import { processAndSaveWebP } from '../middleware/uploadMiddleware.js';
import storage from '../config/storage.js';
import { invalidateSitemapCache } from '../utils/sitemapGenerator.js';
import { parseBulkIds } from '../utils/bulkIdsHelper.js';
import { deleteOrphanUploadFile } from './bannerService.js';
import { parseDynamicSizeTable, getProductsWithSizeTable, buildProductCsvExport, buildProductCsvColumns, registerProductDynamicColumns, mapProductSizeExportRows } from './productSizeTableService.js';
import { createSlug, validateProductFields, parseProductListFilters, resolveGalleryItems, buildProductCreateData, buildProductUpdateData } from './productService.js';

export const PRODUCT_CSV_BATCH_SIZE = 200;
export const PRODUCT_CSV_MAX_ROWS = 10000;

const NOOP_MEDIA_MODEL = { isRegisteredByUrl: async () => false, checkUsage: async () => [] };
const NOOP_SLUG_REDIRECT_MODEL = { createRedirect: async () => false, deleteByEntity: async () => true, deleteByEntityIds: async () => true };

const DEFAULT_DEPS = {
  productModel, productCategoryModel, slugRedirectModel, mediaModel,
  processAndSaveWebP, storage, deleteOrphanUploadFile, invalidateSitemapCache,
  getProductsWithSizeTable, resolveGalleryItems
};

function useDeps(deps) {
  if (!deps) return DEFAULT_DEPS;
  const merged = { ...DEFAULT_DEPS, ...deps };
  if (!deps.mediaModel && deps.productModel) merged.mediaModel = NOOP_MEDIA_MODEL;
  if (!deps.slugRedirectModel && deps.productModel) merged.slugRedirectModel = NOOP_SLUG_REDIRECT_MODEL;
  return merged;
}

export function buildEmptyProductListData(error = 'Gagal memuat katalog produk.') {
  return {
    products: [],
    categories: [],
    selectedCategory: null,
    selectedStatus: null,
    searchQuery: null,
    currentPage: 1,
    perPage: 10,
    totalPages: 1,
    totalCount: 0,
    error
  };
}

export async function getAdminProductList(rawQuery, deps = {}) {
  const d = useDeps(deps);
  const filters = parseProductListFilters(rawQuery);
  const [totalCount, categories] = await Promise.all([
    d.productModel.countAll({ categoryId: filters.categoryId, status: filters.status, search: filters.search }),
    d.productCategoryModel.findAll({ activeOnly: false })
  ]);

  const totalPages = Math.max(1, Math.ceil(totalCount / filters.perPage));
  const currentPage = Math.min(filters.parsedPage, totalPages);
  const products = await d.productModel.findAll({
    categoryId: filters.categoryId, status: filters.status, search: filters.search,
    limit: filters.perPage, offset: (currentPage - 1) * filters.perPage
  });

  return {
    filters,
    categories,
    products,
    selectedCategory: filters.categoryId,
    selectedStatus: filters.status,
    searchQuery: filters.search || '',
    currentPage,
    perPage: filters.perPage,
    totalPages,
    totalCount
  };
}

async function collectDynamicColumnsStream(model, batchSize, maxProducts) {
  const map = new Map();
  let lastId = 0;
  let scanned = 0;
  while (scanned < maxProducts) {
    const limit = Math.min(batchSize, maxProducts - scanned);
    const batch = await model.findSizeTableBatch({ lastId, limit });
    if (!Array.isArray(batch) || batch.length === 0) break;
    for (const product of batch) registerProductDynamicColumns(map, product);
    scanned += batch.length;
    lastId = batch[batch.length - 1].id;
    if (batch.length < limit) break;
  }
  return map;
}

function expandProductBatchRows(batch, dynamicColumnsMap, maxCount) {
  const out = [];
  for (const product of batch) {
    const rows = mapProductSizeExportRows(product, dynamicColumnsMap);
    const take = maxCount - out.length;
    out.push(...(rows.length > take ? rows.slice(0, take) : rows));
    if (out.length >= maxCount) break;
  }
  return out;
}

async function* createProductRowStream(model, dynamicColumnsMap, batchSize, maxRows) {
  let lastId = 0;
  let yielded = 0;
  while (yielded < maxRows) {
    const limit = Math.min(batchSize, maxRows - yielded);
    const batch = await model.findExportBatch({ lastId, limit });
    if (!Array.isArray(batch) || batch.length === 0) return;
    const rows = expandProductBatchRows(batch, dynamicColumnsMap, maxRows - yielded);
    yield* rows;
    yielded += rows.length;
    lastId = batch[batch.length - 1].id;
    if (batch.length < limit) return;
  }
}

export async function prepareProductCsvStream(deps = {}) {
  const d = useDeps(deps);
  const date = d.date || new Date();
  const batchSize = d.batchSize || PRODUCT_CSV_BATCH_SIZE;
  const maxRows = d.maxRows || PRODUCT_CSV_MAX_ROWS;
  const dynamicColumnsMap = await collectDynamicColumnsStream(d.productModel, batchSize, maxRows);
  const filename = `katalog-produk-euodoo-${date.toISOString().slice(0, 10)}.csv`;
  return {
    filename,
    columns: buildProductCsvColumns(dynamicColumnsMap),
    rowStream: createProductRowStream(d.productModel, dynamicColumnsMap, batchSize, maxRows)
  };
}

export async function getProductCsvExportPayload(deps = {}) {
  const d = useDeps(deps);
  const date = d.date || new Date();
  const products = await d.productModel.findAll();
  const { columns, rows } = buildProductCsvExport(products);
  const filename = `katalog-produk-euodoo-${date.toISOString().slice(0, 10)}.csv`;
  return { filename, columns, rows };
}

export async function getProductCreateFormData(deps = {}) {
  const d = useDeps(deps);
  const [categories, productsList] = await Promise.all([
    d.productCategoryModel.findAll({ activeOnly: true }),
    d.getProductsWithSizeTable()
  ]);
  return { categories, productsList: productsList || [] };
}

export async function getProductSizeTableColumns(id, deps = {}) {
  const d = useDeps(deps);
  const product = await d.productModel.findById(id);
  if (!product) return { status: 'not_found', error: 'Produk tidak ditemukan' };

  const sizeTable = normalizeSizeTable(product.size_table);
  const columns = (sizeTable.columns || []).map((c, idx) => ({
    id: `col_${idx + 1}`,
    label: c.label || ''
  }));
  return { status: 'ok', columns };
}

function extractSafeValidationError(err, fallback = 'Data produk tidak valid.') {
  if (err && err.name === 'Error' && typeof err.message === 'string' && err.message) {
    return err.message;
  }
  return fallback;
}

function tryParseSizeTable(body) {
  try {
    return { value: parseDynamicSizeTable(body) };
  } catch (err) {
    return { error: extractSafeValidationError(err, 'Format tabel ukuran produk tidak valid.') };
  }
}

function resolveTrimmedImage(rawImageUrl) {
  if (rawImageUrl === undefined) return undefined;
  if (rawImageUrl === null || typeof rawImageUrl !== 'string') return null;
  return rawImageUrl.trim() || null;
}

async function validateProductSlug(productModelRef, slug, excludeId = null) {
  if (!slug) {
    return 'Slug produk tidak valid. Gunakan huruf atau angka pada nama produk.';
  }
  if (await productModelRef.isSlugTaken(slug, excludeId)) {
    return `Slug produk "${slug}" sudah digunakan oleh produk lain. Silakan ubah nama produk.`;
  }
  return null;
}

export async function createAdminProduct(rawBody, file, deps = {}) {
  const d = useDeps(deps);
  const body = rawBody == null ? {} : rawBody;
  const validation = validateProductFields(body, { requireNameId: true });
  if (validation.error) return { status: 'validation_error', error: validation.error };

  const sizeTableResult = tryParseSizeTable(body);
  if (sizeTableResult.error) return { status: 'validation_error', error: sizeTableResult.error };

  const candidateSlug = createSlug(body.name_id.trim());
  const slugError = await validateProductSlug(d.productModel, candidateSlug);
  if (slugError) return { status: 'validation_error', error: slugError };

  const imageUrl = file
    ? await d.processAndSaveWebP(file.buffer, 'products')
    : (resolveTrimmedImage(body.image_url) ?? null);

  const id = await d.productModel.create(
    buildProductCreateData(body, { ...validation, imageUrl, sizeTable: sizeTableResult.value })
  );
  d.invalidateSitemapCache();
  return { status: 'ok', id, message: 'Produk baru berhasil ditambahkan.' };
}

export async function getProductEditFormData(id, deps = {}) {
  const d = useDeps(deps);
  const [product, categories] = await Promise.all([
    d.productModel.findById(id),
    d.productCategoryModel.findAll({ activeOnly: false })
  ]);
  if (!product) return { status: 'not_found', error: 'Produk tidak ditemukan.' };

  product.gallery_items = await d.resolveGalleryItems(product.gallery_images);
  const productsList = await d.getProductsWithSizeTable(product.id);
  return { status: 'ok', product, categories, productsList: productsList || [] };
}

async function cleanupReplacedImage(oldUrl, nextUrl, d) {
  const imageChanged = nextUrl !== undefined && nextUrl !== oldUrl;
  if (oldUrl && imageChanged) {
    await d.deleteOrphanUploadFile(oldUrl, { storage: d.storage, mediaModel: d.mediaModel });
  }
}

function tryBuildProductUpdate(body, product, validation) {
  try {
    return { data: buildProductUpdateData(body, product, validation) };
  } catch (err) {
    return { error: extractSafeValidationError(err, 'Data pembaruan produk tidak valid.') };
  }
}

async function resolveNextProductImage(body, file, d) {
  if (file) return d.processAndSaveWebP(file.buffer, 'products');
  return resolveTrimmedImage(body.image_url);
}

async function finalizeProductUpdate(product, nextSlug, nextImageUrl, d) {
  if (nextSlug && product.slug && nextSlug !== product.slug) {
    await d.slugRedirectModel.createRedirect('product', product.id, product.slug, nextSlug);
  }
  await cleanupReplacedImage(product.image_url, nextImageUrl, d);
  d.invalidateSitemapCache();
}

export async function updateAdminProduct(id, rawBody, file, deps = {}) {
  const d = useDeps(deps);
  const body = rawBody == null ? {} : rawBody;
  const product = await d.productModel.findById(id);
  if (!product) return { status: 'not_found', error: 'Produk tidak ditemukan.' };

  const validation = validateProductFields(body);
  if (validation.error) return { status: 'validation_error', error: validation.error };

  const built = tryBuildProductUpdate(body, product, validation);
  if (built.error) return { status: 'validation_error', error: built.error };

  const slugError = await validateProductSlug(d.productModel, built.data.slug, id);
  if (slugError) return { status: 'validation_error', error: slugError };

  const nextImageUrl = await resolveNextProductImage(body, file, d);
  if (nextImageUrl !== undefined) built.data.image_url = nextImageUrl;

  await d.productModel.update(id, built.data);
  await finalizeProductUpdate(product, built.data.slug, nextImageUrl, d);
  return { status: 'ok', message: 'Produk berhasil diperbarui.' };
}

export async function deleteAdminProduct(id, deps = {}) {
  const d = useDeps(deps);
  const product = await d.productModel.findById(id);
  if (!product) return { status: 'not_found', error: 'Produk tidak ditemukan.' };

  await d.productModel.delete(id);
  await d.slugRedirectModel.deleteByEntity('product', id);
  const oldImageUrl = product.image_url || product.main_image;
  if (oldImageUrl) {
    await d.deleteOrphanUploadFile(oldImageUrl, { storage: d.storage, mediaModel: d.mediaModel });
  }
  d.invalidateSitemapCache();
  return { status: 'ok', message: 'Produk berhasil dihapus.' };
}

export async function bulkDeleteAdminProducts(rawBody, deps = {}) {
  const d = useDeps(deps);
  const parsed = parseBulkIds(rawBody);
  if (parsed.status !== 'ok') {
    return { status: 'validation_error', error: parsed.error, message: parsed.error };
  }

  const ids = parsed.ids;
  const existing = await d.productModel.findByIds(ids);
  if (!Array.isArray(existing) || existing.length === 0) {
    return { status: 'not_found', error: 'Produk yang dipilih tidak ditemukan.', message: 'Produk yang dipilih tidak ditemukan.' };
  }

  const foundSet = new Set(existing.map((item) => item.id));
  const targetIds = existing.map((item) => item.id);
  const skippedIds = ids.filter((id) => !foundSet.has(id));
  const deletedCount = await d.productModel.deleteMany(targetIds);
  await d.slugRedirectModel.deleteByEntityIds('product', targetIds);

  const uniqueImages = [...new Set(existing.map((item) => item.image_url || item.main_image).filter(Boolean))];
  await Promise.all(
    uniqueImages.map((imgUrl) => d.deleteOrphanUploadFile(imgUrl, { storage: d.storage, mediaModel: d.mediaModel }))
  );
  d.invalidateSitemapCache();

  return {
    status: 'ok',
    deletedCount,
    requestedCount: ids.length,
    skippedIds,
    message: `${deletedCount} produk berhasil dihapus.`
  };
}

export default {
  PRODUCT_CSV_BATCH_SIZE, PRODUCT_CSV_MAX_ROWS, buildEmptyProductListData,
  getAdminProductList, prepareProductCsvStream, getProductCsvExportPayload,
  getProductCreateFormData, getProductSizeTableColumns, createAdminProduct,
  getProductEditFormData, updateAdminProduct, deleteAdminProduct, bulkDeleteAdminProducts
};
