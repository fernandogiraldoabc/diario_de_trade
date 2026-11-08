BEGIN;
CREATE TABLE IF NOT EXISTS rt_categories (
  id serial PRIMARY KEY,
  name text NOT NULL CHECK(length(btrim(name)) BETWEEN 1 AND 100),
  active boolean NOT NULL DEFAULT true,
  position integer NOT NULL DEFAULT 0 CHECK(position BETWEEN 0 AND 10000)
);
CREATE UNIQUE INDEX IF NOT EXISTS rt_category_name ON rt_categories(lower(btrim(name)));
INSERT INTO rt_categories(name,position) VALUES('Contexto',0),('Barra',1) ON CONFLICT DO NOTHING;
CREATE TABLE IF NOT EXISTS rt_events (
  id serial PRIMARY KEY,
  category_id integer NOT NULL REFERENCES rt_categories(id) ON DELETE RESTRICT,
  name text NOT NULL CHECK(length(btrim(name)) BETWEEN 1 AND 200),
  kind text NOT NULL CHECK(kind IN ('boolean','integer','decimal','text','choice')),
  reminder text NOT NULL DEFAULT '' CHECK(length(reminder)<=2000),
  unit text NOT NULL DEFAULT '' CHECK(length(unit)<=40),
  minimum double precision,
  maximum double precision,
  options jsonb NOT NULL DEFAULT '[]'::jsonb CHECK(jsonb_typeof(options)='array'),
  active boolean NOT NULL DEFAULT true,
  position integer NOT NULL DEFAULT 0 CHECK(position BETWEEN 0 AND 10000),
  version integer NOT NULL DEFAULT 1,
  CHECK(minimum IS NULL OR maximum IS NULL OR minimum<=maximum)
);
CREATE UNIQUE INDEX IF NOT EXISTS rt_event_name ON rt_events(category_id,lower(btrim(name)));
CREATE TABLE IF NOT EXISTS rt_entries (
  id uuid PRIMARY KEY,
  student_id varchar NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  date date NOT NULL,
  event_id integer NOT NULL REFERENCES rt_events(id) ON DELETE RESTRICT,
  snapshot jsonb NOT NULL CHECK(jsonb_typeof(snapshot)='object'),
  value text NOT NULL CHECK(length(btrim(value)) BETWEEN 1 AND 2000),
  revision integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS rt_entries_day ON rt_entries(student_id,date,created_at,id);
CREATE INDEX IF NOT EXISTS rt_entries_event ON rt_entries(event_id);
COMMIT;
