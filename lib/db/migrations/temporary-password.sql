BEGIN;
ALTER TABLE users ADD COLUMN IF NOT EXISTS must_change_password boolean NOT NULL DEFAULT false;
ALTER TABLE users ADD COLUMN IF NOT EXISTS temporary_password_expires_at timestamptz;
CREATE TABLE IF NOT EXISTS password_reset_audit (
  id varchar PRIMARY KEY,
  actor_id varchar REFERENCES users(id) ON DELETE SET NULL,
  target_id varchar REFERENCES users(id) ON DELETE SET NULL,
  event varchar NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
COMMIT;
