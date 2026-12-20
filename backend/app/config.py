import os

DATABASE_URL = os.environ.get("DATABASE_URL", "postgresql://vault:vault@localhost:5434/vault")
SESSION_TTL_HOURS = int(os.environ.get("SESSION_TTL_HOURS", "12"))

# Used to answer /prelogin for unknown emails with a stable fake salt (see security.fake_salt)
PRELOGIN_SECRET = os.environ.get("PRELOGIN_SECRET", "dev-only-change-me")
DEFAULT_KDF_ITERATIONS = 600_000

# Comma-separated list of frontend origins allowed to call the API
CORS_ORIGINS = [
    o.strip()
    for o in os.environ.get("CORS_ORIGINS", "http://localhost:5173").split(",")
    if o.strip()
]

# Failed logins allowed per email inside the window before answering 429
LOGIN_MAX_FAILURES = int(os.environ.get("LOGIN_MAX_FAILURES", "5"))
LOGIN_WINDOW_MINUTES = int(os.environ.get("LOGIN_WINDOW_MINUTES", "15"))
