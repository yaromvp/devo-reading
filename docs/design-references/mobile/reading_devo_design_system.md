---
name: "Reading Devo"
description: "Warm, joyful, and clutter-free spiritual habit companion design system inspired by Duolingo and YouVersion."
---

## Overview

Reading Devo is a warm, joyful, encouraging, and clutter-free daily companion for Bible reading, guided SOAP reflection, and pastoral care. Designed to feel like a friendly habit partner rather than a rigid checklist or corporate utility, the interface pairs tactile, inviting surfaces with clear progressive disclosure so users always see their next achievable step at a glance.

The design system defaults to a sunlit **Warm Cream** light mode and supports a deliberate **Deep Forest Charcoal** dark mode (`#111916`) with **Elevated Pine** cards (`#192420`) and **Luminous Emerald** (`#47C98A`) accents for calm evening and early-morning devotionals.

## Colors

The palette balances grounding forest neutrals with vibrant emerald action cues, warm amber streak celebrations, serene sky-teal grace catch-ups, and coral-rose prayer accents. In dark mode, high-luminance emerald (`#47C98A`) and warm sun gold (`#F7C45F`) sit on deep pine surfaces (`#111916` and `#192420`) with warm white ink (`#F2F7F4`) to prevent halation while preserving joyful energy.

- **Primary (Emerald):** Drives primary reading actions, active navigation highlights, and daily goal progress.
- **Streak & Celebration (Amber Gold):** Signals daily streaks, milestone celebrations, and the private SOAP devotional journal.
- **Grace Catch-Up (Sky Teal):** Marks gentle catch-up prompts without guilt or punitive framing.
- **Prayer & Heart (Coral Rose):** Highlights prayer requests, reflections, and pastoral care moments.

```yaml
colors:
  vibrant-emerald-olive: "#1F8A5B"
  vibrant-emerald-olive-hover: "#176E48"
  vibrant-emerald-olive-tint: "#E4F5EC"
  luminous-emerald: "#47C98A"
  warm-amber-gold: "#F59E0B"
  warm-amber-gold-tint: "#FEF3C7"
  warm-amber-gold-deep: "#92400E"
  warm-sun-gold: "#F7C45F"
  serene-sky-teal: "#0EA5A4"
  serene-sky-teal-tint: "#E0F7F6"
  serene-sky-teal-deep: "#0F5E5E"
  warm-coral-rose: "#E85D75"
  warm-coral-rose-tint: "#FDECEF"
  warm-coral-rose-deep: "#9B2339"
  light:
    primary: "#1F8A5B"
    on-primary: "#0C0C0C"
    primary-container: "#E4F5EC"
    on-primary-container: "#003921"
    secondary: "#F59E0B"
    on-secondary: "#2A1700"
    secondary-container: "#FEF3C7"
    on-secondary-container: "#92400E"
    tertiary: "#0EA5A4"
    on-tertiary: "#2D2D2D"
    tertiary-container: "#E0F7F6"
    on-tertiary-container: "#0F5E5E"
    coral: "#E85D75"
    on-coral: "#262626"
    coral-container: "#FDECEF"
    on-coral-container: "#9B2339"
    surface: "#FBF9F4"
    on-surface: "#1A2420"
    surface-card: "#FFFFFF"
    on-surface-card: "#1A2420"
    surface-muted: "#F3EFE6"
    on-surface-muted: "#5B6962"
    text-secondary: "#5B6962"
    text-muted: "#8A9690"
    outline: "#EAE4D8"
    outline-variant: "#F3EFE6"
  dark:
    primary: "#47C98A"
    on-primary: "#002111"
    primary-container: "#163829"
    on-primary-container: "#93F7BE"
    secondary: "#F7C45F"
    on-secondary: "#2A1700"
    secondary-container: "#2C2314"
    on-secondary-container: "#FFDDB8"
    tertiary: "#3CBDBB"
    on-tertiary: "#002020"
    tertiary-container: "#103232"
    on-tertiary-container: "#AEFFFD"
    coral: "#EE6179"
    on-coral: "#400011"
    coral-container: "#381820"
    on-coral-container: "#FFD9DC"
    surface: "#111916"
    on-surface: "#F2F7F4"
    surface-card: "#192420"
    on-surface-card: "#F2F7F4"
    surface-muted: "#212F2A"
    on-surface-muted: "#A3AEA8"
    text-secondary: "#A3AEA8"
    text-muted: "#88938E"
    outline: "#2B3A34"
    outline-variant: "#222E29"
```

## Typography

Reading Devo pairs **Rubik** for friendly, approachable headings and section titles with **Plus Jakarta Sans** for crisp, legible UI copy, buttons, and metadata. **Red Hat Mono** is reserved for tabular counters or reference tags when needed. Icons use Google Material Symbols Outlined with uniform weight and subtle filled states for active navigation and completion badges.

```yaml
typography:
  display-lg:
    fontFamily: "Rubik"
    fontSize: 36px
    fontWeight: 700
    lineHeight: 42px
    letterSpacing: -0.5px
  display-lg-mobile:
    fontFamily: "Rubik"
    fontSize: 28px
    fontWeight: 700
    lineHeight: 34px
    letterSpacing: -0.25px
  headline-lg:
    fontFamily: "Rubik"
    fontSize: 24px
    fontWeight: 700
    lineHeight: 30px
    letterSpacing: -0.25px
  headline-md:
    fontFamily: "Rubik"
    fontSize: 20px
    fontWeight: 600
    lineHeight: 26px
    letterSpacing: -0.1px
  title-lg:
    fontFamily: "Rubik"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 24px
  title-md:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 16px
    fontWeight: 700
    lineHeight: 22px
  body-md:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 15px
    fontWeight: 500
    lineHeight: 22px
  body-sm:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 13px
    fontWeight: 500
    lineHeight: 18px
  label-lg:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 14px
    fontWeight: 700
    lineHeight: 18px
  label-md:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 12px
    fontWeight: 700
    lineHeight: 16px
  label-sm:
    fontFamily: "Plus Jakarta Sans"
    fontSize: 11px
    fontWeight: 600
    lineHeight: 14px
```

## Layout & Spacing

Mobile screens use a fluid single-column layout (`390px` target viewport) with `16px` horizontal page margins and `16px`–`20px` vertical gaps between major cards so each section breathes. Internal card padding sits at `16px`–`20px` (`gutter-lg` / `gutter-xl`), keeping interactive rows spacious and touch-friendly (`>= 44px` tap targets). Bottom navigation is fixed with generous bottom safe-area padding on the scrollable main content.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 12px
  gutter-lg: 16px
  gutter-xl: 20px
  section: 24px
  page-margin: 16px
```

## Elevation & Depth

Hierarchy is conveyed through **tonal surface stepping** and subtle `1px` borders rather than heavy drop shadows. In dark mode, Deep Forest Charcoal (`#111916`) forms the canvas, Elevated Pine Surface (`#192420`) lifts primary cards, and `#212F2A` (`surface-muted`) grounds segmented controls and secondary pills, paired with soft `outline` (`#2B3A34`) borders. Primary buttons use a tactile bottom-edge depth (`border-b-2` or subtle inner highlight) inspired by Duolingo's inviting touch targets.

## Shapes

Generous, organic rounded corners reinforce the friendly companion tone: `20px` (`rounded-lg`) for primary cards, `14px` (`rounded-DEFAULT` / `rounded-md`) for interactive buttons, chapter rows, and segmented controls, and `9999px` (`rounded-full`) for streak pills, status badges, and progress bars.

```yaml
rounded:
  sm: 8px
  DEFAULT: 14px
  md: 14px
  lg: 20px
  xl: 24px
  full: 9999px
```

## Motion & Micro-interaction

Motion is warm, snappy, and encouraging. Button presses and tab switches respond immediately (`120ms`), while progress rings and card transitions ease smoothly (`300ms`) to celebrate completion without distracting from reading. All animations respect `prefers-reduced-motion` and animate only `transform`, `opacity`, and color.

```yaml
motion:
  state-change:
    duration: 120ms
    delay: 0ms
    timingFunction: ease-out
  surface-enter:
    duration: 280ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-exit:
    duration: 160ms
    delay: 0ms
    timingFunction: cubic-bezier(0.3, 0, 1, 1)
  progress-fill:
    duration: 450ms
    delay: 80ms
    timingFunction: cubic-bezier(0.22, 1, 0.36, 1)
```

## Voice & Content Strategy

All UI copy is written in natural, warm **Spanish** using the friendly second-person singular (*tú*). Tone is encouraging, pastoral, and celebratory — never legalistic or guilt-inducing ("¡Solo te falta 1 capítulo para mantener tu racha!" instead of "Te falta 1 capítulo"). Headings and labels use sentence case. Action buttons start with clear verbs ("Seguir leyendo", "Leer", "Escribir reflexión de hoy"). Dates follow natural Spanish formatting ("Lunes, 7 de diciembre"), and progress metrics use `tabular-nums` (`66%`, `12%`, `12 días`).

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Badge** → `@components/badge.html` — `badge-numeric`, `badge-dot`
- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Tabs** → `@components/tabs.html` — `tabs-horizontal`, `tabs-with-icon`
- **Typography** → `@components/typography.html` — `typography-display`, `typography-body`, `typography-label`
