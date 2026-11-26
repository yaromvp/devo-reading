# 📖 Reading Devo — Seguimiento de Lectura Bíblica y Devocional

Monorepo de la aplicación móvil y panel pastoral para el seguimiento diario de lectura bíblica, reflexiones espirituales (método SOAP) y acompañamiento de grupos/células.

## 🏗️ Estructura del Repositorio

```text
Reading Devo/
├── apps/
│   ├── mobile/          # App móvil (React Native + Expo Router + TypeScript)
│   └── admin/           # Panel Web para Pastores / Administradores (React + Vite + TypeScript)
├── packages/
│   └── shared/          # Tipos compartidos, catálogo de los 66 libros de la Biblia y cálculos de avance
├── supabase/
│   ├── migrations/      # Esquema PostgreSQL y políticas de seguridad (RLS)
│   └── seed/            # Planes de lectura iniciales (catálogo semilla)
└── docs/
    ├── ARCHITECTURE.md  # Especificación técnica y modelo de dominio
    ├── ROADMAP.md       # Plano maestro de módulos (M00–M09) y prompts por chat
    └── WORKFLOW.md      # Protocolo de trabajo multi-chat y ramas Git
```

## ✨ Pilares Funcionales

- **Modo Dual de Lectura**: Sigue planes estructurados del catálogo o registra **lecturas libres a tu propio ritmo**.
- **Vistas Multiescala**: Diaria (con diario SOAP), Semanal (con recuperación asistida *Grace Catch-up*), Mensual (heatmap) y Anual (Matriz Canónica de los 66 libros).
- **Discipulado Pastoral**: Pastores y líderes crean grupos con código de invitación y monitorean el avance cuantitativo de sus miembros, respetando la **privacidad absoluta** de las notas íntimas.
- **Catálogo Dinámico de Planes**: Los administradores publican nuevos planes temáticos, anuales o estacionales que aparecen automáticamente en la app.

## 🚀 Primeros Pasos

### 1. Instalar dependencias del monorepo
```bash
npm install
```

### 2. Configurar Supabase
1. Crea un proyecto gratuito en [Supabase](https://supabase.com).
2. Ejecuta en el **SQL Editor** de Supabase los archivos en orden:
   - `supabase/migrations/0001_initial_schema.sql`
   - `supabase/migrations/0002_rls_policies.sql`
   - `supabase/seed/0001_sample_plans.sql`
3. Copia `.env.example` a `.env` en `apps/mobile/` y `apps/admin/` con tus credenciales.

### 3. Ejecutar la App Móvil (Expo)
```bash
npm run mobile
```

### 4. Ejecutar el Panel Pastoral / Admin (Web)
```bash
npm run admin
```
