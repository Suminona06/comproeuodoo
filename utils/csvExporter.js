/**
 * Utility to export datasets to standard RFC 4180 CSV format
 * PT Euodoo CMS v2.0
 */

/**
 * Escape a single CSV cell value
 * @param {any} val
 * @returns {string}
 */
export function escapeCsvValue(val) {
  if (val === null || val === undefined) {
    return '""';
  }
  let str = String(val);
  if (/^[\s]*[=+\-@\t\r]/.test(str)) {
    str = "'" + str;
  }
  str = str.replace(/"/g, '""');
  return `"${str}"`;
}

/**
 * Format a single row into an RFC 4180 CSV line
 * @param {Array<{label: string, key: string|Function}>} columns
 * @param {Object} row
 * @returns {string}
 */
export function formatCsvRow(columns, row) {
  return columns
    .map((col) => escapeCsvValue(typeof col.key === 'function' ? col.key(row) : row[col.key]))
    .join(',');
}

/**
 * Convert array of objects to CSV string
 * @param {Array<{label: string, key: string|Function}>} columns
 * @param {Array<Object>} rows
 * @returns {string}
 */
export function generateCsv(columns, rows) {
  const headerLine = columns.map((col) => escapeCsvValue(col.label)).join(',');
  const rowLines = rows.map((row) => formatCsvRow(columns, row));
  return [headerLine, ...rowLines].join('\r\n');
}

function setCsvHeaders(res, filename) {
  const safeFilename = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${safeFilename}"`);
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Pragma', 'no-cache');
  res.setHeader('Expires', '0');
}

function endIfWritable(res) {
  if (!res.destroyed && !res.writableEnded) {
    res.end();
  }
}

function writeChunkWithBackpressure(res, chunk) {
  if (res.destroyed || res.writableEnded) return Promise.resolve(false);
  const ok = res.write(chunk);
  if (ok !== false || typeof res.once !== 'function') return Promise.resolve(true);

  return new Promise((resolve) => {
    const cleanup = () => {
      res.off?.('drain', onDrain);
      res.off?.('close', onClose);
    };
    const onDrain = () => {
      cleanup();
      resolve(true);
    };
    const onClose = () => {
      cleanup();
      resolve(false);
    };
    res.once('drain', onDrain);
    res.once('close', onClose);
  });
}

/**
 * Send in-memory CSV response to Express res
 * @param {import('express').Response} res
 * @param {string} filename
 * @param {Array<{label: string, key: string|Function}>} columns
 * @param {Array<Object>} rows
 */
export function sendCsvResponse(res, filename, columns, rows) {
  const csvContent = generateCsv(columns, rows);
  setCsvHeaders(res, filename);

  // UTF-8 BOM so Excel opens with proper UTF-8 encoding
  res.write('\uFEFF');
  res.end(csvContent);
}

/**
 * Stream CSV response row-by-row over an iterable/async iterable with backpressure handling
 * @param {import('express').Response} res
 * @param {string} filename
 * @param {Array<{label: string, key: string|Function}>} columns
 * @param {AsyncIterable<Object>|Iterable<Object>} rowIterable
 */
export async function streamCsvResponse(res, filename, columns, rowIterable) {
  setCsvHeaders(res, filename);
  const headerLine = columns.map((col) => escapeCsvValue(col.label)).join(',');
  const canContinue = await writeChunkWithBackpressure(res, `\uFEFF${headerLine}`);
  if (!canContinue) {
    endIfWritable(res);
    return;
  }

  for await (const row of rowIterable) {
    if (res.destroyed || res.writableEnded) return;
    const ok = await writeChunkWithBackpressure(res, `\r\n${formatCsvRow(columns, row)}`);
    if (!ok) return;
  }

  endIfWritable(res);
}

export default {
  escapeCsvValue,
  formatCsvRow,
  generateCsv,
  sendCsvResponse,
  streamCsvResponse
};
