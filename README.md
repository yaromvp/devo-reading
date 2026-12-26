<p align="right">
  <strong>🇪🇸 Español</strong> · <a href="README.en.md">🇬🇧 English</a>
</p>

<div align="center">
  <img src="docs/manual/assets/fosi-morning.png" alt="Fósi, mascota de Lumbrera" width="112" />
  <h1>Lumbrera</h1>
  <p>
    <strong>App móvil y Panel Pastoral para el seguimiento diario de lectura bíblica, reflexiones privadas (SOAP), oración y discipulado en comunidad.</strong>
  </p>
  <p>
    <img src="https://img.shields.io/badge/Expo_58-React_Native_0.88-1F8A5B?style=flat-square" alt="Expo 58 / React Native 0.88" />
    <img src="https://img.shields.io/badge/Admin-React_19_%2B_Vite_6-0EA5A4?style=flat-square" alt="React 19 + Vite 6" />
    <img src="https://img.shields.io/badge/Backend-Supabase_RLS-176E48?style=flat-square" alt="Supabase RLS" />
    <img src="https://img.shields.io/badge/TypeScript-Monorepo-F59E0B?style=flat-square" alt="TypeScript Monorepo" />
  </p>
</div>

---

## ✨ Vista Previa

<table>
  <tr>
    <td align="center"><img src="docs/manual/screenshots/03-recorrido-spotlight.png" alt="Recorrido Spotlight con Fósi" width="190" /><br /><sub><strong>Recorrido Spotlight</strong></sub></td>
    <td align="center"><img src="docs/manual/screenshots/04-hoy-soap.png" alt="Vista Hoy y Diario SOAP" width="190" /><br /><sub><strong>Hoy y Diario SOAP</strong></sub></td>
    <td align="center"><img src="docs/manual/screenshots/05-lector-biblico.png" alt="Lector Bíblico Integrado" width="190" /><br /><sub><strong>Lector Bíblico</strong></sub></td>
    <td align="center"><img src="docs/manual/screenshots/06-calendario.png" alt="Calendario y Modo Gracia" width="190" /><br /><sub><strong>Calendario y Gracia</strong></sub></td>
  </tr>
</table>

---

## 🧩 Qué hace Lumbrera

### 📱 App Móvil (`apps/mobile`)
- **Tablero 2×3 y tema claro/oscuro**: acceso directo con indicadores en vivo a **Hoy**, **Calendario**, **Planes**, **Biblia**, **Oración** y **Comunidad**, más **Perfil**.
- **Fósi y recorrido inicial**: mascota de 5 estados diarios según tu avance y hora local, globo de saludo, notificaciones inteligentes, **ícono dinámico nativo** (`modules/fosi-icon`) y **recorrido Spotlight** en el primer inicio de sesión (repetible desde *Perfil*).
- **Lectura dual y Lector Bíblico**: combina planes estructurados y lectura libre (capítulos o versículos), 7 traducciones activas (RVR1960 incluida + packs descargables offline), ajustes tipográficos y citas directas hacia SOAP u Oración.
- **Diario SOAP y Cuaderno de Oración 100% privados**: reflexiones y peticiones protegidas por RLS en Supabase (nunca visibles para líderes o administradores), con oraciones contestadas, testimonios y **exportación a PDF / Markdown**.
- **Calendario, Rachas y Matriz Canónica**: seguimiento semanal/mensual con **Modo Gracia (*Grace Catch-up*)** para ponerse al día sin culpa y progreso sin duplicados sobre los **66 libros (1,189 capítulos)**.
- **Offline-first y Comunidad**: cola de sincronización local con caché por usuario, grupos con código de invitación, actividad de amigos, mensajes de ánimo in-app y solicitud de rol de líder.

### 🖥️ Panel Pastoral Web (`apps/admin`)
- **Resumen Pastoral**: métricas consolidadas, gráficas de ritmo y alertas de seguimiento sin exponer notas ni oraciones íntimas.
- **Grupos y Discipulado**: creación/edición de grupos, códigos de invitación, detalle cuantitativo de lectura por miembro y envío de ánimos.
- **Catálogo de Planes (CMS)** y **Líderes**: editor visual y generador de planes, importación CSV/JSON y gestión/aprobación de solicitudes de líder (administradores).

---

## 🏗️ Estructura del Monorepo

```text
Reading Devo/
├── apps/
│   ├── mobile/          # App móvil Lumbrera (Expo Router, React Native, módulo nativo fosi-icon)
│   └── admin/           # Panel Pastoral Web (React 19 + Vite + TypeScript)
├── packages/
│   └── shared/          # Tipos, catálogo de 66 libros, cálculo de rachas, progreso, offline y Fósi
├── supabase/
│   ├── migrations/      # 11 migraciones SQL (0001–0011): esquema, RLS, RPCs pastorales y avatars
│   └── seed/            # Catálogo semilla de planes y datos demo opcionales
├── docs/
│   ├── manual/          # Manual de Usuario gráfico (HTML interactivo, capturas y PDF)
│   └── *.md             # Arquitectura, distribución móvil (EAS), roadmap y guías
└── reading_plans/       # Planes de lectura bíblica de referencia (PDF)
```

---

## 🚀 Puesta en Marcha Rápida

**Requisitos:** Node.js 20+ y un proyecto en [Supabase](https://supabase.com).

1. **Instalar dependencias:**
   ```bash
   npm install
   ```
2. **Configurar Supabase:**
   Ejecuta las migraciones `0001`–`0011` y `seed/0001_sample_plans.sql` en el **SQL Editor** en el orden exacto documentado en [`supabase/README.md`](supabase/README.md).
3. **Configurar variables de entorno:**
   Copia `.env.example` a `.env` en `apps/mobile/` (`EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`) y en `apps/admin/` (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`).
4. **Iniciar en desarrollo:**
   ```bash
   npm run mobile   # App móvil (Expo)
   npm run admin    # Panel Pastoral (Vite)
   ```

---

## 🛠️ Comandos Principales

| Comando | Descripción |
| :--- | :--- |
| `npm run mobile` | Inicia Expo Dev Server (`apps/mobile`) |
| `npm run mobile:android` / `mobile:ios` | Ejecuta build nativo local en Android / iOS |
| `npm run admin` | Inicia el Panel Pastoral web en desarrollo (`apps/admin`) |
| `npm run admin:build` | Compila el Panel Pastoral para producción |
| `npm run typecheck` | Verificación de tipos TypeScript en todos los workspaces |
| `npm run test` | Ejecuta las pruebas unitarias (`shared`, `admin`, `mobile`) |
| `npm run mobile:build:apk` | Genera instalador Android `.apk` vía EAS (`preview`) |
| `npm run mobile:build:ios` / `mobile:submit:ios` | Compila y envía build de iOS a TestFlight vía EAS |
| `npm run mobile:build:web` | Exporta la app de Lumbrera para despliegue web (`apps/mobile/dist`) |
| `node docs/manual/generate-pdf.mjs` | Regenera `docs/manual/Manual_Usuario_Lumbrera.pdf` desde el HTML |

---

## 📚 Documentación y Manual

- **Manual de Usuario (PDF listo para compartir):** [`docs/manual/Manual_Usuario_Lumbrera.pdf`](docs/manual/Manual_Usuario_Lumbrera.pdf)
- **Manual de Usuario interactivo (HTML):** [`docs/manual/manual-usuario.html`](docs/manual/manual-usuario.html)
- **Guía de migraciones Supabase:** [`supabase/README.md`](supabase/README.md)
- **Despliegue Web en Vercel (Admin + App):** [`docs/VERCEL_DEPLOYMENT.md`](docs/VERCEL_DEPLOYMENT.md)
- **Distribución móvil (APK / TestFlight):** [`docs/MOBILE_DISTRIBUTION.md`](docs/MOBILE_DISTRIBUTION.md)
- **Arquitectura y Roadmap:** [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) · [`docs/ROADMAP.md`](docs/ROADMAP.md)
