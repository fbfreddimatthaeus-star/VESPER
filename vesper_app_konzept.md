# VESPER – Konzeptdokument
*Dein lokales Multi-Agent-Command-Center für Coding-Tools, Abos & Modelle.*

---

## 1. Name & Identität

**Projektname:** **VESPER**  
*(Bedeutung: Abendstern / Dämmerung – steht für Fokus, Ruhe, dunkle Ästhetik und klare Führung im Hintergrund.)*

**Alternative Namensideen:**
* **SABLE** – extrem minimalistisch, dunkel, edel.
* **TAKT** – kurz, deutsch/international, Fokus auf Orchestrierung & Rhythmus.
* **NEXUS // 0** – technischer, stärker auf Vernetzung fokussiert.

**Vision:**  
Eine schlanke Desktop-App, die bestehende Coding-CLIs, Abonnements, lokale Modelle und APIs unter einer einzigen Oberfläche vereint. Statt zwischen fünf Fenstern zu wechseln, sprichst oder schreibst du nur mit **einem** blitzschnellen Interface – während unter der Haube ein Orchestrator spezialisierte Agenten dynamisch erstellt, steuert und koordiniert.

---

## 2. Architektur: Die 3-Ebenen-Hierarchie

Um Latenz gering und Kontext sauber zu halten, trennt VESPER strikt zwischen **Interaktion**, **Planung** und **Ausführung**.

### Ebene 1: Front-Desk (Dein einziger Ansprechpartner)
* **Modell-Typ:** Ultra-schnelles Sprach- oder Textmodell (geringe Latenz).
* **Aufgabe:** Nimmt deine Ideen per Sprache oder Chat entgegen, stellt kurze Rückfragen, formuliert ein klares Briefing für den Orchestrator und gibt dir kompakte Live-Updates.
* **Kontext-Regel:** Sieht keinen tiefen Code und keine langen Logs – bleibt dadurch immer reaktionsschnell.

### Ebene 2: Der Orchestrator (Manager & Hirn)
* **Modell-Typ:** Starkes Reasoning-Modell.
* **Aufgabe:** 
  * Zerlegt das Briefing in einen strukturierten Plan (Tasks + Abhängigkeiten).
  * Wählt pro Task das passende Tool/Abo/Modell aus.
  * Instanziiert Worker-Agenten aus vordefinierten Blueprints und beendet sie nach Abschluss.
  * Prüft Ergebnisse und leitet bei Fehlern gezielte Korrekturschleifen ein.
* **Sonderrecht:** Einzige Instanz, die neue Agenten erstellen darf.

### Ebene 3: Worker-Agenten & Tool-Adapter (Ausführung)
* **Anbindung:** Coding-CLIs (über PTY/Subprocess), MCP-Server, lokale Modelle (z. B. Ollama/LM Studio) und API-Endpunkte.
* **Aufgabe:** Erledigen exakt einen abgegrenzten Task (z. B. *Code schreiben*, *Tests ausführen*, *Diff reviewen*) und liefern ein strukturiertes Ergebnis zurück.
* **Kontext-Regel:** Bekommen ausschließlich ihren Task und die relevanten Dateien (Need-to-Know).

---

## 3. Workflow-Engine & Guardrails

Damit „immer weiter planen“ produktiv bleibt und keine Endlosschleifen entstehen, läuft die Steuerung über deterministische Regeln im Code:

1. **Shared State (Blackboard):**  
   Agenten chatten nicht unkontrolliert miteinander, sondern arbeiten an einem gemeinsamen, strukturierten Projekt-State (z. B. `plan.md` + Task-Graph).
2. **Feste Task-Zustände:**  
   Jeder Task durchläuft eine klare State-Machine: `Queued` → `Running` → `Review` → `Done` (oder `Blocked`).
3. **Asynchrones Eingreifen:**  
   Du kannst jederzeit weiter mit Ebene 1 reden (*„Nimm für das Styling doch Tailwind“*). Das Update wird als Priority-Signal an den Orchestrator gereicht, ohne laufende Prozesse blind abzuschießen.
4. **Sicherheits-Gates (Hard Limits im Code):**
   * **Max-Turns pro Loop:** Verhindert endlose Planungs-Schleifen.
   * **Spawn-Limit:** Maximale Anzahl gleichzeitig aktiver Worker.
   * **Human-in-the-Loop:** Kritische Aktionen (z. B. Git Push, destruktive Befehle, große Refactors) pausieren und warten auf ein kurzes *Approve* von dir.

---

## 4. UI/UX-Konzept: Simple & Dark

Das Design folgt dem Prinzip **„Calm Control“** – kein überladenes Entwickler-Cockpit, sondern eine ruhige, dunkle Oberfläche mit Fokus auf das Wesentliche.

### Farbpalette & Stil
* **Hintergrund (Base):** Tiefes Matt-Anthrazit (`#0D0E11`)
* **Flächen / Cards (Surface):** Leicht abgehobenes Dunkelgrau (`#15171C`) mit hauchdünnen Borders (`#23262F`)
* **Text:** Gedämpftes Weiß (`#E8EAED`) für Primärtext, kühles Grau (`#8B92A0`) für Metadaten
* **Akzentfarbe:** Ein einziger, dezenter Akzent für aktive Agenten / Voice-Status (z. B. gedimmtes Cyan `#38BDF8` oder warmes Amber `#F59E0B`)
* **Typografie:** Klare Sans-Serif (z. B. *Inter* oder *Geist*) für UI, Monospace (*JetBrains Mono*) nur für Code-Diffs und Logs.

### Layout-Struktur (3 Bereiche, 1 Fokus)
1. **Zentrum – Voice & Chat Stream (Default-Ansicht):**  
   Minimalistisches Eingabefeld mit Push-to-Talk / Voice-Toggle und einer ruhigen, sauberen Konversation mit deinem Front-Desk-Modell.
2. **Rechte Seitenleiste (einklappbar) – Live-Hierarchie:**  
   Kompakter Baum, der in Echtzeit zeigt: *Orchestrator → aktive Worker → aktueller Status* (kleiner pulsierender Punkt, kein Log-Spam).
3. **Detail-Drawer (bei Klick auf einen Agenten):**  
   Öffnet sich nur bei Bedarf und zeigt den konkreten Task, geänderte Dateien, Terminal-Output und Buttons für *Pause / Stop / Approve*.

---

## 5. Technischer Blueprint (Start-Empfehlung)

* **Desktop-Shell:** **Tauri** (sehr leichtgewichtig, schnell, Rust-Backend für saubere Subprozesse/PTYs) oder **Electron** (falls alles in TypeScript bleiben soll).
* **Frontend:** React / TypeScript + Tailwind CSS.
* **CLI- & Tool-Anbindung:** Einheitliches Adapter-Interface für PTY-Sessions (Coding-CLIs), MCP-Clients und OpenAI-kompatible HTTP-Endpunkte.
* **Persistenz:** Lokale SQLite-Datenbank für Workflows, Agenten-Blueprints, Sessions und Kosten/Token-Tracking.

---

## 6. MVP-Roadmap (3 Phasen)

* **Phase 1 – Fundament:**  
  Dunkles Minimal-UI + Front-Desk-Chat + Anbindung von 1 Orchestrator-Modell und 1–2 lokalen Coding-CLIs als Worker.
* **Phase 2 – Hierarchie & Workflows:**  
  Agenten-Blueprints, Task-Graph (State-Machine), Live-Hierarchie-Sidebar und Approval-Gates.
* **Phase 3 – Voice & Feinschliff:**  
  Integration des schnellen Sprachmodells (Push-to-Talk / Continuous Mode), Kontext-Kompression zwischen Planungsrunden und Abo-/Limit-Übersicht.