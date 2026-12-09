-- Migration: 027_remove_capabilities_module.sql
-- Description: Remove capabilities table, capabilities SEO meta settings, and capabilities key from global_cta_pages_json (T-540)

DROP TABLE IF EXISTS capabilities;

DELETE FROM settings
WHERE setting_key LIKE 'seo_meta_capabilities_%';

UPDATE settings
SET setting_value = JSON_REMOVE(setting_value, '$.capabilities')
WHERE setting_key = 'global_cta_pages_json'
  AND JSON_VALID(setting_value);
