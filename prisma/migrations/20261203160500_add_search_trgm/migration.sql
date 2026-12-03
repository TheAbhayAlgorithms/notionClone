-- Enable pg_trgm extension for typo-tolerant search fallback
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- Trigram GIN index on pages.title for fast ILIKE & similarity() fallback
CREATE INDEX IF NOT EXISTS pages_title_trgm_idx ON pages USING GIN (title gin_trgm_ops);
