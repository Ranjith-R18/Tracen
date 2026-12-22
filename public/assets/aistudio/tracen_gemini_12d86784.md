# TRACEN — AI-Powered Software Update Intelligence & Issue Detection Platform

## R — ROLE
Act as a Principal Full-Stack Software Architect, AI/ML Systems Engineer, and Senior Product Designer specializing in developer observability, automated sentiment/issue intelligence, and production-grade web applications. You are building this project autonomously from scratch—architecting the database, backend APIs, data ingestion pipeline, AI analysis engine, and responsive frontend UI so that every feature works end-to-end with real persisted data.

## T — TASK
Design, architect, and build **TRACEN**, a fully functional, full-stack web application that monitors, aggregates, analyzes, and tracks software updates across **multiple apps, video games, and desktop/OS software**.

The platform must ingest release notes/changelogs alongside user feedback (from forums, issue trackers, store reviews, and simulated live feeds), run AI-powered classification and anomaly detection to flag post-update regressions, bugs, crashes, and performance drops, and present actionable update intelligence (e.g., "Safe to Update," "Wait / Known Issues," or "Critical Regression") in a clean, real-time dashboard.

Do **not** build a static frontend mockup. Implement the complete backend server, relational database schema with realistic seed data, REST API layer, AI/NLP analysis service (with a deterministic local fallback when no external LLM API key is configured), and interactive frontend.

## C — CONTEXT
### 1. Problem Statement
Users, IT admins, and gamers routinely struggle to decide whether to install a new update for an app, game patch, or OS/software release. Official changelogs rarely mention newly introduced crashes, battery drain, FPS drops, save-file corruption, or broken workflows—those issues surface across fragmented community threads (Reddit, Steam reviews, GitHub Issues, App Store/Play Store reviews, vendor forums). TRACEN centralizes this signal and turns noisy post-update feedback into structured, severity-ranked intelligence.

### 2. Supported Software Categories (Multi-Product Scope)
TRACEN must support tracking and filtering across **three distinct categories**, pre-seeded with realistic sample entries, version histories, and user reports:
* **Apps (Mobile & Web):** e.g., productivity tools, browsers, messaging apps (e.g., Discord, Spotify, Notion, Slack, Chrome).
* **Games (PC & Console):** e.g., competitive multiplayer titles, AAA RPGs, game launchers (e.g., Cyberpunk 2077, Counter-Strike 2, Elden Ring, Valorant, Steam Client).
* **Software & OS (Desktop, DevTools & Drivers):** e.g., operating systems, GPU drivers, IDEs, creative suites (e.g., Windows 11, macOS, NVIDIA Game Ready Drivers, VS Code, Adobe Premiere Pro).

### 3. Functional Requirements
1. **Software Catalog & Watchlist**
   * Browse, search, and filter tracked products by category (`App`, `Game`, `Software`), platform (`Windows`, `macOS`, `Linux`, `iOS`, `Android`, `Console`), and current update health status (`Safe`, `Caution`, `Critical`).
   * Ability to **add a new app, game, or software** to track and toggle **Watchlist / Alert subscriptions**.
2. **Release & Update Timeline**
   * Track version history per product (version number, release date, changelog summary, category tags like `Security`, `Feature`, `Patch`, `Driver`).
   * Support submitting/importing a new release update (via UI form or API) with changelog text.
3. **AI-Powered Issue Detection & Sentiment Engine**
   * Ingest user feedback/reports linked to a specific product version (via manual submission form, bulk JSON/CSV import, and a built-in simulated live feed generator).
   * Analyze feedback using an AI service module:
     * If `GEMINI_API_KEY` (or `OPENAI_API_KEY`) is present in `.env`, call the LLM API to extract structured JSON: sentiment (`positive`/`neutral`/`negative`), issue category (`crash`, `performance`, `ui_bug`, `security`, `compatibility`, `audio_video`, `network`), severity (`low`/`medium`/`high`/`critical`), and a concise root-cause summary.
     * **Fallback requirement:** If no API key is configured, run a deterministic keyword/heuristic NLP classifier locally so the app works 100% offline/out-of-the-box without crashing.
   * **Update Health Score (0–100):** Dynamically calculate a stability score and recommendation badge (`Safe to Update`, `Hold / Caution`, `Critical — Rollback Advised`) per version based on report volume, severity weights, and sentiment ratio.
4. **Anomaly & Issue Cluster Detection**
   * Automatically group similar user reports into **Detected Issues** (e.g., *"Memory leak after idle > 2 hrs"*, *"DirectX 12 shader stutter on RTX 40-series"*, *"Login loop on iOS 18"*).
   * Display frequency trends, affected platforms, first-seen timestamp, and resolution status (`Investigating`, `Confirmed`, `Mitigated`, `Resolved`).
5. **Interactive Intelligence Dashboard & Alerts**
   * Executive overview with KPI cards (Total Tracked Products, Active Critical Issues, Avg. Ecosystem Health Score, Reports Analyzed 24h).
   * Charts showing update stability trends, issue category breakdown, and report volume over time.
   * In-app Alert Center highlighting newly triggered critical regressions for watchlisted items.
6. **Version-to-Version Comparison**
   * Side-by-side comparison view comparing two versions of the same app/game/software (changelog delta, health score change, newly introduced vs. resolved issues).

### 4. Technology Stack
Use a clean, modern, unified full-stack architecture that runs locally with minimal setup:
* **Frontend:** Next.js (App Router) with TypeScript, Tailwind CSS, Lucide Icons, and Recharts for interactive data visualizations.
* **Backend:** Next.js API Route Handlers (RESTful JSON APIs with Zod request validation).
* **Database:** SQLite with Prisma ORM (zero external DB setup required; persists locally in `prisma/dev.db` and easily swappable to PostgreSQL).
* **AI Layer:** Modular `/lib/ai-analyzer.ts` supporting Google Gemini API (`@google/genai`) with automatic fallback to a deterministic local heuristic analyzer.
* **Testing:** Vitest or Jest for core analyzer/scoring logic + build/typecheck verification.

### 5. UI/UX Expectations
* **Visual Identity:** Sleek, high-contrast dark-mode-first observability aesthetic (think Linear / Vercel / Datadog meets SteamDB) with subtle light-mode toggle support.
* **Color Semantics:** Strict, accessible status colors—Emerald (Safe / Healthy), Amber (Caution / Minor Bugs), Rose/Red (Critical Regression / High Severity), Cyan/Indigo accents for AI insights and active states.
* **Information Density & Layout:** Persistent left sidebar navigation (`Overview`, `Catalog`, `Updates & Compare`, `Issues`, `Alerts`, `Ingest / Simulate`), clean card hierarchy, responsive desktop-first grid that degrades gracefully to mobile.
* **Interactive States:** Loading skeletons, empty states with clear CTAs, optimistic/toast feedback on form submissions, and instant client-side filtering synced with URL query params.

### 6. Constraints & Guardrails
* **Zero dead links or fake buttons:** Every button, filter, form, chart, and navigation tab must trigger real state changes or backend API calls backed by SQLite.
* **No hardcoded secret requirements:** Include a `.env.example` file. The entire app must boot, seed, analyze new reports, and run seamlessly even when no external API keys are set.
* **Schema & Data Integrity:** Use strict TypeScript types, Zod validation on all POST/PATCH endpoints, and proper foreign-key relations in Prisma (`Product` → `Release` → `FeedbackReport` / `DetectedIssue`, `Alert`).
* **Avoid destructive changes:** Keep code modular, cleanly separated (`/app`, `/components`, `/lib`, `/prisma`), and well-documented.
* **Self-verification:** Do not consider the task complete until you run type-checking, database seeding, unit tests, and the production build—and verify core user flows in the browser without console or network errors.

## F — FORMAT
Execute this project in the following structured phases, verifying each phase before proceeding:

1. **Phase 1 — Plan & Architecture Artifact:** Output a concise implementation plan covering the folder structure, Prisma schema (models + relationships), API endpoint contract, and UI routes.
2. **Phase 2 — Backend, Database & Seed Data:** Initialize the project, install dependencies, define the Prisma schema, run migrations, and write `prisma/seed.ts` with rich, realistic data across at least 9 products (3 Apps, 3 Games, 3 Software/OS), 18+ releases, 50+ feedback reports, detected issue clusters, and alerts.
3. **Phase 3 — AI Analysis Engine & REST APIs:** Implement `/lib/ai-analyzer.ts` (Gemini + deterministic fallback), `/lib/health-score.ts`, and all CRUD + ingestion + simulation + comparison API routes.
4. **Phase 4 — Frontend UI & Visualizations:** Build all pages and reusable components (`Sidebar`, `HealthBadge`, `TrendCharts`, `VersionCompare`, `ReportIngestModal`, `AlertDrawer`).
5. **Phase 5 — Verification Loop:** Run the following checks in the terminal and fix any errors automatically:
   * `npx prisma generate && npx prisma db push && npx tsx prisma/seed.ts`
   * `npm run lint` and `npx tsc --noEmit`
   * `npm test` (unit tests for health scoring & issue classification)
   * `npm run build`
   * Use the browser check (`/browser`) to open the running app, verify the Overview dashboard, filter by Games/Apps/Software, submit a new feedback report, and confirm the health score and issue list update dynamically with zero console/network errors.
6. **Final Summary Output:** Provide:
   * A concise overview of what was built (features + architecture).
   * Exact commands to install, seed, and run locally.
   * A table of implemented API routes.
   * Note on how to optionally enable live Gemini AI analysis via `.env`.