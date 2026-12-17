const MULTER_ERROR_MESSAGES = {
  LIMIT_FILE_SIZE: 'Ukuran berkas melebihi batas maksimal yang diizinkan.',
  LIMIT_FILE_COUNT: 'Jumlah berkas yang diunggah melebihi batas maksimal.',
  LIMIT_UNEXPECTED_FILE: 'Field berkas yang diunggah tidak sesuai atau melebihi batas.',
  LIMIT_PART_COUNT: 'Jumlah bagian formulir melebihi batas yang diizinkan.',
  LIMIT_FIELD_KEY: 'Nama field formulir terlalu panjang.',
  LIMIT_FIELD_VALUE: 'Nilai field formulir terlalu panjang.',
  LIMIT_FIELD_COUNT: 'Jumlah field formulir melebihi batas yang diizinkan.'
};

export class AppValidationError extends Error {
  constructor(message, statusCode = 400, options) {
    super(message, options);
    this.name = 'AppValidationError';
    this.isValidationError = true;
    this.statusCode = statusCode;
  }
}

export function isSafeClientError(err) {
  if (!err || typeof err !== 'object') return false;
  if (err.isValidationError === true) return true;
  if (err.name === 'SettingValidationError') return true;
  return err.name === 'MulterError';
}

function getSafeClientMessage(err) {
  if (err.name === 'MulterError') {
    return MULTER_ERROR_MESSAGES[err.code]
      || 'Gagal memproses berkas yang diunggah. Pastikan format dan ukuran sesuai.';
  }
  return typeof err.message === 'string' ? err.message.trim() : '';
}

export function resolveAdminErrorMessage(err, fallbackMessage, prefix = '') {
  if (!isSafeClientError(err)) return fallbackMessage;
  const safeMsg = getSafeClientMessage(err);
  if (!safeMsg) return fallbackMessage;
  return prefix ? `${prefix}${safeMsg}` : safeMsg;
}

export function resolveAdminErrorStatus(err) {
  if (!isSafeClientError(err)) return 500;
  const code = err.statusCode;
  return Number.isInteger(code) && code >= 400 && code < 500 ? code : 400;
}
