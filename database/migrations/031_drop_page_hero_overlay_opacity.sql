-- Migration 031: Drop obsolete overlay_opacity column from page_hero_banners (T-610)

SET @col_exists := (
  SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE()
    AND TABLE_NAME = 'page_hero_banners'
    AND COLUMN_NAME = 'overlay_opacity'
);
SET @sql := IF(@col_exists > 0,
  'ALTER TABLE page_hero_banners DROP COLUMN overlay_opacity',
  'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;
