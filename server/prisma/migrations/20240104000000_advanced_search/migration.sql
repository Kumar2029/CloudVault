-- Enable pg_trgm extension for fuzzy search
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- Add search vector column
ALTER TABLE "File" ADD COLUMN "searchVector" tsvector;

-- Populate search vector
UPDATE "File" SET "searchVector" = to_tsvector('english', coalesce("originalName", '') || ' ' || coalesce(array_to_string(tags, ' '), ''));

-- Create GIN index on search vector
CREATE INDEX "File_searchVector_idx" ON "File" USING GIN ("searchVector");

-- Create trigram index for fuzzy name search
CREATE INDEX "File_originalName_trgm_idx" ON "File" USING GIN ("originalName" gin_trgm_ops);

-- Create function to auto-update search vector
CREATE OR REPLACE FUNCTION file_search_vector_update() RETURNS trigger AS $$
BEGIN
  NEW."searchVector" := to_tsvector('english', coalesce(NEW."originalName", '') || ' ' || coalesce(array_to_string(NEW.tags, ' '), ''));
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Create trigger
CREATE TRIGGER file_search_vector_trigger
  BEFORE INSERT OR UPDATE OF "originalName", "tags" ON "File"
  FOR EACH ROW EXECUTE FUNCTION file_search_vector_update();
