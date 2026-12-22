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
      res.off?.('error', onClose);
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
    res.once('error', onClose);
  });
}

/**
 * Stream CSV response row-by-row over an iterable/async iterable with backpressure handling.
 * Prefetches the first row before sending headers so initial DB errors fail before HTTP 200.
 * @param {import('express').Response} res
 * @param {string} filename
 * @param {Array<{label: string, key: string|Function}>} columns
 * @param {AsyncIterable<Object>|Iterable<Object>} rowIterable
 */
export async function streamCsvResponse(res, filename, columns, rowIterable) {
  const getIterator = rowIterable[Symbol.asyncIterator] || rowIterable[Symbol.iterator];
  const iterator = getIterator.call(rowIterable);
  const first = await iterator.next();

  setCsvHeaders(res, filename);
  const headerLine = columns.map((col) => escapeCsvValue(col.label)).join(',');
  const canContinue = await writeChunkWithBackpressure(res, `\uFEFF${headerLine}`);
  if (!canContinue) {
    await iterator.return?.();
    endIfWritable(res);
    return;
  }

  let step = first;
  while (!step.done) {
    if (res.destroyed || res.writableEnded) {
      await iterator.return?.();
      return;
    }
    const ok = await writeChunkWithBackpressure(res, `\r\n${formatCsvRow(columns, step.value)}`);
    if (!ok) {
      await iterator.return?.();
      return;
    }
    step = await iterator.next();
  }

  endIfWritable(res);
}

export default {
  escapeCsvValue,
  formatCsvRow,
  streamCsvResponse
};
