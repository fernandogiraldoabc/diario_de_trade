BEGIN;
CREATE TABLE IF NOT EXISTS comparison_references (
  date date PRIMARY KEY,
  potential_cents bigint CHECK (potential_cents BETWEEN 0 AND 100000000000),
  swings integer CHECK (swings BETWEEN 0 AND 10000),
  scalps integer CHECK (scalps BETWEEN 0 AND 10000),
  updated_by varchar REFERENCES users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS comparison_weeks (
  student_id varchar NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  week_start date NOT NULL CHECK (extract(isodow FROM week_start) = 1),
  risk_cents bigint CHECK (risk_cents > 0 AND risk_cents <= 100000000000),
  PRIMARY KEY (student_id, week_start)
);
CREATE TABLE IF NOT EXISTS comparison_days (
  student_id varchar NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  date date NOT NULL CHECK (extract(isodow FROM date) BETWEEN 1 AND 5),
  analyst_swings integer CHECK (analyst_swings BETWEEN 0 AND 10000),
  analyst_scalps integer CHECK (analyst_scalps BETWEEN 0 AND 10000),
  trader_swings integer CHECK (trader_swings BETWEEN 0 AND 10000),
  trader_scalps integer CHECK (trader_scalps BETWEEN 0 AND 10000),
  notes text NOT NULL DEFAULT '' CHECK (length(notes) <= 10000),
  chart_path text,
  result_cents bigint CHECK (result_cents BETWEEN -100000000000 AND 100000000000),
  result_source text CHECK (result_source IN ('print', 'manual')),
  result_source_path text,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (student_id, date)
);
CREATE TABLE IF NOT EXISTS comparison_uploads (
  id uuid PRIMARY KEY,
  owner_id varchar NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  object_path text NOT NULL,
  content_type text NOT NULL,
  size integer NOT NULL,
  expires_at timestamptz NOT NULL,
  consumed boolean NOT NULL DEFAULT false
);
CREATE TABLE IF NOT EXISTS comparison_extractions (
  id uuid PRIMARY KEY,
  student_id varchar NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  date date NOT NULL,
  source_path text NOT NULL,
  value_cents bigint NOT NULL,
  expires_at timestamptz NOT NULL
);
COMMIT;
