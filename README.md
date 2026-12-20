# zk-vault

[![CI](https://github.com/oussamaalouatelmzoury/zk-vault/actions/workflows/ci.yml/badge.svg)](https://github.com/oussamaalouatelmzoury/zk-vault/actions/workflows/ci.yml)
[![Deploy frontend](https://github.com/oussamaalouatelmzoury/zk-vault/actions/workflows/pages.yml/badge.svg)](https://github.com/oussamaalouatelmzoury/zk-vault/actions/workflows/pages.yml)
[![Release](https://img.shields.io/github/v/release/oussamaalouatelmzoury/zk-vault)](https://github.com/oussamaalouatelmzoury/zk-vault/releases)
[![License: MIT](https://img.shields.io/github/license/oussamaalouatelmzoury/zk-vault)](LICENSE)

![Python](https://img.shields.io/badge/Python-3.13-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-009688?logo=fastapi&logoColor=white)
![Vue](https://img.shields.io/badge/Vue-3-4FC08D?logo=vuedotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-17-4169E1?logo=postgresql&logoColor=white)
![Playwright](https://img.shields.io/badge/tested_with-Playwright-2EAD33?logo=playwright&logoColor=white)

A zero-knowledge password manager. Everything is encrypted in the browser with the Web Crypto API; the server only ever stores ciphertext and never sees the master password or the keys derived from it.

![zk-vault demo: register, add items with generated passwords and 2FA, search, copy, lock and unlock](docs/demo.gif)

**Live demo:** https://oussamaalouatelmzoury.github.io/zk-vault/
**API docs:** https://zk-vault-api-bqnp.onrender.com/docs

> The API runs on Render's free plan and sleeps when idle: the first request can take up to a minute.
> This is a portfolio project. Do not store real passwords in the demo.

## Stack

| Layer    | Technology                                                                   |
| -------- | ---------------------------------------------------------------------------- |
| Frontend | Vue 3, TypeScript, Vite, Pinia, Vue Router, Web Crypto API                   |
| Backend  | Python 3.13, FastAPI, asyncpg, Argon2id (argon2-cffi)                        |
| Database | PostgreSQL 17 (Neon in production, Docker locally)                           |
| Testing  | Vitest (crypto, TOTP, backups), pytest against a real Postgres, Playwright   |
| CI/CD    | GitHub Actions, Render (API), GitHub Pages (frontend)                        |

## How it works

```mermaid
flowchart LR
    P[Master password] -->|PBKDF2-SHA256<br/>600,000 iterations + salt| M[Master key]
    M -->|HKDF 'zk-vault/auth'| A[Auth key]
    M -->|HKDF 'zk-vault/encryption'| E[Encryption key]
    A -->|sent to server,<br/>stored as Argon2id hash| S[(Server)]
    E -->|AES-GCM wrap| VK[Vault key]
    VK -->|wrapped copy| S
    VK -->|AES-GCM, random IV per item| I[Encrypted items]
    I --> S
```

1. **Key derivation.** The master password is stretched with PBKDF2-SHA256 (600,000 iterations, the current OWASP recommendation) and a random 16-byte salt per user. HKDF then splits the result into two independent keys.
2. **Authentication.** Only the *auth key* is sent to the server, which hashes it again with Argon2id. A database leak gives an attacker neither the password nor anything that decrypts the vault.
3. **Encryption.** A random AES-256 *vault key* encrypts every item. It is stored on the server wrapped (AES-GCM) by the *encryption key*, which never leaves the browser and is created as non-extractable.
4. **Items.** Each item is serialised to JSON and encrypted with AES-GCM using a fresh 12-byte IV. The authentication tag means any tampering is detected on decryption.
5. **Two-factor codes.** Items can hold a TOTP secret (base32 or an `otpauth://` link). The codes are computed in the browser with HMAC from the Web Crypto API (RFC 6238), and the secret is encrypted with the rest of the item.
6. **Changing the master password** re-wraps the same vault key with keys derived from the new password. No item has to be re-encrypted, and every existing session is revoked.
7. **Deleting the account** requires the master password again and removes the user, every session and every item.
8. **Backups.** Exports are a single JSON file encrypted with AES-GCM under a key derived (PBKDF2, 600,000 iterations) from a backup password chosen at export time, independent of the master password. Imports accept those backups or CSV exports from Chrome, Edge, Firefox, Bitwarden and 1Password; everything is encrypted in the browser before it is uploaded.

## Threat model

### What the server knows

| Stored on the server                                                   | Readable by the server? |
| ---------------------------------------------------------------------- | ----------------------- |
| Email address                                                          | Yes                     |
| KDF salt and iteration count                                           | Yes (not secret)        |
| Argon2id hash of the auth key                                          | Yes, but not reversible |
| Wrapped vault key                                                      | No                      |
| Item contents (titles, usernames, passwords, URLs, notes, 2FA secrets) | No                      |
| Number of items, their sizes and timestamps                            | Yes                     |

### Protected against

- **Database leak.** An attacker gets ciphertext and Argon2id hashes. To read anything they must guess the master password, paying PBKDF2 (600,000 iterations) for every guess.
- **Curious or compromised server (passive).** The server never receives the master password, the master key or the encryption key, so it cannot decrypt the vault. An end-to-end test records every request the browser sends and checks that none of them contains plaintext.
- **Network eavesdropping.** TLS in production, and the password itself is never transmitted.
- **Tampering with stored data.** AES-GCM authentication makes decryption fail if a single bit of an item or of the wrapped vault key is changed.
- **User enumeration.** `/prelogin` returns a stable fake salt for unknown emails; a wrong key and an unknown email get the same error; verification runs against a dummy hash so timing is equal.
- **Online brute force.** After 5 failed logins for an email within 15 minutes the API answers `429` with `Retry-After`. Unknown emails are counted the same way, so the limit does not reveal which accounts exist.
- **Accessing other users' data (IDOR).** Every item query is scoped by the session's user id; foreign items return 404, not 403.
- **Session theft after the fact.** Tokens are random, stored only as SHA-256 hashes, expire after 12 hours and are revoked on logout or password change. A stolen token alone cannot change the password or delete the account: both require the master password.
- **XSS and injected scripts.** A strict Content-Security-Policy (`script-src 'self'`, `connect-src` limited to the API) and no use of `v-html`.
- **Unattended device.** The vault auto-locks after 5 minutes of inactivity and copied secrets are cleared from the clipboard after 30 seconds. Keys live only in memory: reloading the page locks the vault.
- **Leaked or tampered backups.** A backup file is useless without its backup password, and any change to it makes decryption fail. Imported files are treated as untrusted: their KDF parameters are bounded and every item is validated.

### Not protected against

- **A malicious server delivering modified JavaScript.** This is inherent to every web-based zero-knowledge app: you trust the code the site serves you. Browser extensions or desktop apps with signed releases reduce this risk.
- **A compromised device** (malware, keyloggers, malicious browser extensions).
- **Weak master or backup passwords.** Key stretching slows down guessing but cannot save a password that is easy to guess. A 12-character minimum is enforced for both.
- **Forgotten master passwords.** There is no recovery by design: nobody, including the server, can decrypt the vault without it.
- **Metadata.** The server can see the email, the number of items, their approximate sizes and when they change.
- **Targeted lockout.** The login limit is per email, so someone who knows your email can keep your account locked for 15 minutes at a time. They still cannot get in.
- **2FA in the same vault.** Storing TOTP secrets next to the passwords is convenient, but whoever unlocks the vault gets both factors. Keep 2FA for critical accounts (email, bank) in a separate authenticator app.
- **CSV files on disk.** Exports from other password managers are plaintext. zk-vault encrypts them on import, but the original file stays on your disk until you delete it.

## API

| Method | Path                       | Description                                               |
| ------ | -------------------------- | --------------------------------------------------------- |
| POST   | `/v1/auth/prelogin`        | KDF salt and iterations for an email (fake for unknown)   |
| POST   | `/v1/auth/register`        | Create an account with the auth key and wrapped vault key |
| POST   | `/v1/auth/login`           | Session token plus the wrapped vault key (rate limited)   |
| POST   | `/v1/auth/logout`          | Revoke the current session                                |
| GET    | `/v1/auth/me`              | Current user                                              |
| POST   | `/v1/auth/change-password` | Rotate salt, auth key and vault key wrapping              |
| DELETE | `/v1/auth/account`         | Delete the account, its sessions and items (GDPR erasure) |
| GET    | `/v1/items`                | List encrypted items                                      |
| POST   | `/v1/items`                | Store an encrypted item                                   |
| PUT    | `/v1/items/{id}`           | Replace an encrypted item                                 |
| DELETE | `/v1/items/{id}`           | Delete an item                                            |
| GET    | `/health`                  | Liveness and database check                               |

Authentication uses `Authorization: Bearer <token>` rather than cookies: the frontend and the API are on different origins, and bearer tokens avoid CSRF entirely. Backups need no endpoint of their own: export and import happen in the browser on top of the item API.

## Running locally

Requirements: Docker, Python 3.13, Node 22 (see `.nvmrc`).

```bash
# Database (port 5434)
docker compose up -d db

# Backend on http://localhost:8000
cd backend
python -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt -r requirements-dev.txt
fastapi dev app/main.py

# Frontend on http://localhost:5173
cd frontend
npm install
npm run dev
```

| Variable               | Default                                         | Purpose                                  |
| ---------------------- | ----------------------------------------------- | ---------------------------------------- |
| `DATABASE_URL`         | `postgresql://vault:vault@localhost:5434/vault` | PostgreSQL connection                    |
| `CORS_ORIGINS`         | `http://localhost:5173`                         | Comma-separated allowed frontend origins |
| `PRELOGIN_SECRET`      | `dev-only-change-me`                            | HMAC key for fake salts                  |
| `SESSION_TTL_HOURS`    | `12`                                            | Session lifetime                         |
| `LOGIN_MAX_FAILURES`   | `5`                                             | Failed logins per email before `429`     |
| `LOGIN_WINDOW_MINUTES` | `15`                                            | Window for counting failed logins        |
| `VITE_API_URL`         | `http://localhost:8000`                         | API used by the frontend                 |

## Tests

```bash
# Backend: integration tests against the Docker database
cd backend && pytest -v

# Frontend: crypto, password generator, TOTP, backups and CSV import
cd frontend && npm run test:unit -- --run

# End to end: real browser, real API, real database
cd frontend && npx playwright install chromium && npm run test:e2e
```

The backend tests cover the full auth flow, the user-enumeration defences, login rate limiting, password change, account deletion, item isolation between users, input validation and security headers. The frontend tests cover key derivation, wrapping, re-wrapping, encryption round-trips, tamper detection, the password generator, TOTP against the RFC 6238 test vectors, encrypted backups (wrong password, modified file, hostile parameters) and CSV parsing for each supported password manager.

The end-to-end tests drive Chromium through registration, items, the generator, TOTP (checked against an independent implementation), lock and reload, clipboard clearing and auto-lock (with a simulated clock), password change, account deletion, and exporting a backup from one account and importing it into another. Two tests check that no plaintext (master password, titles, usernames, passwords or 2FA secrets) ever leaves the browser: one records every request to the API, the other reads the downloaded backup file.

CI runs linting (ruff), type checking (vue-tsc), the three test suites and a production build on every pull request. `main` is protected and only accepts changes through pull requests with green checks.

The demo GIF above is recorded by a Playwright script as well: `npm run demo:record` in `frontend/`.

## Project structure

```
backend/
  app/
    routers/       auth and items endpoints
    security.py    Argon2id, session tokens, fake salts
    queries.py     SQL
    schema.sql     tables, created at startup under an advisory lock
  tests/
docs/              demo GIF and screenshots
frontend/
  demo/            Playwright script that records the demo GIF
  e2e/             Playwright end-to-end tests
  src/
    crypto/        key derivation, wrapping, item encryption, generator, TOTP
    backup/        encrypted backups and CSV import
    api/           typed API client
    stores/        session (keys in memory) and decrypted vault
    composables/   auto-lock and clipboard clearing
    components/    item form, live 2FA code, backup panel
    views/         auth, vault and settings
```

## Roadmap

- Argon2id in the browser (WebAssembly) instead of PBKDF2
- Browser extension with autofill

## License

[MIT](LICENSE)
