CREATE TABLE IF NOT EXISTS users (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email                text NOT NULL UNIQUE CHECK (email = lower(email)),
  -- Key derivation parameters: public, the browser needs them to derive the keys at login
  kdf_salt             text NOT NULL,
  kdf_iterations       integer NOT NULL CHECK (kdf_iterations >= 100000),
  -- Argon2 hash of the auth key. Never the password, never the auth key itself
  auth_hash            text NOT NULL,
  -- Vault key encrypted with the user's encryption key: the server cannot open it
  vault_key_iv         text NOT NULL,
  vault_key_ciphertext text NOT NULL,
  created_at           timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS sessions (
  -- SHA-256 of the session token: a stolen database gives no usable sessions
  token_hash text PRIMARY KEY,
  user_id    uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS sessions_user_idx ON sessions (user_id);

CREATE TABLE IF NOT EXISTS items (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  -- Everything about the item (title, username, password, url, notes) is inside the ciphertext
  iv         text NOT NULL,
  ciphertext text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS items_user_idx ON items (user_id);

CREATE TABLE IF NOT EXISTS login_failures (
    id         bigserial PRIMARY KEY,
    email      text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS login_failures_email_idx ON login_failures (email, created_at);
