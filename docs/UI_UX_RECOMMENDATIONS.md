# ✨ Reading Devo — Guía de Recomendaciones UX/UI y Gráficos de Navegación

Esta guía complementa [STITCH_UI_PROMPTS.md](STITCH_UI_PROMPTS.md) con recomendaciones concretas basadas en el análisis real del código actual de `apps/mobile` y `apps/admin`. Sirve tanto para evaluar tus pantallas en **Google Stitch** como hoja de ruta cuando pases a implementar el rediseño en código.

---

## 1. Las 6 Mejoras UX de Mayor Impacto

### 1.1 Descongestionar la pantalla `Hoy` con divulgación progresiva
- **Situación actual (`apps/mobile/app/(tabs)/index.tsx`):** Apila en una sola pantalla de 1,420 líneas el Plan Activo, Lectura Libre, Lecturas de Hoy, el formulario completo del Diario SOAP (4 cajas de texto + etiquetas + favorito) y las Notas Recientes. Esto abruma a usuarios nuevos.
- **Recomendación:**
  1. **Hero superior con Anillo de Progreso + Racha:** Que al abrir la app el usuario entienda en 1 segundo cuánto le falta hoy y qué botón tocar (*"Seguir leyendo →"*).
  2. **Diario SOAP colapsable o en Bottom Sheet guiado por pasos (`S · O · A · P`):** Mostrar en `Hoy` una tarjeta compacta con el estado de avance (`[S ✓] [O] [A] [P]`) y abrir el editor guiado al tocar *"Escribir reflexión de hoy"*.
  3. **Acceso directo al Lector Bíblico desde cada capítulo del día:** Un botón claro `"Leer"` junto al checkbox para reducir saltos innecesarios.

### 1.2 Hacer la navegación "autoexplicativa" mediante gráficos
En lugar de depender solo de texto para orientar al usuario:
- **En `Planes` y `Detalle de Plan`:** Sustituir listas planas de días por una **ruta visual conectada** (nodos completados en verde, día actual iluminado en ámbar, hitos intermedios con estrella) y portadas ilustradas por categoría (`book_study`, `thematic`, `yearly`, `chronological`, `seasonal`, `church`).
- **En `Biblia` (`yearly.tsx`):** Antes de mostrar los 66 libros, dar contexto con un **medidor circular del progreso total (1,189 capítulos)** y **tarjetas de sección con íconos y barra propia** (Pentateuco, Históricos, Poéticos, Profetas, Evangelios, Epístolas, etc.) para que el usuario ubique su avance de un vistazo.
- **En `Calendario` (`calendar.tsx`):** Acompañar el heatmap mensual con un **gráfico de barras de 7 días** y una **dona de constancia mensual**, diferenciando claramente en color el ritmo normal (esmeralda) del **Modo Gracia** (teal sereno).

### 1.3 Celebrar el hábito sin generar culpa (Identidad Duolingo + Gracia)
- **Rachas amigables:** Mostrar la racha (`🔥 12 días`) en la cabecera de `Hoy` y `Calendario`, pero acompañarla siempre del concepto diferenciador de Reading Devo: **Modo Gracia (*Grace Catch-up*)** con un banner cálido en color teal sereno cuando haya atraso, evitando cualquier tono punitivo.
- **Micro-celebraciones:** Al completar el último capítulo del día, terminar un libro en `Biblia` o marcar una petición como **Contestada** en `Oración`, disparar un estado visual celebratorio (insignia dorada + feedback háptico suave con `expo-haptics`).

### 1.4 Estados vacíos ilustrados y guiados (*Empty States*)
Cuando un usuario entra por primera vez y aún no tiene plan activo, notas SOAP, peticiones de oración o grupo de discipulado:
- Reemplazar textos vacíos simples por **una ilustración cálida + 1 frase corta + 1 CTA principal** (ej. en `Planes`: *"Aún no sigues un plan — Explora tu primer recorrido de 14 días"*).

### 1.5 Visibilidad clara de la privacidad (Diferenciador clave)
Reading Devo protege las notas SOAP y oraciones mediante RLS estricto, pero el usuario necesita **sentirlo visualmente**:
- Incluir una pequeña píldora con candado (`🔒 Privado`) en el encabezado del **Diario SOAP**, en **Oración** y en la sección de **Grupos de Discipulado** en `Perfil`, y un banner discreto en el **Panel Pastoral** recordando que solo se muestran métricas cuantitativas.

### 1.6 Transformar el Panel Pastoral (`apps/admin`) de tablas a analítica accionable
- **Situación actual (`DashboardPage.tsx`, `GroupsPage.tsx`):** Muy sólido funcionalmente, pero visualmente dominado por tablas y texto plano.
- **Recomendación:**
  - En **Resumen Pastoral**: añadir **gráfico de barras horizontal por grupo**, **dona de salud comunitaria** (`Activos / Moderados / Nuevos / Seguimiento +5d`) y **tarjetas de alerta con botón directo `"💛 Enviar ánimo"`**.
  - En **Grupos**: añadir una **mini tira visual de 7 puntos** por miembro en la tabla para identificar patrones de lectura al instante sin leer números.
  - En **CMS de Planes**: resaltar la **Vista Previa Móvil** en un marco de teléfono junto al editor para que pastores y administradores vean en vivo cómo quedará el plan.

---

## 2. Matriz de Gráficos y Ayudas Visuales por Pantalla

| Pantalla | Gráfico / Elemento Visual | Pregunta que responde al usuario |
| :--- | :--- | :--- |
| **Móvil · `Hoy`** | Anillo de progreso diario + pill de racha (`🔥`) | *¿Cuánto me falta hoy para cumplir mi hábito?* |
| **Móvil · `Hoy` (SOAP)** | Indicador visual de 4 pasos (`S · O · A · P`) | *¿Qué partes de mi reflexión ya completé?* |
| **Móvil · `Calendario`** | Barras de 7 días + Dona mensual + Heatmap con leyenda | *¿Cómo estuvo mi constancia esta semana y este mes?* |
| **Móvil · `Planes`** | Portadas ilustradas por categoría + barras de avance | *¿Qué tipo de plan se adapta mejor a lo que busco?* |
| **Móvil · `Detalle de Plan`** | Ruta visual vertical de días e hitos | *¿En qué punto del recorrido estoy y qué sigue mañana?* |
| **Móvil · `Biblia`** | Medidor circular (1,189 caps) + barras por sección + tiles de 66 libros | *¿Qué partes de la Biblia ya recorrí y cuáles me faltan?* |
| **Móvil · `Oración`** | Mini-tarjetas de conteo (Activas vs. Contestadas) + tarjetas doradas de testimonio | *¿Cuántas respuestas de Dios he registrado este año?* |
| **Admin · `Resumen Pastoral`** | KPIs con sparklines + Barras por grupo + Dona de salud | *¿Qué grupos están saludables y quién necesita ánimo hoy?* |
| **Admin · `Grupos`** | Barra proporcional de salud + tira de 7 días por miembro | *¿Quién leyó esta semana y quién lleva +5 días sin leer?* |
| **Admin · `CMS Planes`** | Marco de vista previa móvil en tiempo real | *¿Cómo verán los miembros este plan en su celular?* |

---

## 3. Evolución Recomendada de Paleta (Tokens Listos para Código)

Evolución directa desde `apps/mobile/src/theme/colors.ts` para lograr el estilo cálido y vibrante tipo Duolingo/YouVersion manteniendo contraste WCAG AA:

| Token | Actual (Claro) | Propuesto (Claro) | Propuesto (Oscuro) | Uso principal |
| :--- | :--- | :--- | :--- | :--- |
| `background` | `#FAF8F5` | `#FBF9F4` | `#111916` | Fondo general cálido |
| `surface` | `#FFFFFF` | `#FFFFFF` | `#192420` | Tarjetas elevadas |
| `primary` | `#2C4A3E` | `#1F8A5B` | `#47C98A` | CTAs principales, progreso completado |
| `accent` (Racha/SOAP) | `#C68B59` | `#F59E0B` | `#F7C45F` | Rachas, hitos, citas SOAP, testimonios |
| `grace` (Modo Gracia) | `#2F6F7E` | `#0EA5A4` | `#38D0CE` | *Grace Catch-up*, reprogramación sin culpa |
| `prayer` (Nuevo token) | *(no existía)* | `#E85D75` | `#F47C92` | Pestaña Oración, peticiones activas |

---

## 4. Stack Técnico Sugerido (Para la Fase de Implementación)

Cuando apruebes los visuales finales generados en Stitch, estas opciones te permitirán implementarlos sin inflar el bundle ni romper la compatibilidad multiplataforma:

- **En `apps/mobile` (Expo / React Native):**
  - **Gráficos (anillos, barras semanales, medidor circular):** `react-native-svg` (soporte oficial en Expo, ultraligero y 100% personalizable para hacer componentes propios `ProgressRing`, `WeeklyBarChart` y `CanonGauge` sin dependencias pesadas).
  - **Feedback táctil y celebraciones:** `expo-haptics` + animaciones nativas ligeras (`Animated` o `react-native-reanimated`).
  - **Ilustraciones y portadas de planes:** Componentes SVG estáticos ligeros o assets locales empaquetados por categoría de plan (cero latencia y soporte offline total).
- **En `apps/admin` (React + Vite):**
  - **Gráficos pastorales (donas, barras horizontales, sparklines):** Componentes SVG propios ligeros o `recharts` (si prefieres tooltips interactivos y responsive inmediato).
  - **Iconografía consistente:** `lucide-react` para alinear el lenguaje visual limpio con los íconos de la app móvil.

---

## 5. Hoja de Ruta Sugerida Post-Stitch

1. **Fase 1 — Tokens y Componentes Base:** Actualizar `colors.ts` (móvil) y variables CSS en `apps/admin/src/styles.css` + crear componentes reutilizables (`ProgressRing`, `StreakPill`, `EmptyStateCard`, `SectionHeader`).
2. **Fase 2 — Impacto Diario (Móvil):** Rediseñar `Hoy` (Hero + SOAP colapsable/guiado) y `Calendario` (barras semanales + dona + banner de Modo Gracia).
3. **Fase 3 — Descubrimiento y Lectura (Móvil):** Portadas y ruta visual en `Planes`/`Detalle`, medidor y secciones visuales en `Biblia`, y barra flotante refinada en `Lector` y `Oración`.
4. **Fase 4 — Panel Pastoral Visual (`apps/admin`):** Gráficas en `Resumen Pastoral`, barra de salud y tira de 7 días en `Grupos`, y refinamiento del `CMS` y `Líderes`.
