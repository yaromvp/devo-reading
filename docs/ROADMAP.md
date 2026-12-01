# 🗺️ Plano Maestro y Hoja de Ruta — Reading Devo

Este documento es la **fuente única de verdad** del proyecto. Cada módulo (`M01` a `M09`) está diseñado para **planificarse y construirse en un chat independiente**, manteniendo contexto limpio, una rama de Git dedicada y criterios claros de terminado.

> Consulta [docs/WORKFLOW.md](./WORKFLOW.md) para el protocolo paso a paso de cómo iniciar, planificar, construir y cerrar cada módulo en un nuevo chat.

---

## 📊 Estado General de Módulos

| ID | Módulo | Rama Git | Dependencias | Estado |
| :---: | :--- | :--- | :--- | :---: |
| **M00** | Estructura Monorepo, Supabase (SQL + RLS) y Expo SDK 58 | `main` | — | ✅ Completado |
| **M01** | Autenticación, Sesión Persistente y Perfil de Usuario | `feat/m01-auth` | M00 | ✅ Completado |
| **M02** | Vista Diaria Real: Lectura Libre + Diario Devocional SOAP | `feat/m02-daily-soap` | M01 | ✅ Completado |
| **M03** | Catálogo Dinámico de Planes e Inscripción (Modo Plan en Hoy) | `feat/m03-reading-plans` | M02 | ✅ Completado |
| **M04** | Calendario Semanal (*Grace Catch-up*) y Mensual (*Heatmap*) | `feat/m04-calendar-views` | M02, M03 | ✅ Completado |
| **M05** | Vista Anual: Matriz Canónica de los 66 Libros + Estadísticas | `feat/m05-yearly-canon` | M02 | ✅ Completado |
| **M06** | Grupos de Discipulado (Móvil) y Dashboard Pastoral (Web Admin) | `feat/m06-pastoral-groups` | M01, M02 | ✅ Completado |
| **M07** | CMS de Planes en Panel Admin Web (Crear y Publicar Planes) | `feat/m07-admin-plans-cms` | M03, M06 | ✅ Completado |
| **M08** | Cuaderno de Oración, Recordatorios y Sincronización Offline | `feat/m08-prayer-offline` | M02, M04 | ✅ Completado |
| **M09** | Lector de Texto Bíblico Integrado y Exportación de Devocionales | `feat/m09-bible-reader` | M02, M05 | ✅ Completado |

---

## 🧩 Especificación por Módulo

### M01 — Autenticación, Sesión Persistente y Perfil de Usuario
- **Rama**: `feat/m01-auth`
- **Objetivo**: Permitir registro, inicio/cierre de sesión con Supabase Auth, protección de rutas en la app móvil y edición del perfil básico (`full_name`, `preferred_translation`, `daily_reminder_time`).
- **Alcance incluido**:
  - `AuthContext` / `AuthProvider` en `apps/mobile/src/context/AuthContext.tsx`.
  - Pantallas `(auth)/login.tsx` y `(auth)/register.tsx` conectadas a `supabase.auth`.
  - Redirección automática: si hay sesión → `(tabs)`; si no → `(auth)/login`.
  - Carga del perfil desde `public.profiles` (incluyendo rol `user | leader | admin`) y pantalla/sección para editar nombre y traducción preferida.
  - Botón de cerrar sesión.
- **Fuera de alcance**: Login con Google/Apple OAuth (se puede añadir después), lógica de grupos o lectura.
- **Criterio de terminado**: Un usuario puede registrarse, cerrar la app, volver a abrirla manteniendo sesión, editar su nombre y cerrar sesión sin errores de `typecheck`.
- **Prompt sugerido para el nuevo chat**:
  > Lee `docs/ARCHITECTURE.md`, `docs/ROADMAP.md` y `docs/WORKFLOW.md`. Vamos a trabajar el módulo **M01 (Autenticación, Sesión Persistente y Perfil)** en la rama `feat/m01-auth`. Primero haz un plan detallado de archivos y pasos y espérame antes de escribir código.

---

### M02 — Vista Diaria Real: Lectura Libre + Diario Devocional SOAP
- **Rama**: `feat/m02-daily-soap`
- **Objetivo**: Hacer 100% funcional la pestaña **Hoy** para registrar lecturas a ritmo propio (`daily_logs` con `is_free_reading = true`) y escribir/editar reflexiones SOAP privadas (`devotional_notes`).
- **Alcance incluido**:
  - Selector amigable de libro (buscador/modal de los 66 libros por AT/NT) y selector de capítulo(s) (incluyendo marcar rangos como *Salmos 1–3*).
  - Lista de capítulos leídos hoy con opción de desmarcar/eliminar.
  - Formulario estructurado SOAP (**S**cripture, **O**bservation, **A**pplication, **P**rayer) + etiquetas temáticas y guardado real en `devotional_notes`.
  - Historial rápido de notas recientes del usuario.
- **Fuera de alcance**: Lógica de porciones de planes (va en M03).
- **Criterio de terminado**: El usuario marca capítulos en modo lectura libre, guarda una nota SOAP, recarga la app y sus datos persisten en Supabase.
- **Prompt sugerido para el nuevo chat**:
  > Lee `docs/ROADMAP.md` y `docs/WORKFLOW.md`. Vamos a trabajar el módulo **M02 (Vista Diaria: Lectura Libre y Diario SOAP)** en la rama `feat/m02-daily-soap`. Primero presenta el plan detallado y espérame antes de programar.

---

### M03 — Catálogo Dinámico de Planes e Inscripción (Modo Plan en Hoy)
- **Rama**: `feat/m03-reading-plans`
- **Objetivo**: Conectar la pestaña **Planes** al catálogo en Supabase (`reading_plans`, `plan_days`, `plan_portions`) y activar la modalidad **Mi Plan Diario** en la pestaña **Hoy**.
- **Alcance incluido**:
  - Listado real de planes publicados con filtro por categoría y vista de detalle del plan.
  - Inscripción (`user_reading_plans`), activación/pausa y soporte para múltiples planes activos.
  - En la pestaña **Hoy** (modo *Mi Plan Diario*): mostrar las porciones del día actual del plan con checkbox por capítulo que registra en `daily_logs` (`is_free_reading = false`).
  - Avance automático de `current_day` al completar el día.
- **Fuera de alcance**: Creación de planes desde el panel web (va en M07).
- **Criterio de terminado**: El usuario se inscribe a *Proverbios en 31 Días* o *Juan en 21 Días*, marca el Día 1 en Hoy y se guarda en `daily_logs`.
- **Prompt sugerido para el nuevo chat**:
  > Lee `docs/ROADMAP.md` y `docs/WORKFLOW.md`. Vamos a trabajar el módulo **M03 (Catálogo Dinámico de Planes e Inscripción)** en la rama `feat/m03-reading-plans`. Primero preséntame el plan detallado antes de editar código.

---

### M04 — Calendario Semanal (*Grace Catch-up*) y Mensual (*Heatmap*)
- **Rama**: `feat/m04-calendar-views`
- **Objetivo**: Implementar por completo la pestaña **Calendario** con datos reales de `daily_logs` y `devotional_notes`.
- **Alcance incluido**:
  - **Vista Semanal**: tira Lun–Dom navegable por semanas, detalle al tocar cada día (capítulos leídos + nota del día) y botón **Ponerse al día (*Grace Catch-up*)** para días atrasados de planes activos.
  - **Vista Mensual**: cuadrícula de calendario con código de color (*heatmap*: completado, parcial, lectura libre, sin registro), racha activa y resumen mensual (% de constancia, capítulos de plan vs. lectura libre).
- **Criterio de terminado**: Al marcar lecturas en M02/M03, el calendario semanal y mensual reflejan el progreso en vivo y permiten navegar meses anteriores.
- **Prompt sugerido para el nuevo chat**:
  > Lee `docs/ROADMAP.md` y `docs/WORKFLOW.md`. Vamos a trabajar el módulo **M04 (Calendario Semanal con Grace Catch-up y Mensual Heatmap)** en la rama `feat/m04-calendar-views`. Primero elabora el plan detallado antes de codificar.

---

### M05 — Vista Anual: Matriz Canónica de los 66 Libros + Estadísticas
- **Rama**: `feat/m05-yearly-canon`
- **Objetivo**: Dar vida a la pestaña **Biblia 66** conectando `daily_logs` con `calculateCanonProgress` de `@reading-devo/shared`.
- **Alcance incluido**:
  - Agrupación visual por Testamento (AT / NT) y sección literaria (Pentateuco, Históricos, Poéticos, Evangelios, Epístolas, etc.).
  - Color/progreso por libro (0% → 100%) integrando sin duplicados lecturas de planes y lecturas libres.
  - Al tocar un libro: vista de cuadrícula de sus capítulos (cuáles ya se leyeron y cuáles faltan, permitiendo marcar/desmarcar capítulos directo desde ahí).
  - Indicadores anuales: % global de la Biblia, libros completados y proyección estimada de finalización según ritmo actual.
- **Criterio de terminado**: La matriz refleja exactamente los capítulos únicos leídos en Supabase y permite inspeccionar y marcar capítulos por libro.
- **Prompt sugerido para el nuevo chat**:
  > Lee `docs/ROADMAP.md` y `docs/WORKFLOW.md`. Vamos a trabajar el módulo **M05 (Vista Anual: Matriz Canónica de los 66 Libros)** en la rama `feat/m05-yearly-canon`. Primero haz el plan detallado y espérame antes de implementar.

---

### M06 — Grupos de Discipulado (Móvil) y Dashboard Pastoral (Web Admin)
- **Rama**: `feat/m06-pastoral-groups`
- **Objetivo**: Conectar el pilar de acompañamiento pastoral de punta a punta en la app móvil y en `apps/admin`.
- **Alcance incluido**:
  - **En Móvil (`profile.tsx`)**: unirse a un grupo con código (`join_group_by_code`), ver mis grupos, salir de un grupo; si el usuario es `leader`/`admin`, poder crear grupo, copiar código de invitación y ver el resumen rápido de su grupo.
  - **En Panel Web (`apps/admin`)**: autenticación con Supabase Auth (solo `leader` y `admin`), `DashboardPage` y `GroupsPage` conectados en vivo a `groups` y a la RPC `get_group_pastoral_summary`.
  - Alertas visuales de miembros inactivos (+5 días sin leer) con acción rápida para enviar mensaje de ánimo.
  - Verificación explícita de privacidad: confirmar que ninguna consulta expone `devotional_notes` ni `prayer_requests`.
- **Criterio de terminado**: Un líder crea un grupo en web o móvil, un usuario normal se une con el código, registra una lectura y el líder ve actualizado el avance en el dashboard pastoral.
- **Prompt sugerido para el nuevo chat**:
  > Lee `docs/ROADMAP.md` y `docs/WORKFLOW.md`. Vamos a trabajar el módulo **M06 (Grupos de Discipulado y Dashboard Pastoral)** en la rama `feat/m06-pastoral-groups`. Primero presenta el plan detallado antes de escribir código.

---

### M07 — CMS de Planes en Panel Admin Web (Crear y Publicar Planes)
- **Rama**: `feat/m07-admin-plans-cms`
- **Objetivo**: Permitir a los administradores crear, editar, importar y publicar nuevos planes de lectura desde `apps/admin` para que aparezcan automáticamente en el catálogo móvil.
- **Alcance incluido**:
  - CRUD completo de `reading_plans`, `plan_days` y `plan_portions` en `PlansCmsPage`.
  - Generador asistido de porciones (ej. "seleccionar libro/rango de capítulos y repartir en N días") o importación rápida vía CSV/JSON.
  - Toggle `Borrador / Publicado` (`is_published`).
- **Criterio de terminado**: Un admin crea y publica un nuevo plan desde la web y aparece de inmediato en la pestaña **Planes** del celular.
- **Prompt sugerido para el nuevo chat**:
  > Lee `docs/ROADMAP.md` y `docs/WORKFLOW.md`. Vamos a trabajar el módulo **M07 (CMS de Planes en Panel Admin Web)** en la rama `feat/m07-admin-plans-cms`. Primero diseña el plan detallado y espérame antes de programar.

---

### M08 — Cuaderno de Oración, Recordatorios y Sincronización Offline
- **Rama**: `feat/m08-prayer-offline`
- **Objetivo**: Fortalecer el hábito diario con peticiones de oración, notificaciones locales diarias y soporte offline robusto.
- **Alcance incluido**:
  - CRUD de `prayer_requests` (crear petición vinculada a pasaje, marcar como contestada con fecha y testimonio).
  - Recordatorio diario configurable con `expo-notifications`.
  - Caché local y cola de sincronización offline para registrar lecturas y notas SOAP sin conexión y sincronizar al volver a tener internet.
- **Criterio de terminado**: El usuario puede registrar una lectura en modo avión y al reconectar se sincroniza en Supabase sin pérdida de datos.
- **Prompt sugerido para el nuevo chat**:
  > Lee `docs/ROADMAP.md` y `docs/WORKFLOW.md`. Vamos a trabajar el módulo **M08 (Cuaderno de Oración, Recordatorios y Soporte Offline)** en la rama `feat/m08-prayer-offline`. Primero presenta el plan detallado antes de implementar.

---

### M09 — Lector de Texto Bíblico Integrado y Exportación de Devocionales
- **Rama**: `feat/m09-bible-reader`
- **Objetivo**: Añadir lectura del pasaje bíblico dentro de la app y herramientas de respaldo/exportación del diario espiritual.
- **Alcance incluido**:
  - Integración de API bíblica o texto local según licencia/traducción elegida para leer el capítulo directamente desde la Vista Diaria.
  - Exportación del diario SOAP y peticiones de oración a Markdown / PDF.
  - Generador opcional de tarjetas de versículos para compartir.
- **Criterio de terminado**: El usuario puede leer un pasaje dentro de la app y exportar sus devocionales del mes.
- **Prompt sugerido para el nuevo chat**:
  > Lee `docs/ROADMAP.md` y `docs/WORKFLOW.md`. Vamos a trabajar el módulo **M09 (Lector Bíblico Integrado y Exportación)** en la rama `feat/m09-bible-reader`. Primero preséntame el plan detallado y opciones de API bíblica antes de programar.
