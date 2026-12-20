USER_BY_EMAIL = """
SELECT id, kdf_salt, kdf_iterations, auth_hash, vault_key_iv, vault_key_ciphertext
FROM users WHERE email = $1
"""

INSERT_USER = """
INSERT INTO users (email, kdf_salt, kdf_iterations, auth_hash, vault_key_iv, vault_key_ciphertext)
VALUES ($1, $2, $3, $4, $5, $6)
ON CONFLICT (email) DO NOTHING
RETURNING id
"""

INSERT_SESSION = """
INSERT INTO sessions (token_hash, user_id, expires_at)
VALUES ($1, $2, now() + make_interval(hours => $3))
RETURNING expires_at
"""

USER_BY_SESSION = """
SELECT u.id, u.email, u.created_at
FROM sessions s JOIN users u ON u.id = s.user_id
WHERE s.token_hash = $1 AND s.expires_at > now()
"""

DELETE_SESSION = "DELETE FROM sessions WHERE token_hash = $1"

ITEM_COLUMNS = "id, iv, ciphertext, created_at, updated_at"

LIST_ITEMS = f"""
SELECT {ITEM_COLUMNS} FROM items
WHERE user_id = $1
ORDER BY created_at
"""

INSERT_ITEM = f"""
INSERT INTO items (user_id, iv, ciphertext)
VALUES ($1, $2, $3)
RETURNING {ITEM_COLUMNS}
"""

UPDATE_ITEM = f"""
UPDATE items SET iv = $3, ciphertext = $4, updated_at = now()
WHERE id = $1 AND user_id = $2
RETURNING {ITEM_COLUMNS}
"""

DELETE_ITEM = "DELETE FROM items WHERE id = $1 AND user_id = $2"

# Sessions and items go with it (ON DELETE CASCADE)
DELETE_USER = "DELETE FROM users WHERE id = $1"

AUTH_HASH_BY_ID = "SELECT auth_hash FROM users WHERE id = $1"

UPDATE_CREDENTIALS = """
UPDATE users
SET kdf_salt = $2, kdf_iterations = $3, auth_hash = $4,
    vault_key_iv = $5, vault_key_ciphertext = $6
WHERE id = $1
"""

DELETE_USER_SESSIONS = "DELETE FROM sessions WHERE user_id = $1"

RECENT_FAILURES = """
SELECT count(*) FROM login_failures
WHERE email = $1 AND created_at > now() - make_interval(mins => $2)
"""

INSERT_FAILURE = "INSERT INTO login_failures (email) VALUES ($1)"

CLEAR_FAILURES = "DELETE FROM login_failures WHERE email = $1"

PURGE_OLD_FAILURES = "DELETE FROM login_failures WHERE created_at < now() - interval '1 day'"
