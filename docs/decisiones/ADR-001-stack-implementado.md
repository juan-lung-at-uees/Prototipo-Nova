# ADR-001: Aceptación del stack implementado

- **Estado:** Aceptado
- **Fecha:** 2026-12-02
- **Contexto:** La implementación del prototipo difiere de dos decisiones tecnológicas del plan inicial. Se registra esta aceptación para que la documentación describa el sistema entregado y no implique una migración pendiente.

## Decisiones aceptadas

1. **Persistencia:** PostgreSQL con el driver `pg` y SQL parametrizado explícito en lugar de Prisma.
2. **Interfaz:** React 19, TypeScript y Vite con estilos CSS propios en lugar de HTML/JavaScript sin framework y Tailwind CSS.

## Razones

- El backend ya implementa consultas parametrizadas y transacciones explícitas; el bloqueo de filas para ventas concurrentes y el control de versión son visibles directamente en SQL.
- La SPA desacoplada permite reutilizar la API y ya implementa los flujos de POS y administración con diseño responsive.
- Cambiar ahora de ORM o de framework de presentación agregaría migración y riesgo sin ser necesario para satisfacer los criterios de aceptación actuales.

## Consecuencias y condiciones

- Las consultas, transacciones y cambios de esquema requieren revisión cuidadosa; el equipo mantiene la responsabilidad de parametrización, invariantes y evolución del esquema.
- El frontend requiere Node.js/Vite para compilarse y no es una entrega de HTML estático sin proceso de build.
- Esta aceptación no implica que la selección del plan inicial fuese incorrecta ni bloquea una futura reevaluación; cualquier cambio futuro requiere su propia decisión y criterios de migración.
- El diseño lógico por capas, PostgreSQL, TypeScript/NestJS y los objetivos de concurrencia siguen vigentes.
