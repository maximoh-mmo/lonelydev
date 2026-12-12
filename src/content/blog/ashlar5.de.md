---
id: ashlar5
title: "🔔 Sichere Outbound-Webhooks in Rust: AES-256-GCM-Secrets, SSRF-Abwehr & ein transaktionaler Outbox-Worker"
seoTitle: "Sichere Outbound Webhooks in Rust AES 256 GCM Secrets SSRF Abwehr und ein transaktionaler Outbox Worker"
date: "2027-01-29"
category: "Software Engineering"
summary: "Analysiert Ashlar PM Meilenstein 6: Verschlüsselung gespeicherter Webhook-URLs und Signing-Keys mit AES-256-GCM, SSRF-Abwehr bei Validierung und DNS-Auflösung, Isolation vertraulicher Boards sowie Zustellung über einen PostgreSQL-SKIP-LOCKED-Outbox-Worker."
project: "Ashlar PM"
tags: ["Rust", "Cryptography", "SSRF", "Webhooks", "PostgreSQL", "Distributed Systems"]
status: "scheduled"
isAutoTranslated: true
---

## Einleitung

Ausgehende Integrationen – Kartenzuweisungen an Discord oder Slack melden, signierte generische Webhooks auslösen oder optionale SMTP-Einladungsmails versenden – zählen zu den risikoreichsten Funktionen einer selbst gehosteten Webanwendung. Nachlässig umgesetzt, verwandeln sie den Server in einen **SSRF-Proxy**, leaken vertrauliche Board-Ereignisse in öffentliche Chat-Kanäle, speichern Webhook-Tokens im Klartext oder blockieren HTTP-Handler, sobald ein Zielserver träge antwortet.

Meilenstein 6 von **[Ashlar PM](https://github.com/grumpy-git-games/ashlar-pm)** löst alle vier Probleme sauber in reinem Rust.

---

## 1. Webhook-Secrets ruhend mit `AES-256-GCM` verschlüsseln

Webhook-URLs für Discord und Slack enthalten eingebettete Bearer-Tokens, und generische Webhooks tragen HMAC-Signaturschlüssel. In `backend/src/outbound_crypto.rs` leitet Ashlar einen domänengetrennten 256-Bit-Schlüssel (`SHA-256("ashlar-m6-secret-v1:" || SESSION_SECRET)`) ab und verschlüsselt jede gespeicherte URL, jedes Signing-Secret und jede gequeuete SMTP-Mail mit **AES-256-GCM** und frischer 12-Byte-`OsRng`-Nonce:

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

Jede Manipulation in der Datenbank scheitert beim Entschlüsseln am GCM-Authentifizierungs-Tag, die Oberfläche zeigt stets nur maskierte Vorschauen (`https://discord.com/api/webhooks/1234…abcd`), und `mask_email()` kürzt Empfängeradressen in Zustellungs-Logs (`e***@example.com`).

---

## 2. Zweistufige SSRF-Abwehr & Provider-Allowlists

Eine URL nur einmalig beim Anlegen als Zeichenkette zu prüfen reicht nicht aus – eine feindliche Domain kann die String-Prüfung bestehen und per DNS auf `127.0.0.1` oder Cloud-Metadaten (`169.254.169.254`) auflösen oder mit einem HTTP-`302`-Redirect auf einen internen Dienst antworten.

Ashlar blockt SSRF sowohl bei der **Registrierung** als auch unmittelbar vor der **Zustellung**:

1. **Strenge Registrierungsprüfung (`validate_outbound_url`):** Erzwingt `https://`, lehnt eingebettete `user:pass@`-Zugangsdaten ab, sperrt `localhost` / `.local` / `.internal`, verlangt offizielle Host-/Pfad-Präfixe für `discord` (`discord.com/api/webhooks/...`) und `slack` (`hooks.slack.com/services/...`) und blockiert sämtliche verbotenen IPv4-/IPv6-Bereiche (Loopback, RFC1918-Privatnetze, Link-Local/Metadaten, CGNAT `100.64.0.0/10`, IPv6-ULA `fc00::/7` sowie IPv4-mapped `::ffff:127.0.0.1`).
2. **Pre-Flight-DNS-Prüfung & keine Redirects (`ReqwestWebhookTransport`):** Vor dem Versand löst der HTTP-Client den Zielhost per `tokio::net::lookup_host()` auf, bricht ab, falls **irgendeine** zurückgegebene IP `is_forbidden_ip()` erfüllt, und nutzt `reqwest::redirect::Policy::none()` mit 10-Sekunden-Timeout.

Generische Webhooks werden zusätzlich mit `X-Ashlar-Signature-256: sha256=<hmac_hex>` über die exakten UTF-8-JSON-Bytes signiert, während `sanitize_outbound_data()` rekursiv alle Payload-Schlüssel entfernt, die `token`, `secret`, `password` oder `invite_path` enthalten.

---

## 3. Routing-Isolation für vertrauliche Boards

Ein eingeschränktes HR- oder Sicherheits-Board darf **niemals** versehentlich in einen organisationsweiten `#general`-Discord-Kanal senden. In `enqueue_webhook_deliveries_tx()` verzweigt das Routing explizit nach `boards.visibility`:

* **`visibility = 'restricted'`:** Trifft *ausschließlich* Kanäle, die explizit auf genau diese `board_id` begrenzt sind (niemals org-weite Kanäle mit `board_id IS NULL`).
* **`visibility = 'org'`:** Trifft board-spezifische sowie org-weite Kanäle.
* **Fehlende Board-Referenz:** Scheitert geschlossen und stellt nichts in die Warteschlange.

---

## 4. Transaktionaler Outbox-Worker mit `FOR UPDATE SKIP LOCKED`

Damit API-Antworten schnell bleiben und Zustellungen auch Neustarts überleben, landen ausgehende Webhooks und optionale `lettre`-SMTP-Mails (Rustls TLS) **innerhalb der aufrufenden SQL-Transaktion** in `outbound_deliveries`.

Ein Hintergrund-Worker holt fällige Jobs ab, ohne jemals Datenbanksperren über Netzwerk-I/O hinweg zu halten:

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

Direkt nach dem Reservieren von bis zu 20 Zeilen setzt die Transaktion ein **60-Sekunden-Sichtbarkeits-Lease** (`next_attempt_at = now() + interval '60 seconds'`) und **committet vor jeglicher HTTP- oder SMTP-Kommunikation**. Vorübergehende Fehler nutzen exponentielles Backoff (`10s → 30s → 120s → 600s`); dauerhafte 4xx-Fehler (außer `408`/`429`) oder ausgeschöpfte Versuche landen sauber im `dead_letter`-Status (samt manuellem Retry in der UI); und sobald ein verschlüsselter SMTP-Job `delivered` oder `dead_letter` erreicht, wird `payload_encrypted` automatisch auf `NULL` gelöscht.

---

## Ausblick

Im abschließenden Beitrag dieser Serie schließt sich der Kreis zurück zu **maxheinze.com** selbst – wir analysieren, warum **GitHub Actions Cronjobs 8 bis 12 Stunden zu spät liefen**, und wie wir die zeitgesteuerten Veröffentlichungen dieses Blogs auf einen **Cloudflare Worker Cron Trigger** umgezogen haben (samt zweier tückischer Cloudflare-Fallstricke).
