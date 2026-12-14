# 🎨 Reading Devo — Paquete de Prompts para Google Stitch

Este documento contiene el **sistema de diseño unificado** y **15 prompts individuales** (10 para la app móvil `apps/mobile` y 5 para el panel web pastoral/administrador `apps/admin`) listos para copiar y pegar en **Google Stitch**.

Cada prompt sigue la mejor práctica para Stitch:
- **Instrucciones de diseño, layout, gráficos e ilustraciones en inglés** (para obtener máxima calidad visual y fidelidad estructural).
- **Todos los textos visibles de la interfaz en español** y alineados 100% con las funciones, datos y etiquetas reales de Reading Devo.

---

## 🚀 Cómo usar estos prompts en Google Stitch

1. **Empieza creando un proyecto en Stitch** (por ejemplo, `Reading Devo — Mobile` y `Reading Devo — Admin Web`).
2. **En tu primera generación**, pega el **Bloque 0 (Master Design System)** seguido inmediatamente del **Prompt #2 (`Hoy`)** para móvil, o del **Prompt #12 (`Resumen Pastoral`)** para web. Eso establecerá la identidad visual base del proyecto.
3. **Para cada pantalla siguiente**, pega una línea corta de recordatorio (*"Using the same Reading Devo Design System..."*) o vuelve a incluir el **Bloque 0** si inicias un hilo nuevo.
4. **Para obtener variantes en Modo Oscuro**, agrega al final de cualquier prompt:
   > `Generate this exact screen in Dark Mode using Deep Forest Charcoal (#111916) background, Elevated Pine Surface (#192420) cards, Luminous Emerald (#47C98A) primary accents, Warm Sun Gold (#F7C45F) streaks, and high-contrast warm white (#F2F7F4) text.`

---

## 0. Master Design System Block (Reutilizable)

Copia este bloque al inicio de tu sesión en Stitch para garantizar consistencia visual entre todas las pantallas:

```text
DESIGN SYSTEM — "Reading Devo" (Warm, Friendly, Duolingo + YouVersion Inspired Spiritual Habit App)

Brand Personality:
Warm, joyful, encouraging, modern, and clutter-free. Feels like a friendly daily companion for Bible reading, reflection, and pastoral care — never rigid, punitive, or overly corporate.

Color Palette (Light Mode Default):
- Canvas Background: Warm Cream (#FBF9F4)
- Card Surface: Pure White (#FFFFFF) with subtle warm border (#EAE4D8) and soft elevation shadow
- Muted Surface / Chips: Soft Sand (#F3EFE6)
- Primary Action (Vibrant Emerald Olive): #1F8A5B (hover/pressed: #176E48, soft tint: #E4F5EC)
- Streak & Celebration Accent (Warm Amber Gold): #F59E0B (soft tint: #FEF3C7, deep text: #92400E)
- Grace Catch-up Accent (Serene Sky Teal): #0EA5A4 (soft tint: #E0F7F6, deep text: #0F5E5E)
- Prayer & Heart Accent (Warm Coral Rose): #E85D75 (soft tint: #FDECEF, deep text: #9B2339)
- Text Primary: Deep Forest Ink (#1A2420)
- Text Secondary: Warm Slate (#5B6962)
- Text Muted: Soft Sage Gray (#8A9690)

Typography & Shapes:
- Friendly geometric rounded sans-serif for headings & UI (e.g., Plus Jakarta Sans or Nunito), crisp readable serif option ONLY inside the Bible Reader text area.
- Generous rounded corners: 20px for main cards, 14px for buttons & inputs, full pill (999px) for badges, streak counters, and filter chips.
- Tactile, inviting primary buttons with subtle bottom depth or soft glow (Duolingo-inspired friendliness without looking childish).

Visual Graphics & Illustration Style:
- Flat-meets-soft-gradient vector illustrations with warm organic tones (emerald, amber, terracotta, teal).
- Prominent visual progress rings, rounded progress bars, streak flame badges, mini activity bar charts, and friendly icons to guide navigation at a glance.
- All visible UI labels, headings, buttons, tabs, and sample data MUST be in natural Spanish.
```

---

# 📱 Parte A — App Móvil (`apps/mobile`)

---

## Prompt 1: Autenticación (`Login` y `Registro`)
**Pantalla real:** `apps/mobile/app/(auth)/login.tsx` y `register.tsx`

```text
Design a friendly, welcoming mobile onboarding & login screen for "Reading Devo" (iOS/Android mobile app, 390x844 viewport) using the Reading Devo Design System (Warm Cream #FBF9F4 background, Vibrant Emerald #1F8A5B primary, Warm Amber #F59E0B accent, rounded 20px cards).

Layout & Visual Hierarchy:
1. Top Hero Illustration (top 32% of screen): A warm, expressive flat-vector illustration showing an open glowing Bible with soft botanical leaves, a sunrise amber arc, and subtle sparkles — conveying peace, daily rhythm, and encouragement.
2. App Identity centered below the illustration:
   - App title: "Reading Devo" in bold rounded typography.
   - Friendly subtitle: "Tu compañero diario de lectura bíblica, oración y crecimiento."
3. Segmented pill toggle switching between "Iniciar sesión" (active emerald pill) and "Crear cuenta".
4. Clean white rounded card containing:
   - Input field with icon: "Correo electrónico" (placeholder: "tu@correo.com").
   - Password input with visibility eye icon: "Contraseña".
   - Full-width tactile emerald primary button: "Entrar a mi lectura".
   - Subtle helper link below: "¿Olvidaste tu contraseña?".
5. Bottom reassuring trust strip with small illustrated icons:
   - Shield icon + "Tu diario SOAP y oraciones son 100% privados"
   - Cloud-check icon + "Funciona incluso sin conexión"

Ensure generous whitespace, clear tap targets, and zero clutter. All visible text in Spanish.
```

---

## Prompt 2: Pestaña `Hoy` — Vista Diaria (Hero + Plan/Libre + SOAP)
**Pantalla real:** `apps/mobile/app/(tabs)/index.tsx`

```text
Design the main "Hoy" (Today) home screen for the "Reading Devo" mobile app (390x844 viewport) using the Reading Devo Design System. This screen must solve visual density by using progressive disclosure, a celebratory hero progress ring, and clear visual cues.

Layout from top to bottom:
1. Top Header Bar:
   - Left: Warm greeting "Buenos días, Carlos" with date subtitle "Lunes, 7 de diciembre".
   - Right: Two compact pill badges: a glowing amber streak pill ("🔥 12 días") and a circular user avatar button ("CM") with a subtle green online dot.
2. Daily Progress Hero Card (soft emerald-to-mint subtle gradient or white card with emerald accent border):
   - Left side: Circular SVG progress ring showing "66%" (2 de 3 capítulos hoy) with a cheerful check badge inside.
   - Right side: Title "Tu meta de hoy", subtitle "¡Solo te falta 1 capítulo para mantener tu racha!", and a compact pill button "Seguir leyendo →".
3. Mode Switcher (rounded pill segmented control with icons):
   - Active tab: "📖 Mi Plan"
   - Inactive tab: "✨ Lectura Libre"
4. Active Plan Card ("Mi Plan"):
   - Plan badge pill: "Plan Anual · Día 45 de 365" + plan switcher chevron if user has multiple plans.
   - Plan title: "Biblia en un Año (Cronológico)" with a rounded horizontal progress bar (12%).
   - Checklist of today's chapters as tactile interactive rows:
     - Row 1 (completed, soft emerald tint): Checked circle + "Salmos 23" + "Leído" pill.
     - Row 2 (completed, soft emerald tint): Checked circle + "Salmos 24" + "Leído" pill.
     - Row 3 (pending, crisp white with accent): Unchecked circle + "Salmos 25" + compact primary button "Leer" (opens Bible Reader).
5. Compact Collapsible Guided SOAP Journal Card (warm amber-cream accent tint):
   - Header with notebook icon: "Diario Devocional SOAP" + lock badge "Privado".
   - Visual 4-step mini pill indicator showing progress: [S Escritura ✓] [O Observación] [A Aplicación] [P Oración].
   - Short encouraging prompt: "Guarda lo que Dios te habló hoy en Salmos 23."
   - Primary outlined amber button: "Escribir reflexión de hoy" + secondary link "Ver notas recientes (4)".
6. Bottom Navigation Bar (5 tabs, clean white surface with active emerald pill highlight):
   - "Hoy" (active, sun icon), "Calendario", "Planes", "Biblia", "Oración".

Keep the screen airy, scannable, and joyful like Duolingo/YouVersion. All visible text in Spanish.
```

---

## Prompt 3: Pestaña `Calendario` — Semanal, Mensual y *Grace Catch-up*
**Pantalla real:** `apps/mobile/app/(tabs)/calendar.tsx`

```text
Design the "Calendario" (Calendar & Habit Analytics) mobile screen for "Reading Devo" (390x844 viewport) using the Reading Devo Design System.

Layout from top to bottom:
1. Header: Title "Calendario" on the left, segmented toggle pill on the right: "Semanal" | "Mensual" (show "Mensual" active or a rich combined overview with Weekly Strip + Analytics).
2. Streak & Consistency Summary Row (2 side-by-side colorful visual cards):
   - Card 1 (Warm Amber tint): Flame illustration + big number "12 días" + label "Racha activa".
   - Card 2 (Vibrant Emerald tint): Mini donut chart showing "84%" + label "Constancia del mes" + subtitle "21 de 25 días".
3. Friendly "Grace Catch-up" Banner (Serene Sky Teal #E0F7F6 card with a gentle bird/leaf illustration):
   - Title: "Modo Gracia disponible"
   - Subtitle: "Tienes 2 días pendientes en tu plan. Ponte al día sin culpa o reprograma a tu ritmo."
   - Action pill button in teal (#0EA5A4): "Ponerme al día".
4. Weekly Activity Bar Chart Card (White rounded card):
   - Header: "Capítulos esta semana" + total pill "14 caps".
   - Clean 7-day rounded vertical bar chart (L, M, X, J, V, S, D): completed days in vibrant emerald (#1F8A5B), Grace Catch-up day in serene teal (#0EA5A4), today highlighted with an amber ring.
5. Monthly Habit Heatmap Calendar Card (White rounded card):
   - Month navigation: "< Diciembre 2026 >"
   - 7-column calendar grid with rounded square cells:
     - Normal completed days: rich emerald green.
     - Grace Catch-up completed days: serene teal with small star dot.
     - Days with SOAP reflection notes: tiny amber corner dot.
     - Selected day: bold outline ring.
   - Compact legend at the bottom: "● Normal · ● Modo Gracia · ● Con nota SOAP".
6. Selected Day Detail Card below the calendar:
   - "Jueves 3 de diciembre · 2 capítulos"
   - Chips for "Salmos 21", "Salmos 22" + badge "1 reflexión SOAP".
7. Bottom Navigation Bar with "Calendario" active.

Make the charts look crisp, modern, and motivating. All visible text in Spanish.
```

---

## Prompt 4: Pestaña `Planes` — Catálogo Visual con Portadas
**Pantalla real:** `apps/mobile/app/(tabs)/plans.tsx`

```text
Design the "Planes" (Reading Plans Catalog) mobile screen for "Reading Devo" (390x844 viewport) using the Reading Devo Design System.

Layout from top to bottom:
1. Header: Title "Planes de lectura" + subtitle pill "2 activos".
2. Horizontal Scrollable Category Filter Chips with friendly icons:
   - "Todos" (active emerald pill)
   - "📖 Estudio de Libro"
   - "✨ Temático"
   - "🗓️ Anual"
   - "🧭 Cronológico"
   - "🌟 Especial"
   - "⛪ Iglesia"
3. "Tus planes activos" Horizontal Carousel (or highlighted top card):
   - Visual card with a rich illustrated banner header (warm sunrise over hills):
   - Category pill "Anual" + badge "Activo" in emerald.
   - Title: "Biblia en un Año (Cronológico)"
   - Progress bar with milestone indicator: "Día 45 de 365 · 12%"
   - Two crisp buttons: Primary "Ir a hoy" and subtle icon button for pause/details.
4. "Explorar catálogo" Vertical List of Illustrated Plan Cards:
   - Each card has a vibrant left or top vector cover illustration matching its theme, clear title, duration pill ("30 días", "21 días"), short 2-line description, and category badge:
     - Card 1: "Sabiduría en Proverbios" · "31 días" · "Estudio de Libro" · Illustrated golden scroll cover · Button "Iniciar plan".
     - Card 2: "Paz en medio de la ansiedad" · "14 días" · "Temático" · Illustrated calm teal waves & olive branch cover · Button "Ver plan".
     - Card 3: "Evangelio de Juan en 21 días" · "21 días" · "Iglesia" · Badge "Oficial" · Illustrated warm lantern cover · Button "Iniciar plan".
5. Bottom Navigation Bar with "Planes" active.

Prioritize visual storytelling through illustrated covers so browsing feels inviting like YouVersion. All visible text in Spanish.
```

---

## Prompt 5: Detalle de Plan (`plan/[id].tsx`) — Ruta Visual de Progreso
**Pantalla real:** `apps/mobile/app/plan/[id].tsx`

```text
Design the "Detalle del Plan" (Plan Detail & Journey Path) mobile screen for "Reading Devo" (390x844 viewport) using the Reading Devo Design System.

Layout from top to bottom:
1. Illustrated Hero Header (top 28%):
   - Full-bleed warm vector illustration (golden hills, open book, path winding upward) with back button ("←") and share/options icon overlay.
   - Floating category pill: "Estudio de Libro · 31 días".
   - Bold title: "Sabiduría en Proverbios" and short description: "Un capítulo diario de Proverbios para tomar decisiones con sabiduría práctica."
2. Progress Summary Card overlapping the hero bottom edge:
   - Visual progress bar showing "12 de 31 días completados (39%)".
   - Primary CTA button: "Continuar Día 13" + secondary subtle actions ("Pausar", "Reiniciar").
3. Visual Journey Timeline ("Recorrido del plan") inspired by Duolingo's friendly learning path:
   - Vertical connected path with circular numbered milestone nodes on the left and clean rounded cards on the right:
     - Node 11 (Completed): Solid emerald circle with white checkmark + card "Día 11 · Proverbios 11" + "Completado" badge.
     - Node 12 (Completed): Solid emerald circle with white checkmark + card "Día 12 · Proverbios 12" + "Completado" badge.
     - Node 13 (Current Day — highlighted with glowing amber/emerald ring): "Día 13 · Hoy" + devotional title "Palabras que edifican" + portion pill "Proverbios 13" + memory verse preview + button "Leer ahora".
     - Node 14 (Upcoming): Soft muted circle "14" + card "Día 14 · Proverbios 14".
     - Node 15 (Milestone): Star badge node "15 · Mitad del plan".

Clean, celebratory, and immediately understandable. All visible text in Spanish.
```

---

## Prompt 6: Pestaña `Biblia` — Matriz Canónica de los 66 Libros (`yearly.tsx`)
**Pantalla real:** `apps/mobile/app/(tabs)/yearly.tsx`

```text
Design the "Biblia" (66-Book Canonical Progress Matrix) mobile screen for "Reading Devo" (390x844 viewport) using the Reading Devo Design System. This screen must turn 66 books and 1,189 chapters into an inspiring, easy-to-navigate visual map.

Layout from top to bottom:
1. Header: Title "Mi Biblia" + scope toggle pill on right ("Este año" | "Histórico").
2. Hero Annual Progress Gauge Card (white card with subtle warm-gold & emerald accents):
   - Large semi-circular or circular progress gauge showing "28%" in bold with subtitle "332 / 1,189 capítulos".
   - Below gauge, 3 compact visual stat pills:
     - "📚 14 / 66 libros"
     - "⚡ Ritmo: 3.1 caps/día"
     - "🎯 Meta: Oct 2027"
3. Search & Filter Bar:
   - Rounded search input: "Buscar libro (ej. Salmos, Juan...)"
   - Segmented pills for Testament: "Todos" | "Antiguo (39)" | "Nuevo (27)"
   - Compact status filter chips: "Todos", "Completados", "En progreso", "Pendientes".
4. Visual Bible Section Cards (Grouped visually with friendly section icons & section progress bar):
   - Section Header: "📜 Pentateuco" with progress pill "5 / 5 libros · 100%" (emerald badge).
   - 3-column grid of rounded Book Tiles:
     - Completed book tile (e.g., "Génesis · 50/50"): Solid soft-emerald card with green check badge and full mini progress bar.
     - In-progress book tile (e.g., "Salmos · 42/150"): Crisp white card with warm amber border, circular mini-progress indicator, and chapter fraction.
     - Unread book tile (e.g., "Levítico · 0/27"): Soft sand muted card with clean typography.
   - Next Section Header visible below: "🎵 Libros Poéticos" (2 / 5 libros) and "✝️ Evangelios" (3 / 4 libros).
5. Bottom Navigation Bar with "Biblia" active.

Tapping any book tile implies opening a chapter grid modal. Keep density comfortable and scannable. All visible text in Spanish.
```

---

## Prompt 7: Lector Bíblico Integrado (`reader.tsx`)
**Pantalla real:** `apps/mobile/app/reader.tsx`

```text
Design the integrated "Lector Bíblico" (Bible Reader) mobile screen for "Reading Devo" (390x844 viewport) using the Reading Devo Design System. Prioritize calm, distraction-free readability with joyful, intuitive verse actions.

Layout from top to bottom:
1. Minimal Top Navigation Bar:
   - Left: Back arrow "←".
   - Center: Interactive book/chapter pill selector "Salmos 23 ▾" + translation pill "RVR1960".
   - Right: Typography settings icon ("Aa") and offline cached badge (tiny green cloud-check).
2. Clean Reading Canvas (Warm Paper Cream #FBF9F4, generous margins, comfortable serif typography):
   - Chapter title: "Salmos 23" with subtle subtitle "Jehová es mi pastor".
   - Numbered verses in crisp serif font with generous line height:
     - Verse 1: "¹ Jehová es mi pastor; nada me faltará." (highlighted in soft warm amber #FEF3C7 as user-selected!).
     - Verse 2: "² En lugares de delicados pastos me hará descansar; junto a aguas de reposo me pastoreará." (also selected).
     - Verses 3–6 cleanly formatted below.
3. Floating Contextual Verse Action Bar (appears smoothly above the bottom bar when verses are selected, elevated white pill card with colorful icons):
   - Selected count label: "Salmos 23:1–2"
   - 3 clear icon+label actions:
     - "Copiar" (slate icon)
     - "Citar en SOAP" (warm amber notebook icon)
     - "Orar esto" (coral heart icon)
4. Bottom Chapter Navigation & Completion Footer:
   - Left button: "‹ Cap. 22"
   - Center primary emerald pill button: "✓ Marcar leído" (tactile, celebratory)
   - Right button: "Cap. 24 ›"

Clean, peaceful, and effortless like YouVersion's best reading experience. All visible text in Spanish.
```

---

## Prompt 8: Pestaña `Oración` — Cuaderno Privado y Testimonios (`prayers.tsx`)
**Pantalla real:** `apps/mobile/app/(tabs)/prayers.tsx`

```text
Design the "Oración" (Private Prayer Journal) mobile screen for "Reading Devo" (390x844 viewport) using the Reading Devo Design System, incorporating the Warm Coral Rose (#E85D75) and Warm Amber Gold (#F59E0B) accents.

Layout from top to bottom:
1. Header:
   - Title "Oración" with lock pill "100% Privado" and an export icon button on the right.
2. Visual Prayer Stats Row (2 warm illustrated mini-cards):
   - Card 1 (Soft Coral tint #FDECEF): Heart-sparkle icon + "7 Activas" + subtitle "En intercesión".
   - Card 2 (Warm Gold tint #FEF3C7): Trophy/star icon + "14 Contestadas" + subtitle "Testimonios".
3. Search bar ("Buscar petición o pasaje...") + Filter Chips: "Todas" (active), "Activas", "Contestadas".
4. Prayer Cards List:
   - Card 1 (Active Prayer — crisp white card with coral left accent):
     - Title: "Salud y recuperación de mamá"
     - Linked Bible passage chip: "📖 Filipenses 4:6–7" (clickable pill)
     - Short 2-line preview + date "Hace 3 días"
     - Action button: Soft gold pill "✨ Marcar contestada" + edit icon.
   - Card 2 (Answered Prayer — celebratory warm golden-cream card with gold border & ribbon badge):
     - Badge: "🎉 Contestada · 2 dic"
     - Title: "Sabiduría para el nuevo proyecto laboral"
     - Highlighted testimony box: "Testimonio: Se abrió una puerta inesperada con paz y claridad."
     - Linked passage chip: "📖 Proverbios 3:5–6".
5. Floating Action Button (FAB) in bottom-right above tab bar:
   - Tactile rounded pill button in Coral Rose or Emerald: "+ Nueva petición".
6. Bottom Navigation Bar with "Oración" active.

Warm, deeply personal, and encouraging. All visible text in Spanish.
```

---

## Prompt 9: `Perfil`, Grupos de Discipulado y Ajustes (`profile.tsx`)
**Pantalla real:** `apps/mobile/app/profile.tsx`

```text
Design the "Perfil y Comunidad" (Profile, Discipleship Groups & Settings) mobile screen for "Reading Devo" (390x844 viewport) using the Reading Devo Design System.

Layout from top to bottom:
1. Top Profile Header Card (warm illustrated banner accent):
   - Large circular avatar with initials "CM" + edit badge.
   - Name: "Carlos Mendoza", email "carlos@ejemplo.com".
   - Role pill badge: "Miembro" (or "Líder" in gold) + translation chip "Traducción: RVR1960".
2. "Mis Grupos de Discipulado" Section Card (featured prominently with community illustration icon):
   - Group mini-card: "Célula Jóvenes Norte" · "Líder: Pastor David" · "12 miembros" + chevron "Ver resumen →".
   - Action row: Outlined button "Unirme con código" + subtle link "Solicitar ser líder".
   - Reassuring privacy note with lock icon: "Tus líderes solo ven tu avance de lectura, nunca tus notas ni oraciones."
3. "Hábito y Preferencias" Grouped Modular Cards with colorful rounded icon badges:
   - Row 1 (Amber bell icon): "Recordatorio diario" · Toggle ON · "Todos los días a las 07:00".
   - Row 2 (Indigo/Sun icon): "Tema de la app" · 3-way pill selector: "Sistema" | "Claro" | "Oscuro".
   - Row 3 (Teal cloud icon): "Sincronización offline" · Green badge "Todo al día" · "0 pendientes".
   - Row 4 (Emerald book-export icon): "Exportar mi diario" · Subtitle "Descarga tus notas SOAP y oraciones (PDF / Markdown)".
4. Bottom subtle danger-outlined button: "Cerrar sesión".

Clean, organized into digestible cards instead of a long raw form. All visible text in Spanish.
```

---

## Prompt 10: Modales Clave (`Grace Catch-up`, `SOAP Guiado` y `Exportar`)
**Componentes reales:** `GraceCatchUpModal.tsx`, `SoapJournalCard.tsx`, `JournalExportModal.tsx`

```text
Design a clean showcase of 3 mobile bottom-sheet modals (each shown clearly as a 390px-wide mobile sheet overlay on dimmed warm backdrop) for "Reading Devo" using the Reading Devo Design System:

Sheet 1 — "Modo Gracia (Grace Catch-up)":
- Serene teal header with friendly olive-branch illustration: "Ponte al día sin culpa".
- Explains: "Tienes 2 días atrasados en 'Biblia en un Año'. Elige cómo prefieres continuar:"
- Two visual option cards:
  - Option A: "Leer capítulos pendientes ahora" (lists checkboxes for "Día 43: Salmos 19–20", "Día 44: Salmos 21–22").
  - Option B (recommended highlight): "Reprogramar mi plan desde hoy" (shifts schedule smoothly, zero penalty).
- Primary teal CTA: "Aplicar Modo Gracia".

Sheet 2 — "Nueva Reflexión SOAP (Guiada)":
- Header: "Diario SOAP" + linked passage pill "📖 Salmos 23" + favorite star toggle.
- Visual 4-letter colored step tabs: [S Escritura] (active amber) · [O Observación] · [A Aplicación] · [P Oración].
- Focused writing area with friendly placeholder: "¿Qué versículo tocó tu corazón hoy?"
- Tag chips below: "+ Gratitud", "+ Confianza", "+ Dirección".
- Bottom bar: "Guardar reflexión" emerald button.

Sheet 3 — "Exportar mi Diario":
- Warm illustration icon + title "Respalda tu caminar espiritual".
- Toggle checkboxes: "Incluir Diario SOAP (18 notas)" and "Incluir Oraciones (21 peticiones)".
- Format visual cards: "📄 Documento Markdown" and "🖨️ Imprimir / PDF".
- Primary button: "Generar exportación".

All visible text in Spanish. Crisp, friendly, and uncluttered.
```

---

# 💻 Parte B — Panel Web Pastoral y Administrador (`apps/admin`)

---

## Prompt 11: Login Pastoral Web (`LoginPage.tsx`)
**Pantalla real:** `apps/admin/src/pages/LoginPage.tsx`

```text
Design a modern, warm desktop web login page (1440x900 viewport) for the "Reading Devo — Panel Pastoral" web application using the Reading Devo Design System (Warm Cream #FBF9F4, Vibrant Emerald #1F8A5B, Warm Amber #F59E0B, rounded cards).

Split-screen layout (50/50):
- Left Side (Warm Emerald-to-Forest gradient panel with expressive flat-vector illustration):
  - Brand logo: Open book + warm sunrise icon + "Reading Devo · Panel Pastoral".
  - Expressive illustration showing a shepherd/pastor encouraging a diverse community reading together with glowing progress rings.
  - Headline: "Acompaña el hábito bíblico de tu comunidad con cercanía y respeto."
  - 3 clean feature pills with icons:
    - "📊 Métricas en vivo por grupo"
    - "🤝 Seguimiento pastoral oportuno"
    - "🔒 Privacidad total de notas íntimas"
- Right Side (Warm Cream #FBF9F4 background with centered crisp white login card):
  - Title: "Iniciar sesión"
  - Subtitle: "Acceso exclusivo para líderes y administradores."
  - Email input ("Correo electrónico"), Password input ("Contraseña").
  - Full-width tactile emerald button: "Entrar al Panel Pastoral".
  - Theme toggle (Light/Dark) in top-right corner.

Warm, trustworthy, and approachable. All visible text in Spanish.
```

---

## Prompt 12: Resumen Pastoral — Dashboard con Gráficas (`DashboardPage.tsx`)
**Pantalla real:** `apps/admin/src/pages/DashboardPage.tsx`

```text
Design the "Resumen Pastoral" (Pastoral Overview Dashboard) desktop web page (1440x900 viewport) for "Reading Devo" using the Reading Devo Design System. Replace dry tables with friendly visual charts and actionable pastoral cards.

Shell Layout:
- Left Sidebar (260px, crisp white surface with subtle warm border):
  - Brand: "📖 Reading Devo" + subtitle "Panel Pastoral".
  - Navigation items with rounded pill active state (emerald soft fill):
    - "Resumen Pastoral" (active)
    - "Grupos y Discipulado" (with amber badge "4")
    - "Catálogo de Planes (CMS)"
    - "Líderes y Solicitudes" (with coral notification badge "2")
  - Bottom sidebar: User card ("Pastor David · Administrador"), Theme toggle, "Cerrar sesión".

Main Content Area (Warm Cream #FBF9F4):
1. Page Header:
   - Title: "Resumen Pastoral" + subtitle "Supervisión cuantitativa en vivo · Actualizado 12:15".
   - Right controls: Segmented pill ("Todos los grupos" | "Mis grupos") + "Actualizar" button.
2. Privacy Trust Banner (slim soft-teal info pill): "🔒 Privacidad protegida: solo se muestran métricas de lectura, nunca notas SOAP ni oraciones personales."
3. 4 Colorful KPI Cards in a row (each with rounded icon container + mini trend sparkline):
   - "Miembros totales": "84" (+6 este mes) — Emerald icon.
   - "Activos últimos 7 días": "66 (79%)" — Vibrant emerald ring indicator.
   - "Capítulos leídos (7d)": "412" — Warm amber book icon + upward sparkline.
   - "Necesitan seguimiento": "9" (+5 días sin leer) — Soft coral alert icon.
4. Visual Analytics Row (2 side-by-side white cards):
   - Left Card (60% width): "Actividad por Grupo (Últimos 7 días)" — Clean horizontal rounded bar chart comparing 4 groups ("Jóvenes Norte", "Matrimonios Sur", "Nuevos Creyentes", "Líderes Central") with active % badges.
   - Right Card (40% width): "Salud del Hábito Comunitario" — Friendly Donut Chart showing breakdown: Activos (68%, emerald), Moderados (17%, amber), Recién unidos (4%, teal), Seguimiento +5d (11%, coral).
5. "Alertas de Seguimiento Pastoral (+5 días sin leer)" Action Card:
   - Clean list of 3 members needing gentle encouragement, each row showing avatar initials, name, group pill, "Última lectura: hace 7 días", and two clear buttons: "Ver detalle" and warm amber CTA "💛 Enviar ánimo".

All visible text in Spanish. Joyful, clear, and deeply helpful for pastors.
```

---

## Prompt 13: Grupos y Discipulado (`GroupsPage.tsx`)
**Pantalla real:** `apps/admin/src/pages/GroupsPage.tsx`

```text
Design the "Grupos y Discipulado" (Groups & Discipleship Management) desktop web page (1440x900 viewport) for "Reading Devo" using the Reading Devo Design System, keeping the same left sidebar.

Main Content Layout (Master-Detail Split View):
1. Top Header: Title "Grupos y Discipulado" + primary emerald button "+ Nuevo grupo".
2. Left Column (32% width — Group Selector List):
   - Scope pill ("Todos" | "Mis grupos").
   - Rounded selectable Group Cards, each showing group name, member count pill, mini health progress bar, and active plan tag:
     - Selected card (emerald border & soft fill): "Célula Jóvenes Norte" · "18 miembros" · "83% activos" · Plan: "Biblia en un Año".
     - Card 2: "Matrimonios Sur" · "24 miembros" · "75% activos".
     - Card 3: "Nuevos Creyentes" · "14 miembros" · "64% activos".
3. Right Column (68% width — Selected Group Detail Panel):
   - Group Hero Banner Card:
     - Title "Célula Jóvenes Norte", Leader "Pastor David", Active Plan pill "📖 Biblia en un Año".
     - Prominent Invite Code Card (warm amber-sand tint): Code "JOVEN26" in bold monospace + tactile "Copiar código" and "Compartir invitación" buttons + regenerate icon.
     - Visual Group Health Bar showing proportion of Activos / Moderados / Seguimiento.
   - Filter & Search Bar: Search input ("Buscar miembro...") + status pills ("Todos", "Activos", "Moderados", "Nuevos", "Seguimiento +5d").
   - Clean Member Table / Card Rows:
     - Columns: Miembro (avatar + name), Estado (colored pill badge: Activo / Moderado / Seguimiento), Últimos 7 días (mini visual dot strip of 7 days + chapter count), Última lectura, Modo ("Plan" or "Lectura libre"), Acciones ("Ver avance" + "💛 Animar").

All visible text in Spanish. Airy, scannable, and welcoming.
```

---

## Prompt 14: Catálogo de Planes CMS + Vista Previa Móvil (`PlansCmsPage.tsx`)
**Pantalla real:** `apps/admin/src/pages/PlansCmsPage.tsx` y `PlanEditorView.tsx`

```text
Design the "Catálogo de Planes (CMS)" desktop web interface (1440x900 viewport) for "Reading Devo" using the Reading Devo Design System, keeping the same left sidebar.

Showcase a modern Plan CMS & Editor view with a live Mobile Preview:
1. Top Header:
   - Title: "Catálogo de Planes (CMS)"
   - Right actions: Secondary button "Importar JSON", Secondary "Generar plan asistido ✨", Primary emerald button "+ Crear plan".
2. Compact KPI Row (4 mini stat pills): "12 Planes totales" · "9 Publicados" · "3 Borradores" · "246 Inscripciones activas".
3. Filter Bar: Search input ("Buscar plan...") + Status pills ("Todos", "Publicados", "Borradores") + Category dropdown ("Todas las categorías").
4. Visual Plan Grid / Editor Split (showing the Plan Catalog cards on the left and a docked "Vista Previa Móvil" card on the right):
   - Left (65% width): Clean illustrated Plan Cards showing cover thumbnail, title ("Sabiduría en Proverbios"), category pill ("Estudio de Libro"), "31 días", status badge ("Publicado" emerald or "Borrador" amber), enrolled users count ("64 inscritos"), and quick action buttons ("Editar días", "Duplicar", "Publicar/Ocultar").
   - Right (35% width): Elevated "📱 Vista Previa en App Móvil" panel displaying a realistic rounded smartphone frame previewing how the selected plan looks to members (cover illustration, progress bar, Day 1 portions "Proverbios 1", devotional title).

Clean, creative, and effortless for church admins. All visible text in Spanish.
```

---

## Prompt 15: Líderes y Solicitudes (`LeadersPage.tsx`)
**Pantalla real:** `apps/admin/src/pages/LeadersPage.tsx`

```text
Design the "Líderes y Solicitudes" (Leaders & Role Approvals) desktop web page (1440x900 viewport) for "Reading Devo" using the Reading Devo Design System, keeping the same left sidebar with "Líderes y Solicitudes" active.

Main Content Area:
1. Page Header:
   - Title: "Líderes y Solicitudes"
   - Subtitle: "Aprueba solicitudes de liderazgo y gestiona permisos de acompañantes pastorales."
2. Top Section — "Solicitudes de Liderazgo" (White card with warm coral/amber pending highlight):
   - Header with segmented tabs: "Pendientes (2)" (active) | "Historial (8)".
   - Friendly Request Cards (instead of dense table rows):
     - Card 1: Avatar "AG" + "Ana Gómez" (`ana@iglesia.org`) + badge "Pendiente" + date "Solicitado el 5 dic" + motivation note quote ("Quisiera acompañar al grupo de jóvenes universitarios este trimestre.") + clear action buttons: Emerald "✓ Aprobar como Líder" and subtle outlined "Rechazar".
     - Card 2: Avatar "MR" + "Mateo Ríos" (`mateo@iglesia.org`) + badge "Pendiente" + motivation note + action buttons.
3. Bottom Section — "Directorio de Usuarios y Roles":
   - Search bar ("Buscar por nombre o correo...") + role filter pills ("Todos", "Líderes", "Miembros").
   - Clean list of user rows with avatar, name, email, current role pill ("Líder" in warm gold, "Miembro" in soft sand), groups led count, and clear toggle button ("Promover a Líder" or "Cambiar a Miembro").

Clear visual hierarchy, zero confusion around permissions. All visible text in Spanish.
```
