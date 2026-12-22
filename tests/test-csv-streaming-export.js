import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { describe, it } from 'node:test';
import { pool } from '../config/database.js';
import { streamCsvResponse } from '../utils/csvExporter.js';
import inquiryModel from '../models/inquiryModel.js';
import productModel from '../models/productModel.js';
import inquiryController from '../controllers/admin/inquiryController.js';
import productController from '../controllers/admin/productController.js';
import {
  CSV_EXPORT_BATCH_SIZE,
  CSV_EXPORT_MAX_ROWS,
  prepareInquiryCsvStream
} from '../services/inquiryService.js';
import {
  PRODUCT_CSV_BATCH_SIZE,
  PRODUCT_CSV_MAX_ROWS,
  prepareProductCsvStream
} from '../services/productCrudService.js';

function createStreamMockRes({ backpressureOnWrite = -1, destroyAfterWrite = -1 } = {}) {
  const res = new EventEmitter();
  res.headers = {};
  res.headersSent = false;
  res.destroyed = false;
  res.writableEnded = false;
  res.redirectedTo = null;
  res.chunks = [];
  res.writeCalls = 0;
  res.endCalls = 0;

  res.setHeader = (name, val) => {
    res.headers[name.toLowerCase()] = val;
  };
  res.redirect = (url) => {
    res.redirectedTo = url;
    return res;
  };
  res.write = (chunk) => {
    if (res.destroyed || res.writableEnded) {
      throw new Error('Cannot write after response destroyed or ended');
    }
    res.headersSent = true;
    res.writeCalls += 1;
    res.chunks.push(chunk);
    if (destroyAfterWrite > 0 && res.writeCalls === destroyAfterWrite) {
      res.destroyed = true;
    }
    if (backpressureOnWrite > 0 && res.writeCalls === backpressureOnWrite) {
      return false;
    }
    return true;
  };
  res.end = (chunk) => {
    if (chunk !== undefined) res.write(chunk);
    res.endCalls += 1;
    res.writableEnded = true;
  };
  return res;
}

describe('Streaming CSV Export Unit Tests (T-649, DB-free)', () => {
  describe('1. streamCsvResponse (utils/csvExporter.js)', () => {
    it('1a. writes UTF-8 BOM, headers, multi-batch chunks, RFC 4180 escaping, and formula neutralization', async () => {
      const res = createStreamMockRes();
      const columns = [
        { label: 'Nama', key: 'nama' },
        { label: 'Catatan', key: 'catatan' },
        { label: 'Formula', key: 'formula' }
      ];
      const triggers = ['=SUM(1,2)', '+62811', '-10%', '@cmd', '\ttab', '\rcr', '  =1+1'];

      async function* rows() {
        yield { nama: 'Plastik 12" x 15"', catatan: 'Jakarta, ID\nBaris 2', formula: triggers[0] };
        for (let i = 1; i < triggers.length; i += 1) {
          yield { nama: `Row ${i}`, catatan: null, formula: triggers[i] };
        }
      }

      await streamCsvResponse(res, 'laporan-uji', columns, rows());

      assert.equal(res.headers['content-type'], 'text/csv; charset=utf-8');
      assert.equal(res.headers['content-disposition'], 'attachment; filename="laporan-uji.csv"');
      assert.equal(res.headers['cache-control'], 'no-store');
      assert.equal(res.headers.pragma, 'no-cache');
      assert.equal(res.headers.expires, '0');
      assert.equal(res.writableEnded, true);
      assert.equal(res.endCalls, 1);

      assert.equal(res.chunks.length, 1 + triggers.length);
      assert.equal(res.chunks[0], '\uFEFF"Nama","Catatan","Formula"');
      assert.equal(
        res.chunks[1],
        '\r\n"Plastik 12"" x 15""","Jakarta, ID\nBaris 2","\'=SUM(1,2)"'
      );
      for (let i = 1; i < triggers.length; i += 1) {
        assert.ok(res.chunks[i + 1].endsWith(`"'${triggers[i]}"`), `Expected formula trigger neutralized: ${triggers[i]}`);
      }
    });

    it('1b. waits for drain event when res.write returns false (backpressure)', async () => {
      const res = createStreamMockRes({ backpressureOnWrite: 2 });
      let yielded = 0;

      async function* rows() {
        for (let i = 1; i <= 3; i += 1) {
          yielded += 1;
          yield { id: i };
        }
      }

      const streamPromise = streamCsvResponse(res, 'bp.csv', [{ label: 'ID', key: 'id' }], rows());
      await new Promise((resolve) => setImmediate(resolve));

      assert.equal(res.writeCalls, 2);
      assert.equal(yielded, 1);
      assert.equal(res.writableEnded, false);

      res.emit('drain');
      await streamPromise;

      assert.equal(res.writeCalls, 4);
      assert.equal(yielded, 3);
      assert.equal(res.writableEnded, true);
    });

    it('1c. stops consuming async generator safely when res.destroyed becomes true', async () => {
      const res = createStreamMockRes({ destroyAfterWrite: 2 });
      let yielded = 0;

      async function* rows() {
        for (let i = 1; i <= 10; i += 1) {
          yielded += 1;
          yield { id: i };
        }
      }

      await streamCsvResponse(res, 'destroyed.csv', [{ label: 'ID', key: 'id' }], rows());

      assert.equal(res.writeCalls, 2);
      assert.equal(yielded, 2);
      assert.equal(res.endCalls, 0);

      const resClose = createStreamMockRes({ backpressureOnWrite: 2 });
      let yieldedClose = 0;
      async function* rowsClose() {
        for (let i = 1; i <= 5; i += 1) {
          yieldedClose += 1;
          yield { id: i };
        }
      }
      const closePromise = streamCsvResponse(resClose, 'close.csv', [{ label: 'ID', key: 'id' }], rowsClose());
      await new Promise((resolve) => setImmediate(resolve));
      resClose.destroyed = true;
      resClose.emit('close');
      await closePromise;

      assert.equal(resClose.writeCalls, 2);
      assert.equal(yieldedClose, 1);
      assert.equal(resClose.endCalls, 0);
    });
  });

  describe('2. Inquiry CSV Streaming (services/inquiryService.js)', () => {
    it('2a. paginates with lastId cursor, enforces maxRows cap, and whitelists status', async () => {
      assert.equal(CSV_EXPORT_BATCH_SIZE, 200);
      assert.equal(CSV_EXPORT_MAX_ROWS, 10000);

      const dataset = Array.from({ length: 8 }, (_, idx) => ({
        id: 100 - idx,
        name: `Client ${idx + 1}`,
        status: 'ditolak'
      }));
      const calls = [];
      const mockModel = {
        async findExportBatch({ status, lastId, limit }) {
          calls.push({ status, lastId, limit });
          const filtered = lastId === null ? dataset : dataset.filter((row) => row.id < lastId);
          return filtered.slice(0, limit);
        }
      };

      const { filename, columns, rowStream } = prepareInquiryCsvStream(
        { status: 'ditolak' },
        { inquiryModel: mockModel, batchSize: 2, maxRows: 5, date: new Date('2026-12-22T00:00:00Z') }
      );
      const collected = [];
      for await (const row of rowStream) collected.push(row);

      assert.equal(filename, 'inquiries-rfq-euodoo-2026-12-22.csv');
      assert.equal(columns.length, 12);
      assert.deepEqual(collected.map((r) => r.id), [100, 99, 98, 97, 96]);
      assert.deepEqual(calls, [
        { status: 'ditolak', lastId: null, limit: 2 },
        { status: 'ditolak', lastId: 99, limit: 2 },
        { status: 'ditolak', lastId: 97, limit: 1 }
      ]);

      const invalidCalls = [];
      const invalidStream = prepareInquiryCsvStream(
        { status: 'invalid_status' },
        {
          inquiryModel: {
            async findExportBatch(args) {
              invalidCalls.push(args);
              return [];
            }
          }
        }
      );
      for await (const _row of invalidStream.rowStream) {
        assert.fail('Should not yield any rows');
      }
      assert.equal(invalidCalls[0].status, null);
    });
  });

  describe('3. Product CSV Streaming (services/productCrudService.js & models/productModel.js)', () => {
    it('3a. runs pass 1 dynamic column union, pass 2 multi-size yield, and caps rows at maxRows', async () => {
      assert.equal(PRODUCT_CSV_BATCH_SIZE, 200);
      assert.equal(PRODUCT_CSV_MAX_ROWS, 10000);

      const products = [
        {
          id: 1,
          slug: 'hdpe-a',
          name_id: 'HDPE A',
          name_en: 'HDPE A EN',
          status: 'published',
          main_image: '/uploads/products/a.webp',
          category_name_id: null,
          size_table: {
            columns: [{ id: 'col_1', label: 'Lebar' }, { id: 'col_2', label: 'Panjang' }],
            rows: [{ col_1: '30', col_2: '50' }, { col_1: '40', col_2: '60' }]
          }
        },
        {
          id: 2,
          slug: 'hdpe-b',
          name_id: 'HDPE B',
          name_en: 'HDPE B EN',
          status: 'draft',
          main_image: null,
          category_name_id: 'Kantong',
          size_table: null
        },
        {
          id: 5,
          slug: 'hdpe-c',
          name_id: 'HDPE C',
          name_en: 'HDPE C EN',
          status: 'published',
          main_image: '/uploads/products/c.webp',
          category_name_id: 'Roll',
          size_table: {
            columns: [{ id: 'col_1', label: 'lebar' }, { id: 'col_2', label: 'Tebal' }],
            rows: [{ col_1: '50', col_2: '45' }, { col_1: '60', col_2: '55' }]
          }
        }
      ];

      const sizeCalls = [];
      const exportCalls = [];
      const mockProductModel = {
        async findSizeTableBatch({ lastId, limit }) {
          sizeCalls.push({ lastId, limit });
          return products
            .filter((p) => p.size_table !== null && p.id > lastId)
            .slice(0, limit)
            .map((p) => ({ id: p.id, size_table: p.size_table }));
        },
        async findExportBatch({ lastId, limit }) {
          exportCalls.push({ lastId, limit });
          return products
            .filter((p) => p.id > lastId)
            .slice(0, limit)
            .map((p) => ({ ...p, image_url: p.main_image || '' }));
        }
      };

      const { filename, columns, rowStream } = await prepareProductCsvStream({
        productModel: mockProductModel,
        batchSize: 1,
        maxRows: 4,
        date: new Date('2026-12-22T00:00:00Z')
      });
      const out = [];
      for await (const row of rowStream) out.push(row);

      assert.equal(filename, 'katalog-produk-euodoo-2026-12-22.csv');
      assert.equal(columns.length, 13);
      assert.deepEqual(columns.slice(10).map((c) => c.label), ['Lebar', 'Panjang', 'Tebal']);
      assert.equal(out.length, 4);
      assert.equal(out[0].category_name_id, 'Tidak Berkategori');
      assert.equal(out[0].image_url, '/uploads/products/a.webp');
      assert.equal(out[0].__dyn_tebal, '');
      assert.equal(out[2].slug, 'hdpe-b');
      assert.equal(out[2].image_url, '');
      assert.equal(out[2].category_name_id, 'Kantong');
      assert.equal(out[3].slug, 'hdpe-c');
      assert.equal(out[3].__dyn_lebar, '50');
      assert.equal(out[3].__dyn_tebal, '45');
      assert.equal(out[3].__dyn_panjang, '');

      assert.deepEqual(sizeCalls, [
        { lastId: 0, limit: 1 },
        { lastId: 1, limit: 1 },
        { lastId: 5, limit: 1 }
      ]);
      assert.deepEqual(exportCalls, [
        { lastId: 0, limit: 1 },
        { lastId: 1, limit: 1 },
        { lastId: 2, limit: 1 }
      ]);
    });

    it('3b. productModel keyset queries omit heavy columns (description_*, gallery_images, variants, jsonld, meta_*)', async () => {
      const capturedSql = [];
      const origQuery = pool.query;
      pool.query = async (sql, params) => {
        capturedSql.push({ sql, params });
        if (sql.includes('p.main_image')) {
          return [[{ id: 7, main_image: '/uploads/products/p7.webp' }]];
        }
        return [[{ id: 7, size_table: null }]];
      };

      try {
        await productModel.findSizeTableBatch({ lastId: 3, limit: 50 });
        const exported = await productModel.findExportBatch({ lastId: 3, limit: 50 });

        assert.equal(exported[0].image_url, '/uploads/products/p7.webp');
        assert.equal(capturedSql.length, 2);

        const sizeSql = capturedSql[0].sql;
        assert.match(sizeSql, /SELECT\s+id,\s*size_table/i);
        assert.match(sizeSql, /WHERE\s+size_table\s+IS\s+NOT\s+NULL\s+AND\s+id\s*>\s*\?/i);
        assert.deepEqual(capturedSql[0].params, [3, 50]);

        const exportSql = capturedSql[1].sql;
        assert.deepEqual(capturedSql[1].params, [3, 50]);
        for (const forbidden of ['SELECT p.*', 'description_id', 'description_en', 'gallery_images', 'variants', 'jsonld', 'meta_']) {
          assert.equal(exportSql.includes(forbidden), false, `Export query must not include ${forbidden}`);
        }
      } finally {
        pool.query = origQuery;
      }
    });
  });

  describe('4. Controller Error Guards (headersSent)', () => {
    it('4a. inquiryController.exportCsv redirects when first batch fails and calls res.end() on mid-stream failure', async () => {
      const origFindExportBatch = inquiryModel.findExportBatch;
      try {
        // !headersSent branch: failure occurs during initial batch prefetch before headers are sent
        inquiryModel.findExportBatch = async () => {
          throw new Error('DB fail batch 1');
        };
        const resBefore = createStreamMockRes();
        await inquiryController.exportCsv({ query: {} }, resBefore);
        assert.equal(resBefore.headersSent, false);
        assert.ok(resBefore.redirectedTo?.startsWith('/admin/inquiries?error='));
        assert.equal(resBefore.endCalls, 0);

        // headersSent branch: batch 1 returns full 200 rows, then batch 2 throws mid-stream
        let calls = 0;
        inquiryModel.findExportBatch = async () => {
          calls += 1;
          if (calls === 1) {
            return Array.from({ length: CSV_EXPORT_BATCH_SIZE }, (_, idx) => ({
              id: 500 - idx,
              name: `User ${idx}`,
              status: 'baru'
            }));
          }
          throw new Error('DB fail mid-stream');
        };
        const resAfter = createStreamMockRes();
        await inquiryController.exportCsv({ query: {} }, resAfter);
        assert.equal(resAfter.headersSent, true);
        assert.equal(resAfter.redirectedTo, null);
        assert.equal(resAfter.writableEnded, true);
      } finally {
        inquiryModel.findExportBatch = origFindExportBatch;
      }
    });

    it('4b. productController.exportCsv redirects when pass 1 or first export batch fails and calls res.end() mid-stream', async () => {
      const origSizeBatch = productModel.findSizeTableBatch;
      const origExportBatch = productModel.findExportBatch;
      try {
        productModel.findSizeTableBatch = async () => {
          throw new Error('DB fail pass 1');
        };
        const resBefore = createStreamMockRes();
        await productController.exportCsv({}, resBefore);
        assert.ok(resBefore.redirectedTo?.startsWith('/admin/products?error='));
        assert.equal(resBefore.endCalls, 0);

        productModel.findSizeTableBatch = async () => [];
        productModel.findExportBatch = async () => {
          throw new Error('DB fail pass 2 batch 1');
        };
        const resFirstBatchFail = createStreamMockRes();
        await productController.exportCsv({}, resFirstBatchFail);
        assert.equal(resFirstBatchFail.headersSent, false);
        assert.ok(resFirstBatchFail.redirectedTo?.startsWith('/admin/products?error='));
        assert.equal(resFirstBatchFail.endCalls, 0);

        let exportCalls = 0;
        productModel.findExportBatch = async () => {
          exportCalls += 1;
          if (exportCalls === 1) {
            return Array.from({ length: PRODUCT_CSV_BATCH_SIZE }, (_, idx) => ({
              id: idx + 1,
              slug: `p-${idx + 1}`,
              name_id: `Produk ${idx + 1}`,
              name_en: `Product ${idx + 1}`,
              status: 'published',
              size_table: null
            }));
          }
          throw new Error('DB fail mid-stream');
        };
        const resAfter = createStreamMockRes();
        await productController.exportCsv({}, resAfter);
        assert.equal(resAfter.headersSent, true);
        assert.equal(resAfter.redirectedTo, null);
        assert.equal(resAfter.writableEnded, true);
      } finally {
        productModel.findSizeTableBatch = origSizeBatch;
        productModel.findExportBatch = origExportBatch;
      }
    });
  });
});
