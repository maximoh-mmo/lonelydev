---
id: website3
title: "⏱️ Wenn GitHub Actions Cron 12 Stunden zu spät läuft: Migration zeitgesteuerter Static-Builds auf Cloudflare Workers"
seoTitle: "Wenn GitHub Actions Cron 12 Stunden zu spaet laeuft Migration zeitgesteuerter Static Builds auf Cloudflare Workers"
date: "2027-02-01"
category: "Software Engineering"
summary: "Analysiert, warum die geplanten GitHub-Actions-Deploys von maxheinze.com selbst bei krummen Minuten-Offsets 8–12 Stunden zu spät liefen, ersetzt den Workflow durch einen reinen Cron-Cloudflare-Worker und dokumentiert zwei tückische Cloudflare-Fallen."
project: "Portfolio"
tags: ["Cloudflare Workers", "Cloudflare Pages", "GitHub Actions", "CI/CD", "DevOps", "JavaScript"]
status: "scheduled"
isAutoTranslated: true
---

## Einleitung

Dieses Portfolio veröffentlicht Dev-Blog-Beiträge im Montags-/Freitags-Rhythmus, indem Vite beim Build `__BUILD_DATE__` injiziert und `allPosts` gegen das UTC-Build-Datum filtert. Da die Seite rein statisch auf **Cloudflare Pages** läuft, reicht für jede neue Veröffentlichung ein frischer Build am Montag- und Freitagmorgen.

Ursprünglich übernahm ein GitHub-Actions-Workflow (`scheduled-build.yml`) diesen Zeitplan per Cron-Trigger und rief anschließend den Cloudflare-Pages-Deploy-Hook auf. Bis Dezember fehlten Morgen-Beiträge jedoch regelmäßig bis zum späten Abend – Grund genug, acht Monate Workflow-Telemetrie auszuwerten.

---

## 1. Acht Monate GitHub-Actions-Cron-Drift

Ein Blick auf alle über 40 zeitgesteuerten Läufe über die GitHub-Actions-API zeichnete ein eindeutiges Bild:

* **April – August (`0 9 * * 5`):** Läufe starteten 40 Minuten bis 3 Stunden verspätet.
* **September – Oktober (`0 9 * * 1,5` / `0 7 * * 1,5`):** Verzögerungen stiegen auf **4–7 Stunden**.
* **November – Dezember (`0 7 * * 1,5` → `43 5 * * 1,5`):** Selbst nach der Verschiebung weg von `:00` auf `05:43 UTC` (`06:43 MEZ`) starteten die Läufe konstant **8 bis 12 Stunden zu spät** – `14:05 UTC` am Freitag, 4. Dezember (+8h 22m), `17:27 UTC` am Montag, 30. November (+11h 44m) und `17:34 UTC` am Montag, 7. Dezember (+11h 51m).

`schedule`-Events in GitHub Actions sind ausdrücklich Best-Effort ohne Zeit-SLA, und der globale Montag-/Freitagmorgen-Rückstau trifft krumme Minuten (`:43`) fast genauso hart wie `:00`. Obendrein deaktiviert GitHub geplante Workflows in öffentlichen Repositories stillschweigend nach **60 Tagen ohne Commits** – eine versteckte Zeitbombe für jede vorgeplante Beitragsreihe.

Bei näherem Hinsehen zeigten sich zwei weitere Schwächen im alten Workflow: Er führte `npm run translate && npm run build` in einem flüchtigen GitHub-Runner aus und warf die Ausgabe anschließend weg, bevor Cloudflare Pages ohnehin frisch aus `main` baute; außerdem fehlte beim `curl -X POST` das Flag `-f` (`--fail`), sodass HTTP-4xx/5xx-Fehler von Cloudflare den Job trotzdem grün markierten.

---

## 2. Umzug auf einen reinen Cron-Cloudflare-Worker

Da Cloudflare Pages den eigentlichen Build aus `main` ohnehin selbst übernimmt, war die sauberste Lösung der direkte Umzug auf **Cloudflare Workers Cron Triggers** in einem isolierten Unterordner (`workers/scheduled-deploy/` – bewusst außerhalb des Repo-Roots, damit `wrangler.toml` den Root-Build von Cloudflare Pages nicht beeinflusst):

```toml
name = "lonelydev"
main = "src/index.js"
compatibility_date = "2026-12-01"

# Reiner Cron-Worker: öffentlichen *.workers.dev-HTTP-Endpunkt deaktivieren.
workers_dev = false

[triggers]
# Läuft jeden Montag und Freitag um 05:43 UTC (06:43 MEZ / 07:43 MESZ).
# MON,FRI statt 1,5 verwenden, da Cloudflare Sonntag=1..Samstag=7 zählt.
crons = ["43 5 * * MON,FRI"]

[observability]
enabled = true
```

Der Worker selbst exportiert **ausschließlich** einen `scheduled`-Handler (keine öffentliche HTTP-`fetch`-Angriffsfläche), wartet direkt auf `triggerDeploy(env)` und wirft bei fehlendem Secret oder Nicht-2xx-Status explizit einen Fehler:

```js
export async function triggerDeploy(env, fetchImpl = fetch) {
  const hookUrl = env?.CLOUDFLARE_DEPLOY_HOOK?.trim();
  if (!hookUrl) {
    throw new Error('Missing CLOUDFLARE_DEPLOY_HOOK secret');
  }

  const response = await fetchImpl(hookUrl, {
    method: 'POST',
    headers: {
      'User-Agent': 'lonelydev-scheduled-deploy-worker',
    },
  });

  if (!response.ok) {
    const body = await response.text().catch(() => '');
    throw new Error(
      `Cloudflare deploy hook failed with HTTP ${response.status}${body ? `: ${body.slice(0, 300)}` : ''}`
    );
  }

  return response;
}

export default {
  async scheduled(controller, env) {
    const scheduledAt = new Date(controller.scheduledTime).toISOString();
    console.log(`Scheduled deploy triggered (${controller.cron}) at ${scheduledAt}`);

    const response = await triggerDeploy(env);
    console.log(`Cloudflare Pages deploy hook accepted (HTTP ${response.status})`);
  },
};
```

Da `triggerDeploy()` eine injizierbare `fetchImpl` akzeptiert, laufen alle vier Randfälle (fehlendes Secret, 2xx-Erfolg, Nicht-2xx-Fehler und `scheduled`-Wrapper) mit Nodes eingebautem `node:test`-Runner in unter 200 ms – ganz ohne externe Test-Frameworks.

---

## 3. Zwei tückische Cloudflare-Fallen, die sich zu merken lohnen

Selbst ein 30-Zeilen-Worker brachte zwei lehrreiche Überraschungen mit sich:

### Falle 1: Cloudflare zählt Sonntag als `1` (nicht `0`)
In POSIX- und GitHub-Actions-Cron steht `1,5` für Montag und Freitag (`0` bzw. `7` = Sonntag). In **Cloudflare Workers Cron Triggers** laufen die Wochentage jedoch von **`1 = Sonntag` bis `7 = Samstag`** – ein blindes Kopieren von `43 5 * * 1,5` hätte also **sonntags und donnerstags** deployed! Mit expliziten 3-Buchstaben-Kürzeln (`43 5 * * MON,FRI`) entfällt diese Falle vollständig.

### Falle 2: `wrangler deploy` löscht Klartext-Variablen aus dem Dashboard (aber erhält Secrets)
Beim allerersten echten Freitagstest feuerte der Cron-Trigger pünktlich um `05:43 UTC` – und meldete sofort `Missing CLOUDFLARE_DEPLOY_HOOK secret`! Der Grund: `CLOUDFLARE_DEPLOY_HOOK` war im Dashboard als **Klartext-Variable** statt als **Secret** angelegt worden. Beim nächsten Git-Push behandelte `wrangler deploy` die leere `[vars]`-Sektion in `wrangler.toml` als Quelle der Wahrheit und räumte alle nur im Dashboard angelegten Klartext-Variablen ab.

Die Umstellung auf **Type: `Secret`** löste beide Probleme auf einmal: Secrets werden ruhend verschlüsselt **und** bleiben über jedes künftige `wrangler deploy` hinweg dauerhaft erhalten.

---

## Fazit

Nach dem Entfernen von `.github/workflows/scheduled-build.yml` und dem Umzug auf den reinen Cron-Worker bleiben zeitgesteuerte Builds vollständig innerhalb einer einzigen Plattform – mit pünktlichem UTC-Timing, echten Fehler-Logs und ohne 60-Tage-Inaktivitäts-Überraschungen. Eine kleine Änderung, die die gesamte Dev-Blog-Pipeline jeden Montag- und Freitagmorgen still und zuverlässig am Laufen hält.
