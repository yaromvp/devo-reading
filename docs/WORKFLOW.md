# 🔄 Protocolo de Trabajo Multi-Chat (Módulo por Módulo)

Este proyecto se construye de forma incremental: **1 módulo = 1 chat nuevo = 1 rama Git**.

## 1. Al abrir un nuevo chat para un módulo
1. Copia el **Prompt sugerido** del módulo correspondiente en [docs/ROADMAP.md](./ROADMAP.md).
2. *(Tip)*: Puedes usar el comando `/plan` al iniciar el nuevo chat para que el agente se enfoque primero exclusivamente en el diseño antes de tocar código.
3. Revisa el plan propuesto (archivos, pantallas, consultas a Supabase, casos borde) y apruébalo o ajusta detalles antes de construir.

## 2. Durante la construcción del módulo
1. El agente crea la rama desde `main` actualizada:
   ```bash
   git checkout main
   git pull origin main
   git checkout -b feat/mXX-nombre-modulo
   ```
2. Se implementa únicamente el alcance del módulo (respetando la sección *Fuera de alcance* para evitar cambios innecesarios).
3. Verificación obligatoria antes de cerrar:
   - `npm run typecheck` con **0 errores** en los 3 workspaces.
   - Prueba manual en Expo Go (`cd apps/mobile && npx expo start`) y/o Panel Web (`npm run admin`).

## 3. Al terminar el módulo (Cierre limpio)
1. Actualizar la tabla de estado en [docs/ROADMAP.md](./ROADMAP.md) marcando el módulo como `✅ Completado`.
2. Hacer commit limpio en la rama del módulo y fusionar a `main`:
   ```bash
   git checkout main
   git merge --no-ff feat/mXX-nombre-modulo
   git push origin main
   ```
3. *(Opcional)* Eliminar la rama local ya fusionada: `git branch -d feat/mXX-nombre-modulo`.
4. Abrir un nuevo chat para el siguiente módulo del plano maestro.

## 4. Reglas Invariables para Todos los Chats
- **Privacidad espiritual**: `devotional_notes` y `prayer_requests` son estrictamente privados del usuario; nunca deben exponerse a líderes ni administradores.
- **Flujo unificado de lectura**: Tanto las lecturas de planes (`is_free_reading = false`) como las lecturas libres (`is_free_reading = true`) se guardan en `daily_logs` y alimentan calendario y matriz de los 66 libros.
- **Seguridad**: Nunca hacer commit de archivos `.env` con credenciales reales.
- **Stack actual**: Monorepo npm workspaces (`@reading-devo/shared`, `@reading-devo/mobile` en Expo SDK 58 + React 19, `@reading-devo/admin` en Vite + React 19, backend Supabase).
