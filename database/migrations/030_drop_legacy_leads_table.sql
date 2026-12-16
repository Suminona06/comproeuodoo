-- Migration: 030_drop_legacy_leads_table.sql
-- Description: Remove legacy leads table (replaced by inquiries) (T-602)

DROP TABLE IF EXISTS leads;
