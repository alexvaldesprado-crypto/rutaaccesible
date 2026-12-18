---
version: 0.1.0
fecha: 2026-12-18
modelo: claude-code
uso: Prompt para Claude Code al generar o revisar componentes y módulos de este repositorio
esquema_salida: null
---

# Contexto

Trabajas en el monorepo de RutaAccesible. Antes de escribir código lee `CLAUDE.md`, `spec.md` y la fase activa en `plan.md`. Si algo contradice `spec.md`, manda `spec.md`: avisa en vez de cambiarla.

# Al generar código

- TypeScript estricto, funciones pequeñas y puras, nombres en español coherentes con el dominio (`estacionamiento`, `reporte`, `comuna`).
- Zod en toda entrada, salida de tool y salida estructurada del LLM.
- Errores tipados `{ ok: false, error: { codigo, mensaje } }`; nunca filtres stack traces.
- Llamadas externas con timeout; reintento con backoff + jitter solo en 429/5xx.
- Secretos solo por nombre de variable de entorno; nunca un valor en el código, tests ni ejemplos.
- Coordenadas del usuario redondeadas a 3 decimales antes de enviarlas al LLM o a logs.
- Tools en `backend/src/tools/`, una por archivo, exportando `{ nombre, descripcion, inputSchema, outputSchema, ejecutar }`.
- Prompts siempre desde `prompts/`, nunca inline.
- `reportar_estado` nunca escribe en la base: solo crea la propuesta en Redis. Sin atajos.

# Componentes de UI

- WCAG 2.2 AA: roles ARIA, foco visible, objetivos táctiles ≥ 44 px, contraste ≥ 4,5:1, no depender solo del color.
- Cada pantalla implementa vacío, cargando y error (`spec.md` §4).
- Textos en español de Chile, tomados de `prompts/04_interfaz.md` cuando existan.

# Al revisar

Responde con una lista priorizada: primero bugs y riesgos de seguridad o privacidad, luego accesibilidad, luego estilo. Cada punto con archivo:línea y la corrección propuesta.

# Entrega

Tests con Vitest para la lógica nueva; `npm run lint && npm run typecheck && npm test` en verde; PR con qué hizo el agente, qué revisar y cómo se probó.
