---
id: ashlar4
title: "📎 Unveränderliche Kommunikations-Audit-Logs & selbst gehostete Dateianhänge in Rust"
seoTitle: "Unveraenderliche Kommunikations Audit Logs und selbst gehostete Dateianhaenge in Rust"
date: "2027-01-25"
category: "Software Engineering"
summary: "Zerlegt Ashlar PM Meilenstein 5: Append-Only-Audit-Trails für Kommentare und Board-Notizen, zugriffsgefilterte @mentions, ein Path-Traversal-sicheres LocalFsStorage-Anhangs-Backend und kompensierendes Rollback bei fehlgeschlagenen Uploads."
project: "Ashlar PM"
tags: ["Rust", "PostgreSQL", "Audit Log", "File Storage", "Security", "Backend"]
status: "scheduled"
isAutoTranslated: true
---

## Einleitung

Asynchrone Studio-Kommunikation hat die unangenehme Angewohnheit zu verfliegen: Nach einem Missverständnis wird ein Kartenkommentar still geändert, eine Board-Notiz ohne Kontext gelöscht oder ein Screenshot bei einem proprietären SaaS-Anbieter hochgeladen, den man nicht sichern kann.

Meilenstein 5 von **[Ashlar PM](https://github.com/grumpy-git-games/ashlar-pm)** ergänzte ausführliche Kartenkommentare, Board-Diskussionen mit Anpinnen und Promote-to-Card, `@mentions`, Watcher, ein **unveränderliches Kommunikations-Audit-Log** und **selbst gehostete Dateianhänge** – wobei jede Datenschutzgrenze direkt in SQL und Rust durchgesetzt wird.

---

## 1. Append-Only-Kommunikationsrevisionen

Jedes Erstellen, Bearbeiten oder Soft-Löschen eines Kartenkommentars oder einer Board-Notiz schreibt innerhalb **derselben PostgreSQL-Transaktion** (`record_communication_revision_tx`) eine dauerhafte Zeile in `communication_revisions` – inklusive `entity_type`, `action`, `actor_user_id`, `previous_body`, `new_body` und optionalem `reason`.

Bei der Härtung (`6d632d8`) entdeckten wir eine subtile Lücke in Board-Diskussionen: Jemand konnte eine Notiz mit problematischem Titel veröffentlichen und später *nur* den Titel ändern – der Body blieb unverändert, und der ursprüngliche Titel tauchte im Änderungsprotokoll nicht auf. Wir schlossen das durch explizite Titel-Metadaten beim Erstellen, Titel-Diff-Begründungen (`title changed: "old" -> "new"`) beim Bearbeiten und den Erhalt des Titels im Löschgrund.

---

## 2. Datenschutzsichere `@mentions` & Promote-to-Card-Prüfungen

Auf vertraulichen eingeschränkten Boards sind Benachrichtigungskanäle eine klassische Quelle für unbeabsichtigte Datenlecks. Ashlars `resolve_authorized_mention_recipients_tx()` ermittelt exakt die berechtigten Nutzer für `board_id` (`load_board_accessible_user_ids_tx`) und **verwirft stillschweigend** jeden erwähnten Benutzer oder jedes Teammitglied außerhalb dieser Menge – ohne Textvorschauen zu leaken oder Mitgliedschaften zu bestätigen.

Ebenso prüft Commit `6d632d8` beim Hochstufen einer Diskussionsnotiz zu einer Kanban-Karte (`promote_board_message`), ob eine gewünschte `assignee_user_id` tatsächlich zu `accessible_users` des Boards gehört – damit niemand eine vertrauliche HR-Diskussion einem außenstehenden Admin zuweisen und eine verräterische Benachrichtigung auslösen kann.

---

## 3. Path-Traversal-sicheres `LocalFsStorage` hinter einem Trait

Damit selbst gehostete Deployments heute ohne zusätzliche Dienste auskommen, später aber nahtlos S3 oder MinIO anbinden können, sitzen Dateianhänge hinter einem schlanken asynchronen `AttachmentStorage`-Trait (`put`, `get`, `delete`, `delete_org_prefix`).

Die Standardimplementierung `LocalFsStorage` **verwendet auf der Festplatte niemals nutzerdefinierte Dateinamen**. Jeder Blob liegt strikt unter `<org_uuid>/<attachment_uuid>`, und `resolve_safe_path()` parst beide Segmente über `Uuid::parse_str()`, bevor sie mit `root_dir` verbunden werden:

```rust
fn resolve_safe_path(&self, storage_key: &str) -> AppResult<PathBuf> {
    let mut parts = storage_key.split('/');
    let org_part = parts
        .next()
        .ok_or_else(|| AppError::Internal("invalid attachment storage key".to_string()))?;
    let file_part = parts
        .next()
        .ok_or_else(|| AppError::Internal("invalid attachment storage key".to_string()))?;
    if parts.next().is_some() {
        return Err(AppError::Internal("invalid attachment storage key".to_string()));
    }

    let org_uuid = Uuid::parse_str(org_part)
        .map_err(|_| AppError::Internal("invalid attachment storage key".to_string()))?;
    let att_uuid = Uuid::parse_str(file_part)
        .map_err(|_| AppError::Internal("invalid attachment storage key".to_string()))?;

    Ok(self
        .root_dir
        .join(org_uuid.to_string())
        .join(att_uuid.to_string()))
}
```

Da beide Pfadsegmente gültige UUIDs sein müssen, sind `../etc/passwd`, absolute Pfade und verschachtelte Traversal-Angriffe strukturell unmöglich.

---

## 4. Kompensierendes Rollback gegen verwaiste Uploads (`6d632d8`)

Dateisystem-Schreibvorgänge und PostgreSQL-Metadaten liegen in zwei getrennten Speichern. Gelingt `attachment_storage.put()`, während das anschließende `INSERT INTO attachments` fehlschlägt (etwa durch eine Constraint-Verletzung oder einen Verbindungsabbruch), bliebe ein verwaister Blob dauerhaft auf der Platte zurück.

Commit `6d632d8` ergänzte eine kompensierende Bereinigung im Fehlerfall:

```rust
let created_at = match sqlx::query_scalar::<_, DateTime<Utc>>(/* INSERT INTO attachments ... */)
    .fetch_one(&state.db)
    .await
{
    Ok(ts) => ts,
    Err(err) => {
        let _ = state.attachment_storage.delete(&storage_key).await;
        return Err(err.into());
    }
};
```

Zusammen mit SHA-256-Prüfsummen, MIME-/Größenprüfungen und revisionssicheren Soft-Deletes bleiben selbst gehostete Dateianhänge sauber und berechenbar.

---

## Ausblick

In **Teil 5** – dem Finale der **Ashlar-PM**-Reihe – widmen wir uns Meilenstein 6: **sicheren ausgehenden Webhooks und optionalem SMTP-Versand in Rust**, inklusive AES-256-GCM-Verschlüsselung, DNS-geprüftem SSRF-Schutz, vertraulicher Kanal-Isolierung und einem PostgreSQL-`FOR UPDATE SKIP LOCKED`-Outbox-Worker.
