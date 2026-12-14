import escapeHtml from 'escape-html';
import logger from '../utils/logger.js';

/**
 * 404 Not Found Middleware
 */
export const notFoundHandler = (req, res, next) => {
  const isJson = req.xhr || req.headers.accept?.includes('application/json') || req.path.startsWith('/api/');

  if (isJson) {
    return res.status(404).json({
      success: false,
      error: 'Resource not found',
      path: req.originalUrl
    });
  }

  res.status(404);
  try {
    return res.render('public/404', {
      title: 'Halaman Tidak Ditemukan | PT Euodoo Plastic',
      path: req.originalUrl
    });
  } catch (err) {
    return res.send(`
      <!DOCTYPE html>
      <html lang="id">
      <head>
        <meta charset="UTF-8">
        <meta name="robots" content="noindex, nofollow">
        <title>404 - Halaman Tidak Ditemukan | PT Euodoo Plastic</title>
        <style>
          body { font-family: sans-serif; display: flex; align-items: center; justify-content: center; height: 100vh; margin: 0; background: #f8fafc; color: #131b2e; }
          .container { text-align: center; padding: 2rem; }
          h1 { font-size: 3rem; color: #00755a; margin-bottom: 0.5rem; }
          p { font-size: 1.1rem; color: #424753; margin-bottom: 1.5rem; }
          a { display: inline-block; padding: 0.75rem 1.5rem; background: #00755a; color: #fff; text-decoration: none; border-radius: 6px; font-weight: 600; }
        </style>
      </head>
      <body>
        <div class="container">
          <h1>404</h1>
          <p>Halaman yang Anda tuju tidak ditemukan atau telah dipindahkan.</p>
          <a href="/">Kembali ke Beranda</a>
        </div>
      </body>
      </html>
    `);
  }
};

const MULTER_ERROR_MESSAGES = {
  LIMIT_FILE_SIZE: 'Ukuran berkas melebihi batas maksimal yang diizinkan.',
  LIMIT_FILE_COUNT: 'Jumlah berkas yang diunggah melebihi batas maksimal.',
  LIMIT_UNEXPECTED_FILE: 'Field berkas yang diunggah tidak sesuai atau melebihi batas.',
  LIMIT_PART_COUNT: 'Jumlah bagian formulir melebihi batas yang diizinkan.',
  LIMIT_FIELD_KEY: 'Nama field formulir terlalu panjang.',
  LIMIT_FIELD_VALUE: 'Nilai field formulir terlalu panjang.',
  LIMIT_FIELD_COUNT: 'Jumlah field formulir melebihi batas yang diizinkan.'
};

function resolveUploadClientError(err) {
  if (err?.name === 'MulterError') {
    return MULTER_ERROR_MESSAGES[err.code]
      || 'Gagal memproses berkas yang diunggah. Pastikan format dan ukuran sesuai.';
  }
  if (typeof err?.message === 'string' && err.message.startsWith('Format berkas ')) {
    return err.message;
  }
  return null;
}

function renderDevErrorHtml(statusCode, err, showDebugDetails, clientMessage = null) {
  const resolvedMessage = clientMessage
    || (showDebugDetails ? err.message : 'Terjadi kendala pada sistem kami. Tim teknis sedang menanganinya.');
  const safeMsg = escapeHtml(resolvedMessage);
  const safeStackHtml = showDebugDetails && err.stack ? `<pre>${escapeHtml(err.stack)}</pre>` : '';
  return `
    <!DOCTYPE html>
    <html lang="id">
    <head>
      <meta charset="UTF-8">
      <meta name="robots" content="noindex, nofollow">
      <title>${statusCode} - Terjadi Kesalahan | PT Euodoo Plastic</title>
      <style>
        body { font-family: sans-serif; display: flex; align-items: center; justify-content: center; height: 100vh; margin: 0; background: #f8fafc; color: #131b2e; }
        .container { text-align: center; padding: 2rem; max-width: 600px; }
        h1 { font-size: 3rem; color: #ba1a1a; margin-bottom: 0.5rem; }
        p { font-size: 1.1rem; color: #424753; margin-bottom: 1.5rem; }
        a { display: inline-block; padding: 0.75rem 1.5rem; background: #00755a; color: #fff; text-decoration: none; border-radius: 6px; font-weight: 600; }
        pre { text-align: left; background: #f1f5f9; padding: 1rem; border-radius: 6px; overflow-x: auto; font-size: 0.85rem; color: #131b2e; }
      </style>
    </head>
    <body>
      <div class="container">
        <h1>${statusCode}</h1>
        <p>${safeMsg}</p>
        ${safeStackHtml}
        <br>
        <a href="/">Kembali ke Beranda</a>
      </div>
    </body>
    </html>
  `;
}

function isJsonRequest(req) {
  return Boolean(req.xhr || req.headers.accept?.includes('application/json') || req.path.startsWith('/api/'));
}

function resolveJsonErrorMessage(uploadErrorMessage, err, showDebugDetails) {
  if (uploadErrorMessage) return uploadErrorMessage;
  return showDebugDetails ? err.message : 'Terjadi kesalahan internal pada server.';
}

/**
 * Global Error Handler Middleware
 */
export const errorHandler = (err, req, res, _next) => {
  const uploadErrorMessage = resolveUploadClientError(err);
  const statusCode = uploadErrorMessage ? 400 : (err.status || err.statusCode || 500);
  const showDebugDetails = process.env.NODE_ENV === 'development';

  logger.error(err.message, {
    status: statusCode,
    path: req.originalUrl,
    method: req.method,
    stack: err.stack
  });

  if (isJsonRequest(req)) {
    return res.status(statusCode).json({
      success: false,
      error: resolveJsonErrorMessage(uploadErrorMessage, err, showDebugDetails),
      ...(showDebugDetails && { stack: err.stack })
    });
  }

  return res.status(statusCode).send(renderDevErrorHtml(statusCode, err, showDebugDetails, uploadErrorMessage));
};
