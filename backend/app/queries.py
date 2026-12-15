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
