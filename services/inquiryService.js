import inquiryModel, { INQUIRY_STATUSES } from '../models/inquiryModel.js';
import { formatSelectedVariantsText } from './productVariantService.js';
import { parseBulkIds } from '../utils/bulkIdsHelper.js';

export { INQUIRY_STATUSES };
export const ALLOWED_PER_PAGE = [10, 25, 50, 100];
export const DEFAULT_PER_PAGE = 10;
export const CSV_EXPORT_BATCH_SIZE = 200;
export const CSV_EXPORT_MAX_ROWS = 10000;

export const EMPTY_INQUIRY_STATS = {
  total: 0,
  baru: 0,
  dibaca: 0,
  ditindaklanjuti: 0,
  ditolak: 0
};

export const INQUIRY_CSV_COLUMNS = [
  { label: 'ID Inquiry', key: 'id' },
  { label: 'Waktu Masuk', key: (r) => new Date(r.created_at).toLocaleString('id-ID') },
  { label: 'Nama Klien (PIC)', key: 'name' },
  { label: 'Perusahaan', key: (r) => r.company || '-' },
  { label: 'Alamat Email', key: 'email' },
  { label: 'Nomor Telepon / WhatsApp', key: 'phone' },
  { label: 'Produk Terkait', key: (r) => r.product_name_id || 'Umum' },
  { label: 'Varian Produk', key: (r) => r.selected_variants_text || formatSelectedVariantsText(r.selected_variants, 'id') || '-' },
  { label: 'Pesan / Rincian Kebutuhan', key: 'message' },
  { label: 'Status', key: 'status' },
  { label: 'Catatan Internal Admin', key: (r) => r.admin_notes || '-' },
  { label: 'Alamat IP Pengirim', key: 'ip_address' }
];

const asString = (val) => (typeof val === 'string' ? val : '');

export function isValidInquiryStatus(status) {
  const trimmed = asString(status).trim();
  return INQUIRY_STATUSES.includes(trimmed);
}

export function normalizeInquiryFilterStatus(rawStatus) {
  const trimmed = asString(rawStatus).trim();
  return INQUIRY_STATUSES.includes(trimmed) ? trimmed : 'all';
}

export function normalizeExportStatus(rawStatus) {
  const trimmed = asString(rawStatus).trim();
  return INQUIRY_STATUSES.includes(trimmed) ? trimmed : null;
}

export function normalizePerPage(rawPerPage) {
  const parsed = parseInt(rawPerPage, 10);
  return ALLOWED_PER_PAGE.includes(parsed) ? parsed : DEFAULT_PER_PAGE;
}

export function clampPageNumber(rawPage, totalPages) {
  const parsed = parseInt(rawPage, 10);
  if (Number.isNaN(parsed) || parsed < 1) return 1;
  return Math.min(parsed, Math.max(1, totalPages));
}

export function normalizeInquiryQuery(rawQuery) {
  const query = rawQuery || {};
  return {
    status: normalizeInquiryFilterStatus(query.status),
    search: asString(query.search),
    perPage: normalizePerPage(query.per_page),
    rawPage: query.page
  };
}

export function buildEmptyInquiryListData(error = 'Gagal memuat data inquiry.') {
  return {
    inquiries: [],
    totalCount: 0,
    stats: { ...EMPTY_INQUIRY_STATS },
    currentStatus: 'all',
    searchQuery: '',
    currentPage: 1,
    perPage: DEFAULT_PER_PAGE,
    totalPages: 1,
    error
  };
}

export async function getInquiryListData(rawQuery, deps = {}) {
  const model = deps.inquiryModel || inquiryModel;
  const { status, search, perPage, rawPage } = normalizeInquiryQuery(rawQuery);

  const [totalCount, stats] = await Promise.all([
    model.countAll({ status, search }),
    model.getStats()
  ]);

  const totalPages = Math.max(1, Math.ceil(totalCount / perPage));
  const currentPage = clampPageNumber(rawPage, totalPages);
  const offset = (currentPage - 1) * perPage;
  const inquiries = await model.findAll({ status, search, limit: perPage, offset });

  return {
    inquiries,
    totalCount,
    stats,
    currentStatus: status,
    searchQuery: search,
    currentPage,
    perPage,
    totalPages
  };
}

export async function getInquiryDetailAndMarkRead(id, deps = {}) {
  const model = deps.inquiryModel || inquiryModel;
  const inquiry = await model.findById(id);
  if (!inquiry) {
    return { status: 'not_found', error: 'Inquiry tidak ditemukan.' };
  }

  if (inquiry.status === 'baru') {
    await model.updateStatus(inquiry.id, 'dibaca');
    inquiry.status = 'dibaca';
  }
  return { status: 'ok', inquiry };
}

function resolveTargetStatus(rawStatus, currentStatus) {
  const trimmed = asString(rawStatus).trim();
  return trimmed || currentStatus;
}

export async function updateInquiryStatus(id, rawBody, deps = {}) {
  const model = deps.inquiryModel || inquiryModel;
  const body = rawBody || {};
  const inquiry = await model.findById(id);
  if (!inquiry) {
    return { status: 'not_found', error: 'Inquiry tidak ditemukan.' };
  }

  const targetStatus = resolveTargetStatus(body.status, inquiry.status);
  if (!isValidInquiryStatus(targetStatus)) {
    return { status: 'validation_error', error: 'Status inquiry tidak valid.' };
  }

  await model.updateStatus(id, targetStatus, body.admin_notes);
  return {
    status: 'ok',
    newStatus: targetStatus,
    message: 'Status berhasil diperbarui.'
  };
}

export async function deleteInquiry(id, deps = {}) {
  const model = deps.inquiryModel || inquiryModel;
  const inquiry = await model.findById(id);
  if (!inquiry) {
    return { status: 'not_found', error: 'Inquiry tidak ditemukan.' };
  }

  await model.delete(id);
  return { status: 'ok', message: 'Inquiry berhasil dihapus.' };
}

export async function bulkDeleteInquiries(rawBody, deps = {}) {
  const model = deps.inquiryModel || inquiryModel;
  const parsed = parseBulkIds(rawBody);
  if (parsed.status !== 'ok') {
    return { status: 'validation_error', error: parsed.error, message: parsed.error };
  }

  const ids = parsed.ids;
  const existing = await model.findByIds(ids);
  if (!Array.isArray(existing) || existing.length === 0) {
    return {
      status: 'not_found',
      error: 'Inquiry yang dipilih tidak ditemukan.',
      message: 'Inquiry yang dipilih tidak ditemukan.'
    };
  }

  const foundSet = new Set(existing.map((item) => item.id));
  const targetIds = existing.map((item) => item.id);
  const skippedIds = ids.filter((id) => !foundSet.has(id));
  const deletedCount = await model.deleteMany(targetIds);
  const stats = await model.getStats();

  return {
    status: 'ok',
    deletedCount,
    requestedCount: ids.length,
    skippedIds,
    stats,
    message: `${deletedCount} inquiry berhasil dihapus.`
  };
}

export function buildInquiryCsvFilename(date = new Date()) {
  return `inquiries-rfq-euodoo-${date.toISOString().slice(0, 10)}.csv`;
}

async function* createInquiryRowStream(model, status, batchSize, maxRows) {
  let lastId = null;
  let yielded = 0;

  while (yielded < maxRows) {
    const limit = Math.min(batchSize, maxRows - yielded);
    const batch = await model.findExportBatch({ status, lastId, limit });
    if (!Array.isArray(batch) || batch.length === 0) return;

    const slice = batch.slice(0, maxRows - yielded);
    yield* slice;
    yielded += slice.length;
    lastId = slice[slice.length - 1].id;
    if (batch.length < limit) return;
  }
}

export function prepareInquiryCsvStream(rawQuery, deps = {}) {
  const model = deps.inquiryModel || inquiryModel;
  const status = normalizeExportStatus(rawQuery?.status);
  const batchSize = deps.batchSize || CSV_EXPORT_BATCH_SIZE;
  const maxRows = deps.maxRows || CSV_EXPORT_MAX_ROWS;
  return {
    filename: buildInquiryCsvFilename(deps.date),
    columns: INQUIRY_CSV_COLUMNS,
    rowStream: createInquiryRowStream(model, status, batchSize, maxRows)
  };
}

export async function getInquiryCsvExportPayload(rawQuery, deps = {}) {
  const model = deps.inquiryModel || inquiryModel;
  const status = normalizeExportStatus(rawQuery?.status);
  const inquiries = await model.findAll({ status });
  return {
    filename: buildInquiryCsvFilename(deps.date),
    columns: INQUIRY_CSV_COLUMNS,
    inquiries
  };
}

export default {
  INQUIRY_STATUSES,
  ALLOWED_PER_PAGE,
  DEFAULT_PER_PAGE,
  CSV_EXPORT_BATCH_SIZE,
  CSV_EXPORT_MAX_ROWS,
  EMPTY_INQUIRY_STATS,
  INQUIRY_CSV_COLUMNS,
  isValidInquiryStatus,
  normalizeInquiryFilterStatus,
  normalizeExportStatus,
  normalizePerPage,
  clampPageNumber,
  normalizeInquiryQuery,
  buildEmptyInquiryListData,
  getInquiryListData,
  getInquiryDetailAndMarkRead,
  updateInquiryStatus,
  deleteInquiry,
  bulkDeleteInquiries,
  buildInquiryCsvFilename,
  prepareInquiryCsvStream,
  getInquiryCsvExportPayload
};
