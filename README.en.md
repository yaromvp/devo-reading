<p align="right">
  <a href="README.md">🇪🇸 Español</a> · <strong>🇬🇧 English</strong>
</p>

<div align="center">
  <img src="docs/manual/assets/fosi-morning.png" alt="Fósi, Lumbrera mascot" width="112" />
  <h1>Lumbrera</h1>
  <p>
    <strong>Mobile app and Pastoral Admin Portal for daily Bible reading, private SOAP journaling, prayer tracking, and small-group discipleship.</strong>
  </p>
  <p>
    <img src="https://img.shields.io/badge/Expo_58-React_Native_0.88-1F8A5B?style=flat-square" alt="Expo 58 / React Native 0.88" />
    <img src="https://img.shields.io/badge/Admin-React_19_%2B_Vite_6-0EA5A4?style=flat-square" alt="React 19 + Vite 6" />
    <img src="https://img.shields.io/badge/Backend-Supabase_RLS-176E48?style=flat-square" alt="Supabase RLS" />
    <img src="https://img.shields.io/badge/TypeScript-Monorepo-F59E0B?style=flat-square" alt="TypeScript Monorepo" />
  </p>
</div>

---

## ✨ Preview

<table>
  <tr>
    <td align="center"><img src="docs/manual/screenshots/03-recorrido-spotlight.png" alt="Fósi Spotlight Tour" width="190" /><br /><sub><strong>Spotlight Tour</strong></sub></td>
    <td align="center"><img src="docs/manual/screenshots/04-hoy-soap.png" alt="Today and SOAP Journal" width="190" /><br /><sub><strong>Today &amp; SOAP</strong></sub></td>
    <td align="center"><img src="docs/manual/screenshots/05-lector-biblico.png" alt="Integrated Bible Reader" width="190" /><br /><sub><strong>Bible Reader</strong></sub></td>
    <td align="center"><img src="docs/manual/screenshots/06-calendario.png" alt="Calendar and Grace Catch-up" width="190" /><br /><sub><strong>Calendar &amp; Grace</strong></sub></td>
  </tr>
</table>

---

## 🧩 What Lumbrera Does

### 📱 Mobile App (`apps/mobile`)
- **2×3 Home Hub & Light/Dark Theme**: live-summary navigation to **Today**, **Calendar**, **Plans**, **Bible**, **Prayer**, and **Community**, plus **Profile**.
- **Fósi & First-Login Onboarding**: 5-state daily flame mascot, floating greeting bubble, smart rolling reminders, **native dynamic app icon** (`modules/fosi-icon`), and an 8-step **Spotlight tour** on first login (replayable from *Profile*).
- **Dual Reading Mode & Bible Reader**: structured plans + free reading (full chapters or verse ranges), 7 active translations (bundled offline RVR1960 + downloadable offline packs), reader typography themes, and one-tap quotes to SOAP or Prayer.
- **100% Private SOAP Journal & Prayer Notebook**: personal notes and prayer requests protected by Supabase RLS (never exposed to leaders or admins), with answered prayers, testimonies, and **PDF / Markdown export**.
- **Calendar, Streaks & 66-Book Canon Matrix**: weekly/monthly heatmap with guilt-free **Grace Catch-up** and deduplicated progress across all **66 books (1,189 chapters)**.
- **Offline-First & Community**: local mutation queue and per-user cache, invite-code discipleship groups, friend activity, in-app encouragement messages, and leader role requests.

### 🖥️ Pastoral Web Portal (`apps/admin`)
- **Pastoral Dashboard**: consolidated reading metrics, consistency charts, and follow-up alerts with strict privacy for personal journals.
- **Groups & Discipleship**: group management, invite codes, per-member quantitative reading details, and encouragement messages.
- **Plans CMS & Leaders**: visual plan editor, schedule generator, CSV/JSON import, and leader request approvals (admins).

---

## 🏗️ Monorepo Structure

```text
Reading Devo/
├── apps/
│   ├── mobile/          # Lumbrera mobile app (Expo Router, React Native, native fosi-icon module)
│   └── admin/           # Pastoral Web Portal (React 19 + Vite + TypeScript)
├── packages/
│   └── shared/          # Shared types, 66-book catalog, streaks, progress, offline & Fósi logic
├── supabase/
│   ├── migrations/      # 11 SQL migrations (0001–0011): schema, RLS, pastoral RPCs & avatars
│   └── seed/            # Initial reading plan catalog & optional demo data
├── docs/
│   ├── manual/          # Visual User Manual (interactive HTML, screenshots & PDF)
│   └── *.md             # Architecture, mobile distribution (EAS), roadmap & workflow guides
└── reading_plans/       # Reference Bible reading plan PDFs
```

---

## 🚀 Quick Start

**Prerequisites:** Node.js 20+ and a [Supabase](https://supabase.com) project.

1. **Install dependencies:**
   ```bash
   npm install
   ```
2. **Set up Supabase:**
   Run migrations `0001`–`0011` and `seed/0001_sample_plans.sql` in the **SQL Editor** in the exact order documented in [`supabase/README.md`](supabase/README.md).
3. **Configure environment variables:**
   Copy `.env.example` to `.env` in `apps/mobile/` (`EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`) and `apps/admin/` (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`).
4. **Run locally:**
   ```bash
   npm run mobile   # Mobile app (Expo)
   npm run admin    # Pastoral Portal (Vite)
   ```

---

## 🛠️ Main Commands

| Command | Description |
| :--- | :--- |
| `npm run mobile` | Starts Expo Dev Server (`apps/mobile`) |
| `npm run mobile:android` / `mobile:ios` | Runs local native build on Android / iOS |
| `npm run admin` | Starts Pastoral Web Portal in dev mode (`apps/admin`) |
| `npm run admin:build` | Builds Pastoral Web Portal for production |
| `npm run typecheck` | Runs TypeScript checks across all workspaces |
| `npm run test` | Runs unit tests (`shared`, `admin`, `mobile`) |
| `npm run mobile:build:apk` | Builds an Android `.apk` via EAS (`preview`) |
| `npm run mobile:build:ios` / `mobile:submit:ios` | Builds and submits iOS to TestFlight via EAS |
| `node docs/manual/generate-pdf.mjs` | Regenerates `docs/manual/Manual_Usuario_Lumbrera.pdf` from HTML |

---

## 📚 Documentation & User Manual

- **User Manual (shareable PDF, Spanish):** [`docs/manual/Manual_Usuario_Lumbrera.pdf`](docs/manual/Manual_Usuario_Lumbrera.pdf)
- **Interactive User Manual (HTML, Spanish):** [`docs/manual/manual-usuario.html`](docs/manual/manual-usuario.html)
- **Supabase Migration Guide:** [`supabase/README.md`](supabase/README.md)
- **Mobile Distribution (APK / TestFlight):** [`docs/MOBILE_DISTRIBUTION.md`](docs/MOBILE_DISTRIBUTION.md)
- **Architecture & Roadmap:** [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) · [`docs/ROADMAP.md`](docs/ROADMAP.md)
