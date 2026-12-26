# Despliegue en Vercel (Panel Pastoral + App Web)

Guía paso a paso para conectar el repositorio `github.com/yaromvp/devo-reading` en **Vercel** y mantener en línea tanto el **Panel Pastoral (`apps/admin`)** como la **App Web de Lumbrera (`apps/mobile`)** mediante **dos proyectos independientes** conectados al mismo monorepo.

---

## Arquitectura

- **Proyecto 1 — Panel Pastoral (`apps/admin`)**: React 19 + Vite 6. Se sirve en su propio subdominio (p. ej. `lumbrera-admin.vercel.app`) con `X-Robots-Tag: noindex, nofollow` y `robots.txt` para evitar indexación en buscadores.
- **Proyecto 2 — App Web (`apps/mobile`)**: Expo 58 + Expo Router exportado como SPA (`expo export --platform web`). Se sirve en su propio subdominio (p. ej. `lumbrera-app.vercel.app`) con fallback SPA hacia `/index.html` para que recargar rutas como `/today`, `/calendar` o `/plan/[id]` funcione sin 404.
- **Aislamiento de sesiones**: Al usar dominios separados, el `localStorage` de Supabase Auth no colisiona entre el Panel Pastoral y la App Web.
- **Builds inteligentes en monorepo**: Ambos `vercel.json` incluyen un `ignoreCommand` que omite el build si el commit no toca su propia carpeta, `packages/shared`, `package.json` ni `package-lock.json`.

---

## Paso 1: Subir los archivos de configuración a GitHub

Asegúrate de que `apps/admin/vercel.json`, `apps/admin/public/robots.txt`, `apps/mobile/vercel.json`, `apps/mobile/app.json` y los `package.json` estén en la rama `main` de GitHub:

```powershell
git status
git add apps/admin/vercel.json apps/admin/public/robots.txt apps/mobile/vercel.json apps/mobile/app.json apps/mobile/package.json package.json docs/VERCEL_DEPLOYMENT.md README.md
git commit -m "chore: configure Vercel deployment for admin and web app"
git push origin main
```

---

## Paso 2: Crear el Proyecto 1 — Panel Pastoral (`apps/admin`)

1. Ingresa a [vercel.com/new](https://vercel.com/new) e inicia sesión con GitHub.
2. Busca el repositorio **`yaromvp/devo-reading`** y haz clic en **Import**.
3. Configura exactamente estos campos:

| Campo | Valor |
| :--- | :--- |
| **Project Name** | `lumbrera-admin` *(o el nombre disponible que prefieras)* |
| **Root Directory** | Haz clic en **Edit** y selecciona `apps/admin` |
| **Include source files outside of the Root Directory** | Mantener **activado** *(necesario para `@reading-devo/shared`)* |
| **Framework Preset** | `Vite` *(detectado por `apps/admin/vercel.json`)* |
| **Build Command** | `npm run build` *(automático desde `vercel.json`)* |
| **Output Directory** | `dist` *(automático desde `vercel.json`)* |

4. Abre la sección **Environment Variables** y agrega (marcando **Production** y **Preview**):

| Variable | Valor |
| :--- | :--- |
| `VITE_SUPABASE_URL` | `https://qxigcbaxzogohwjmciya.supabase.co` |
| `VITE_SUPABASE_ANON_KEY` | *(copia el valor desde tu `apps/admin/.env` local)* |

5. Haz clic en **Deploy** y anota la URL final (ej. `https://lumbrera-admin.vercel.app`).

---

## Paso 3: Crear el Proyecto 2 — App Web (`apps/mobile`)

1. Vuelve a [vercel.com/new](https://vercel.com/new).
2. Selecciona nuevamente **`yaromvp/devo-reading`** y haz clic en **Import**.
3. Configura exactamente estos campos:

| Campo | Valor |
| :--- | :--- |
| **Project Name** | `lumbrera-app` *(o el nombre disponible que prefieras)* |
| **Root Directory** | Haz clic en **Edit** y selecciona `apps/mobile` |
| **Include source files outside of the Root Directory** | Mantener **activado** *(necesario para `@reading-devo/shared`)* |
| **Framework Preset** | `Other` *(automático desde `apps/mobile/vercel.json`)* |
| **Build Command** | `npm run build:web` *(automático desde `vercel.json`)* |
| **Output Directory** | `dist` *(automático desde `vercel.json`)* |

4. Abre **Environment Variables** y agrega (marcando **Production** y **Preview**):

| Variable | Valor |
| :--- | :--- |
| `EXPO_PUBLIC_SUPABASE_URL` | `https://qxigcbaxzogohwjmciya.supabase.co` |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY` | *(copia el valor desde tu `apps/mobile/.env` local)* |

5. Haz clic en **Deploy** y anota la URL final (ej. `https://lumbrera-app.vercel.app`).

---

## Paso 4: Autorizar las URLs en Supabase Auth

Para que el registro con confirmación de correo y los enlaces de recuperación funcionen desde la App Web y el Panel Pastoral:

1. Abre el [Dashboard de Supabase](https://supabase.com/dashboard) → tu proyecto (`qxigcbaxzogohwjmciya`) → **Authentication → URL Configuration**.
2. En **Site URL**, usa la URL principal de tu App Web:
   ```text
   https://<tu-app>.vercel.app
   ```
3. En **Redirect URLs**, asegúrate de tener agregadas todas estas entradas:
   ```text
   readingdevo://**
   https://<tu-app>.vercel.app/**
   https://<tu-admin>.vercel.app/**
   ```
   *(Opcional para Preview Deployments en ramas/PRs: agrega también `https://*-<tu-usuario-vercel>.vercel.app/**`.)*
4. Guarda los cambios.

---

## Paso 5: Verificación Post-Despliegue

### Panel Pastoral (`https://<tu-admin>.vercel.app`)
- [ ] Carga la pantalla de inicio de sesión con título **Lumbrera — Panel Pastoral**.
- [ ] Permite iniciar sesión con un usuario de rol `admin` o `leader` y muestra métricas, grupos y CMS de planes.
- [ ] `https://<tu-admin>.vercel.app/robots.txt` devuelve `Disallow: /`.
- [ ] En DevTools → Network, la respuesta principal incluye `X-Robots-Tag: noindex, nofollow`.

### App Web (`https://<tu-app>.vercel.app`)
- [ ] Carga la pantalla de inicio de sesión de Lumbrera.
- [ ] Tras iniciar sesión, navega a `/today`, `/calendar`, `/plans` y `/reader`.
- [ ] Presiona `F5` (recarga completa) estando en `/today` o `/calendar`: debe recargar la vista sin error `404`.
- [ ] Cerrar sesión en el Panel Pastoral no cierra la sesión abierta en la App Web.

---

## Conectar un dominio propio más adelante

Cuando tengas un dominio (p. ej. `lumbrera.org`):
1. En el proyecto `lumbrera-app` → **Settings → Domains** → añade `app.lumbrera.org` (o `lumbrera.org`) y configura el registro DNS (`CNAME` o `A`) que indique Vercel.
2. En el proyecto `lumbrera-admin` → **Settings → Domains** → añade `admin.lumbrera.org` y configura su `CNAME`.
3. Agrega las nuevas URLs (`https://app.lumbrera.org/**` y `https://admin.lumbrera.org/**`) en **Supabase → Authentication → URL Configuration → Redirect URLs** y actualiza **Site URL**.

---

## Notas de compatibilidad Web (`apps/mobile`)

- El código ya protege los módulos exclusivamente nativos con `Platform.OS === 'web'`:
  - **Disponibles en Web**: tablero principal, lectura bíblica online, planes de lectura, diario SOAP, cuaderno de oración, comunidad, calendario, modo gracia y perfil.
  - **Exclusivos de Android/iOS nativo**: ícono dinámico de Fósi (`fosi-icon`), notificaciones locales programadas y descarga offline de Biblias en almacenamiento local del dispositivo.
- **Node.js en Vercel**: usa el runtime por defecto de Vercel (Node 24/26 LTS). No fijes Node 20.
