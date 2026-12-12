---
id: ashlar4
title: "📎 Immutable Communication Audit Logs & Self-Hosted Attachments in Rust"
seoTitle: "Immutable Communication Audit Logs and Self Hosted Attachments in Rust"
date: "2027-01-25"
category: "Software Engineering"
summary: "Breaks down Ashlar PM Milestone 5: append-only communication audit trails for comments and board notes, privacy-filtered @mentions, a path-traversal-proof LocalFsStorage attachment backend, and compensating rollback hardening."
project: "Ashlar PM"
tags: ["Rust", "PostgreSQL", "Audit Log", "File Storage", "Security", "Backend"]
status: "scheduled"
isAutoTranslated: false
---

## Introduction

Async studio communication has an annoying habit of evaporating: someone edits a card comment after a misunderstanding, deletes a board note without context, or attaches a screenshot to a proprietary SaaS host you can't back up.

Milestone 5 of **[Ashlar PM](https://github.com/grumpy-git-games/ashlar-pm)** added rich card comments, threaded board discussions with pinning and promote-to-card, `@mentions`, watchers, an **immutable communication audit log**, and **self-hosted file attachments**—with every privacy boundary enforced in SQL and Rust.

---

## 1. Append-Only Communication Revisions

Every creation, edit, or soft deletion of a card comment or board note writes a permanent row to `communication_revisions` inside the **same PostgreSQL transaction** (`record_communication_revision_tx`), capturing `entity_type`, `action`, `actor_user_id`, `previous_body`, `new_body`, and an optional `reason`.

During hardening (`6d632d8`), we spotted a subtle loophole in board discussions: a user could post a note with an abusive or misleading title, then edit *only* the title later—leaving the body unchanged and keeping the old title out of the revision trail. We closed that gap by recording explicit title metadata on create, title-diff reasons (`title changed: "old" -> "new"`) on edit, and preserving the title alongside the deletion reason on soft delete.

---

## 2. Privacy-Safe `@mentions` & Promote-to-Card Guards

On confidential restricted boards, notification channels are an easy way to accidentally leak private discussions. Ashlar's `resolve_authorized_mention_recipients_tx()` computes the exact set of authorized users for `board_id` (`load_board_accessible_user_ids_tx`) and **silently drops** any mentioned user or team member outside that set—never leaking a snippet preview or confirming membership.

Similarly, when promoting a board discussion note into a Kanban card (`promote_board_message`), commit `6d632d8` verifies that any requested `assignee_user_id` is in `accessible_users` for that board—preventing someone from assigning an HR discussion card to an outside admin and triggering a leaked assignment notification.

---

## 3. Path-Traversal-Proof `LocalFsStorage` Behind a Trait

To keep self-hosted deployments zero-dependency today while leaving the door open for S3/MinIO later, attachments sit behind a thin async `AttachmentStorage` trait (`put`, `get`, `delete`, `delete_org_prefix`).

The default `LocalFsStorage` implementation **never touches user-supplied filenames on disk**. Every blob is stored strictly as `<org_uuid>/<attachment_uuid>`, and `resolve_safe_path()` parses both segments through `Uuid::parse_str()` before joining with `root_dir`:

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

Because both path segments must parse as valid UUIDs, `../etc/passwd`, absolute paths, and nested traversal keys are structurally impossible.

---

## 4. Compensating Rollback for Orphaned Uploads (`6d632d8`)

Writing to the filesystem and inserting a metadata row in PostgreSQL span two different storage engines. If `attachment_storage.put()` succeeds but the subsequent `INSERT INTO attachments` fails (for instance, due to a constraint error or connection drop), an unreferenced blob would linger on disk forever.

Commit `6d632d8` added a compensating cleanup on DB error:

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

Combined with SHA-256 content digests, MIME/size guards, and audit-safe soft deletes (retaining metadata even when blobs are retired), self-hosted attachments stay clean and predictable.

---

## Up Next

In **Part 5**—the finale of the **Ashlar PM** arc—we tackle Milestone 6: **safe outbound webhooks and optional SMTP email in Rust**, covering AES-256-GCM secret encryption, DNS-checked SSRF defense, confidential channel isolation, and a PostgreSQL `FOR UPDATE SKIP LOCKED` transactional outbox worker.
