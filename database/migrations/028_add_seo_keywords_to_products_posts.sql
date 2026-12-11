-- Migration 028: Add SEO keyword columns (focus_keyphrase & secondary_keywords) to products and posts tables

-- 1. products.focus_keyphrase_id
SET @col_exists := (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'products' AND COLUMN_NAME = 'focus_keyphrase_id'
);
SET @sql := IF(@col_exists = 0,
  'ALTER TABLE products ADD COLUMN focus_keyphrase_id VARCHAR(100) NULL AFTER meta_description_en',
  'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- 2. products.focus_keyphrase_en
SET @col_exists := (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'products' AND COLUMN_NAME = 'focus_keyphrase_en'
);
SET @sql := IF(@col_exists = 0,
  'ALTER TABLE products ADD COLUMN focus_keyphrase_en VARCHAR(100) NULL AFTER focus_keyphrase_id',
  'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- 3. products.secondary_keywords_id
SET @col_exists := (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'products' AND COLUMN_NAME = 'secondary_keywords_id'
);
SET @sql := IF(@col_exists = 0,
  'ALTER TABLE products ADD COLUMN secondary_keywords_id VARCHAR(255) NULL AFTER focus_keyphrase_en',
  'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- 4. products.secondary_keywords_en
SET @col_exists := (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'products' AND COLUMN_NAME = 'secondary_keywords_en'
);
SET @sql := IF(@col_exists = 0,
  'ALTER TABLE products ADD COLUMN secondary_keywords_en VARCHAR(255) NULL AFTER secondary_keywords_id',
  'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- 5. posts.focus_keyphrase_id
SET @col_exists := (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'posts' AND COLUMN_NAME = 'focus_keyphrase_id'
);
SET @sql := IF(@col_exists = 0,
  'ALTER TABLE posts ADD COLUMN focus_keyphrase_id VARCHAR(100) NULL AFTER meta_description_en',
  'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- 6. posts.focus_keyphrase_en
SET @col_exists := (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'posts' AND COLUMN_NAME = 'focus_keyphrase_en'
);
SET @sql := IF(@col_exists = 0,
  'ALTER TABLE posts ADD COLUMN focus_keyphrase_en VARCHAR(100) NULL AFTER focus_keyphrase_id',
  'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- 7. posts.secondary_keywords_id
SET @col_exists := (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'posts' AND COLUMN_NAME = 'secondary_keywords_id'
);
SET @sql := IF(@col_exists = 0,
  'ALTER TABLE posts ADD COLUMN secondary_keywords_id VARCHAR(255) NULL AFTER focus_keyphrase_en',
  'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- 8. posts.secondary_keywords_en
SET @col_exists := (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'posts' AND COLUMN_NAME = 'secondary_keywords_en'
);
SET @sql := IF(@col_exists = 0,
  'ALTER TABLE posts ADD COLUMN secondary_keywords_en VARCHAR(255) NULL AFTER secondary_keywords_id',
  'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
