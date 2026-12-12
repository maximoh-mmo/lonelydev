---
id: ashlar5
title: "🔔 Safe Outbound Webhooks in Rust: AES-256-GCM Secrets, SSRF Defense & a Transactional Outbox Worker"
seoTitle: "Safe Outbound Webhooks in Rust AES 256 GCM Secrets SSRF Defense and a Transactional Outbox Worker"
date: "2027-01-29"
category: "Software Engineering"
summary: "Deep-dives into Ashlar PM Milestone 6: encrypting stored webhook URLs and signing keys with AES-256-GCM, blocking SSRF at both validation and DNS resolution time, enforcing confidential board routing, and delivering Discord/Slack/Generic webhooks and SMTP email via a PostgreSQL SKIP LOCKED outbox worker."
project: "Ashlar PM"
tags: ["Rust", "Cryptography", "SSRF", "Webhooks", "PostgreSQL", "Distributed Systems"]
status: "scheduled"
isAutoTranslated: false
---

## Introduction

Outbound integrations—posting card assignments to Discord or Slack, firing signed generic webhooks, or sending optional SMTP invite emails—are one of the highest-risk features you can add to a self-hosted web app. Done carelessly, they turn your server into an **SSRF proxy**, leak confidential board events into public chat channels, store webhook tokens in plaintext, or stall HTTP request handlers whenever a downstream endpoint slows down.

Milestone 6 of **[Ashlar PM](https://github.com/grumpy-git-games/ashlar-pm)** solves all four problems cleanly in pure Rust.

---

## 1. Encrypting Webhook Secrets at Rest with `AES-256-GCM`

Webhook URLs for Discord and Slack contain embedded bearer tokens, and generic webhooks carry HMAC signing secrets. In `backend/src/outbound_crypto.rs`, Ashlar derives a domain-separated 256-bit key (`SHA-256("ashlar-m6-secret-v1:" || SESSION_SECRET)`) and encrypts every stored URL, signing secret, and queued SMTP email payload using **AES-256-GCM** with a fresh 12-byte `OsRng` nonce:

```rust
pub fn encrypt_secret(session_secret: &str, plaintext: &[u8]) -> AppResult<Vec<u8>> {
    let key = derive_secret_key(session_secret);
    let cipher = Aes256Gcm::new_from_slice(&key)
        .map_err(|e| AppError::Internal(format!("cipher init failed: {e}")))?;

    let mut nonce_bytes = [0u8; NONCE_LEN];
    rand::rngs::OsRng.fill_bytes(&mut nonce_bytes);
    let nonce = Nonce::from_slice(&nonce_bytes);

    let ciphertext = cipher
        .encrypt(nonce, plaintext)
        .map_err(|e| AppError::Internal(format!("secret encryption failed: {e}")))?;

    let mut out = Vec::with_capacity(NONCE_LEN + ciphertext.len());
    out.extend_from_slice(&nonce_bytes);
    out.extend_from_slice(&ciphertext);
    Ok(out)
}
```

Any bit-flip in the database fails GCM tag authentication on decrypt, UI responses only ever display masked previews (`https://discord.com/api/webhooks/1234…abcd`), and `mask_email()` redacts recipient addresses in delivery audit logs (`e***@example.com`).

---

## 2. Two-Stage SSRF Defense & Provider Allowlists

Validating a URL string once when a channel is created is not enough—a hostile domain can pass string checks and later resolve via DNS to `127.0.0.1` or cloud metadata (`169.254.169.254`), or reply with an HTTP `302` redirect to an internal service.

Ashlar defends against SSRF at **both** registration and delivery time:

1. **Strict Registration Validation (`validate_outbound_url`):** Requires `https://`, rejects embedded `user:pass@` credentials, blocks `localhost` / `.local` / `.internal` hostnames, enforces official host/path prefixes for `discord` (`discord.com/api/webhooks/...`) and `slack` (`hooks.slack.com/services/...`), and blocks every forbidden IPv4/IPv6 range (loopback, RFC1918 private, link-local/metadata, CGNAT `100.64.0.0/10`, IPv6 ULA `fc00::/7`, and IPv4-mapped `::ffff:127.0.0.1`).
2. **Pre-Flight DNS Check & Zero Redirects (`ReqwestWebhookTransport`):** Before sending, the HTTP client resolves the target host with `tokio::net::lookup_host()`, rejects the request if **any** returned IP matches `is_forbidden_ip()`, and runs with `reqwest::redirect::Policy::none()` and a 10-second timeout.

Generic webhooks are also signed with `X-Ashlar-Signature-256: sha256=<hmac_hex>` over the exact UTF-8 JSON bytes, while `sanitize_outbound_data()` recursively strips any payload keys containing `token`, `secret`, `password`, or `invite_path`.

---

## 3. Confidential Board Routing Isolation

A restricted HR or security board must **never** accidentally broadcast to an organization-wide `#general` Discord channel. Inside `enqueue_webhook_deliveries_tx()`, routing explicitly branches on `boards.visibility`:

* **`visibility = 'restricted'`:** Matches *only* channels explicitly scoped to that exact `board_id` (never org-wide `board_id IS NULL` channels).
* **`visibility = 'org'`:** Matches board-scoped or org-wide channels.
* **Missing board reference:** Fails closed and enqueues nothing.

---

## 4. Transactional Outbox Worker with `FOR UPDATE SKIP LOCKED`

To keep API requests fast and guarantee delivery even across restarts, outbound webhooks and optional `lettre` (Rustls TLS) SMTP emails are written into `outbound_deliveries` **inside the caller's SQL transaction**.

A background worker polls due deliveries cleanly without holding database locks across network I/O:

```rust
let claimed = sqlx::query_as::<_, ClaimedDeliveryRow>(
    r#"
    SELECT id, organization_id, channel_id, delivery_kind, event_type,
           payload, payload_encrypted, attempt_count, max_attempts
    FROM outbound_deliveries
    WHERE status IN ('pending', 'failed')
      AND next_attempt_at <= now()
    ORDER BY next_attempt_at ASC
    LIMIT 20
    FOR UPDATE SKIP LOCKED
    "#,
)
.fetch_all(&mut *tx)
.await?;
```

Immediately after claiming up to 20 rows, the transaction writes a **60-second visibility lease** (`next_attempt_at = now() + interval '60 seconds'`) and **commits before performing any HTTP or SMTP I/O**. Transient failures back off exponentially (`10s → 30s → 120s → 600s`); permanent 4xx errors (excluding `408`/`429`) or exhausted attempts transition cleanly to `dead_letter` (with manual retry in the UI); and once an encrypted SMTP job reaches `delivered` or `dead_letter`, `payload_encrypted` is automatically wiped to `NULL`.

---

## Up Next

In our final post of this series, we come full circle right back to **maxheinze.com** itself—breaking down how we caught **GitHub Actions' 8-to-12-hour cron delays** and migrated this very blog's scheduled drip-feed deployments onto a **Cloudflare Worker Cron Trigger** (along with the two sneaky Cloudflare gotchas we hit along the way).
