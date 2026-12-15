import os

DATABASE_URL = os.environ.get("DATABASE_URL", "postgresql://vault:vault@localhost:5434/vault")
SESSION_TTL_HOURS = int(os.environ.get("SESSION_TTL_HOURS", "12"))
