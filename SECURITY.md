# Security Policy

## Reporting a vulnerability

Please do **not** open a public issue for security vulnerabilities.

Email the maintainers with reproduction steps and impact. We will acknowledge and work on a fix.

## Secrets

Never commit:

- `.env` / production credentials
- Tencent Captcha AppSecret, cloud access keys
- Database passwords, `SESSION_SECRET`
- TLS private keys

If a secret was pushed by mistake, rotate it at the provider immediately and purge it from git history.
