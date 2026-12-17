# Justino · Reiseassistent für Hunde Mexiko ↔ USA

[English](README.md) · **Deutsch** · [Español](README.es.md)

<p align="center">
  <img src="MascotaPet.JPG" alt="Justino, das Mops-Maskottchen des Projekts" width="400"/>
</p>

<p align="center">
  <a href="https://agent-mascota-pet-viajera-mexico-us.vercel.app/"><b>Justino ausprobieren</b></a>
  ·
  <a href="CURRENT.md">Technische Dokumentation (Englisch)</a>
</p>

Justino ist ein Chat-Assistent, der die Voraussetzungen für **Reisen mit Hunden zwischen Mexiko und den USA** in beide Richtungen erklärt. Die Antworten stützen sich ausschließlich auf offizielle Dokumente von **SENASICA**, der mexikanischen Behörde für Lebensmittelsicherheit sowie Tier- und Pflanzengesundheit.

Das Projekt entstand im Rahmen des Programms **META · Gen 1, DEV.F - CPFIA** der mexikanischen Regierung.

<p align="center">
  <img src="docs/images/app-en.png" alt="Startbildschirm von Justino" width="720"/>
</p>

## Das Problem

- SENASICA veröffentlicht die Voraussetzungen auf seiner Website, teilweise als Bilder, die Suchmaschinen nicht indexieren, oder verschickt sie per E-Mail als PDF.
- Die Sprache ist fachlich und ohne Zoll- oder Veterinärkenntnisse schwer verständlich.
- Fehlende oder abgelaufene Dokumente fallen oft erst an der Grenze oder am Flughafen auf.
- Vermittler verlangen Geld für Informationen, die eigentlich kostenlos sind.

## Was Justino leistet

- Beantwortet Fragen zu Reisen mit Hunden zwischen Mexiko und den USA, auf Spanisch oder Englisch. Justino antwortet in der Sprache der Frage; ist die Frage zu kurz, entscheidet der Umschalter ES | EN in der Kopfzeile.
- Nutzt nur die hinterlegten SENASICA-Dokumente und erfindet keine Kosten, Fristen oder Telefonnummern.
- Lehnt Fragen außerhalb seines Bereichs ab, etwa zu anderen Tieren oder Ländern.
- Hat Schutzregeln: Er ändert seine Regeln nicht auf Anfrage, hilft nicht beim Verstecken von Hunden oder Fälschen von Dokumenten, nennt keine Medikamentendosen und zeigt keine Antwort mit Zahlen, Kosten oder Kontakten, die nicht in den Dokumenten stehen.
- Erinnert daran, die Voraussetzungen vor der Reise bei SENASICA zu bestätigen.

## Funktionsweise

Justino nutzt Retrieval-Augmented Generation (RAG):

1. Die SENASICA-Dokumente werden in kurze Abschnitte zerlegt und mit einem Vektor-Embedding in **Supabase** (Postgres mit pgvector) gespeichert.
2. Eine Frage wird mit `all-MiniLM-L6-v2` in ein Embedding umgewandelt. Das Modell läuft in der Serverfunktion der App (Transformers.js).
3. Eine hybride Suche (Vektorähnlichkeit plus Volltextsuche) findet die passendsten Abschnitte. Spanische Fragen durchsuchen die Originaldokumente, englische Fragen deren englische Übersetzungen (`npm run translate-docs`) oder, solange keine gespeichert sind, die spanischen Dokumente mit ergänzten spanischen Fachbegriffen.
4. Ein offenes Sprachmodell auf **Ollama Cloud** (`glm-5.3-flash`, Ausweichmodell `gpt-oss:20b`) formuliert die Antwort nur aus diesen Abschnitten. Ist kein Modell erreichbar, zitiert Justino stattdessen die relevanten Abschnitte.

**Technologien:** React 19, TypeScript, Vite, Material UI, Transformers.js, Ollama Cloud, Supabase (pgvector), Vercel.

## Lokal ausführen

Voraussetzungen: **Node.js 22.18 oder neuer** (empfohlen 24; `nvm install && nvm use` liest `.nvmrc`), ein Supabase-Projekt mit den Dokumenten und ein Ollama-Cloud-API-Schlüssel mit Guthaben. Eine lokale Ollama-Installation ist nicht nötig.

```bash
cd AgentJustino
cp .env.example .env   # SUPABASE_URL, SUPABASE_ANON_KEY und OLLAMA_API_KEY eintragen
npm install
npm run smoke          # prüft, ob Embedding- und Antwortmodell reagieren
npm run dev            # http://localhost:5173/
```

Nützliche Befehle:

| Befehl | Zweck |
|---|---|
| `npm test` | Unit-Tests (ohne Netzwerk) |
| `npm run lint` / `npm run typecheck` | ESLint- und TypeScript-Prüfung |
| `npm run build` | Produktions-Build nach `dist/` |
| `npm run eval:retrieval` | Misst die Suchqualität anhand eines festen Fragenkatalogs |
| `npm run translate-docs` | Übersetzt die SENASICA-Abschnitte ins Englische und speichert sie mit ihren Embeddings |

`/api/health` zeigt lokal und in Produktion an, ob eine Einstellung fehlt. Die CI führt bei jedem Pull Request Lint, Typecheck, Tests und Build aus.

## Bereitstellung

Die App läuft auf **Vercel** mit `AgentJustino` als Stammverzeichnis. Die Variablen aus `.env.example` unter Settings → Environment Variables eintragen und neu bereitstellen. Die Checkliste für den Livegang, die Datenbankeinrichtung und alle Konfigurationsoptionen stehen in [CURRENT.md](CURRENT.md).

## Dokumentation

- [CURRENT.md](CURRENT.md): Architektur, Konfiguration, Skripte, Bereitstellung und bekannte Einschränkungen (Englisch).
- [docs/supabase-migrations.md](docs/supabase-migrations.md): Datenbankmigrationen (Englisch).
- [docs/](docs/): Entwurfsnotizen zu früheren Änderungen (Englisch).

## Ausblick

- Weitere Länder, für die SENASICA Ein- und Ausfuhrbescheinigungen für Haustiere ausstellt.
- Katzen und andere Haustiere.

## Hinweis

Justino bietet nur allgemeine Orientierung. Die Voraussetzungen können sich ändern: Bitte vor jeder Reise bei [SENASICA](https://www.gob.mx/senasica) bestätigen.
