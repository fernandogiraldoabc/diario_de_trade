-- Additive, PA-only migration. No existing tables/rows are changed.
BEGIN;
CREATE TABLE IF NOT EXISTS pa_tags (
  id serial PRIMARY KEY, name text NOT NULL,
  definition text NOT NULL DEFAULT '',
  created_by varchar NOT NULL REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT pa_tags_name_nonempty CHECK (length(btrim(name)) BETWEEN 1 AND 100)
);
CREATE UNIQUE INDEX IF NOT EXISTS pa_tags_normalized_name ON pa_tags (lower(btrim(name)));
CREATE TABLE IF NOT EXISTS pa_images (
  id serial PRIMARY KEY, title text NOT NULL,
  description text NOT NULL DEFAULT '', object_path text NOT NULL UNIQUE,
  created_by varchar NOT NULL REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT pa_images_title_nonempty CHECK (length(btrim(title)) BETWEEN 1 AND 200)
);
CREATE INDEX IF NOT EXISTS pa_images_recent ON pa_images (created_at, id);
CREATE TABLE IF NOT EXISTS pa_image_tags (
  image_id integer NOT NULL REFERENCES pa_images(id) ON DELETE CASCADE,
  tag_id integer NOT NULL REFERENCES pa_tags(id) ON DELETE RESTRICT,
  PRIMARY KEY (image_id, tag_id)
);
CREATE INDEX IF NOT EXISTS pa_image_tags_tag ON pa_image_tags (tag_id, image_id);
CREATE TABLE IF NOT EXISTS pa_uploads (
  id text PRIMARY KEY, object_path text NOT NULL UNIQUE,
  owner_id varchar NOT NULL REFERENCES users(id),
  content_type text NOT NULL, size integer NOT NULL,
  consumed_at timestamptz, expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS pa_uploads_expiry ON pa_uploads (expires_at);
CREATE TABLE IF NOT EXISTS pa_file_cleanup (
  object_path text PRIMARY KEY, delete_after timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS pa_file_cleanup_due ON pa_file_cleanup (delete_after);
-- Deferred check permits atomic replacement of tag associations, but no saved
-- image may commit without at least one tag (also protects future DB writers).
CREATE OR REPLACE FUNCTION pa_require_image_tag() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE image_key integer;
BEGIN
  IF TG_TABLE_NAME = 'pa_images' THEN image_key := NEW.id;
  ELSE image_key := OLD.image_id;
  END IF;
  IF EXISTS (SELECT 1 FROM pa_images WHERE id=image_key)
     AND NOT EXISTS (SELECT 1 FROM pa_image_tags WHERE image_id=image_key) THEN
    RAISE EXCEPTION 'PA image requires a tag' USING ERRCODE='23514';
  END IF;
  RETURN NULL;
END;
$$;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname='pa_image_requires_tag' AND tgrelid='pa_images'::regclass) THEN
    CREATE CONSTRAINT TRIGGER pa_image_requires_tag AFTER INSERT OR UPDATE ON pa_images
      DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION pa_require_image_tag();
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_trigger WHERE tgname='pa_image_keeps_tag' AND tgrelid='pa_image_tags'::regclass) THEN
    CREATE CONSTRAINT TRIGGER pa_image_keeps_tag AFTER DELETE OR UPDATE ON pa_image_tags
      DEFERRABLE INITIALLY DEFERRED FOR EACH ROW EXECUTE FUNCTION pa_require_image_tag();
  END IF;
END;
$$;
COMMIT;
