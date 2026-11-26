# Arquitectura del Sistema — Reading Devo

## 1. Roles y Seguridad (RBAC + Row Level Security)

| Rol | Alcance | Privacidad |
| :--- | :--- | :--- |
| `user` | Lectura libre, suscripción a planes, diario SOAP privado, peticiones de oración, unirse a grupos mediante código. | Sus notas devocionales (`devotional_notes`) y oraciones (`prayer_requests`) son accesibles únicamente por él mismo. |
| `leader` | Todo lo de `user` + crear grupos de discipulado, generar códigos de invitación y consultar el avance cuantitativo (`daily_logs`) de los miembros de sus grupos. | **Nunca** tiene acceso a las notas devocionales privadas de sus miembros. |
| `admin` | Todo lo de `leader` + gestionar el catálogo oficial de planes (`reading_plans`, `plan_days`, `plan_portions`) y métricas globales agregadas. | Respeta la misma privacidad de notas íntimas. |

## 2. Flujo de Lectura Dual (Plan vs. Lectura Libre)

Ambos flujos convergen en una única tabla de registro (`daily_logs`):
- **Con Plan**: `plan_id` y `plan_portion_id` referencian el plan activo; `is_free_reading = false`.
- **Lectura Libre**: `plan_id` y `plan_portion_id` son `NULL`; `is_free_reading = true`, registrando directamente `book_code` y `chapter`.

Gracias a este diseño unificado:
1. La **Vista Mensual** refleja consistencia diaria sin distinguir si fue con plan o libre.
2. La **Matriz Canónica Anual (66 libros / 1,189 capítulos)** suma todos los capítulos únicos leídos por el usuario sin duplicarlos.
3. El **Panel Pastoral** muestra la actividad real de lectura de cada miembro incluso si lee a su propio ritmo.
