# Checklist de producción (spec.md §13)

**Última revisión:** 23-dic-2026, contra producción con la versión `0.1.0+fc77fb1` (web y API). La primera revisión fue el 20-dic-2026 con `0.1.0+2055ab5`.

- Web: https://rutaaccesible-web.vercel.app
- API: https://rutaaccesible-api.vercel.app

| # | Punto | Estado | Cómo se comprobó (23-dic-2026) |
| --- | --- | --- | --- |
| 1 | gitleaks limpio en todo el historial | ✅ | `gitleaks detect --source .` da «no leaks found». Los 2 falsos positivos del commit `3b074b7` (la clave de idempotencia de prueba `"clave-123456"`) siguen registrados con su motivo en `.gitleaksignore`. El CI corre gitleaks en cada PR. |
| 2 | `.env.example` sin valores | ✅ | Tiene 17 variables y todas vacías (`NOMBRE=`). El único archivo `.env*` versionado es `.env.example`. Desde el ADR-14 ya no incluye `LANGFUSE_*` ni `NEXT_PUBLIC_SENTRY_DSN`. |
| 3 | RLS verificado | ✅ | **Contra producción con la clave pública (publishable):**<br>• `POST` a las 10 tablas da 401, sin escritura anónima: `estacionamientos`, `reportes`, `lugares`, `estaciones_metro`, `documentos_rag`, `fragmentos_rag`, `bencineras`, `avisos`.<br>• `GET reportes` da `[]`: un anónimo no ve reportes.<br>• Las RPC `detalle_estacionamiento` y `estado_estimado` dan `42501 permission denied`, porque solo `service_role` las ejecuta, en el backend.<br>• `GET estacionamientos` da 200: es lectura pública por diseño.<br>**En CI:** el job «Base de datos (RLS y RPC)» corre 28 tests en cada PR. |
| 4 | Tope de gasto en Anthropic activo | ✅ | Alex fijó el 23-dic-2026 un tope mensual de **US$10** en la consola de Anthropic. Equivale a unos 800 mensajes al asistente (US$0,012 por turno según `docs/observabilidad.md`), unas 4 veces el uso esperado hasta la evaluación (≈ US$2,50). Si se alcanza, solo el asistente responde «servicio no disponible»; el mapa, el detalle, los reportes y la guía siguen funcionando. |
| 5 | `/api/health` 200 en producción | ✅ | `{"status":"ok","version":"0.1.0+fc77fb1","checks":{"db":"ok","redis":"ok","llm":"ok"}}` |
| 6 | Supabase no pausado | ✅ | `supabase projects list` da `rutaaccesible ACTIVE_HEALTHY sa-east-1`. El plan gratuito pausa el proyecto tras 7 días sin actividad. |
| 7 | PWA instalable en Chrome Android | ✅ | En Chrome (CDP):<br>• `Page.getInstallabilityErrors` da `[]`;<br>• el manifest es `standalone`, `es-CL`, con íconos 192, 512 y 512 maskable;<br>• `sw.js` está activo;<br>• 0 violaciones de CSP.<br>Alex la instaló en su teléfono Android. |
| 7b | PWA instalable en Safari iOS | ➖ Fuera de alcance | Decisión de Alex del 23-dic-2026: no se prueba en iPhone. El HTML trae igual `apple-touch-icon`, `apple-mobile-web-app-title`, `apple-mobile-web-app-status-bar-style` y `mobile-web-app-capable`, pero la instalación en iOS no se verificó. La app se probó instalada en Android. |
| 8 | Evals en meta | ✅ | Última corrida en CI: run 50693908772, PR #59, 20-dic-2026.<br>• `eval:agente` 13/15 (meta ≥ 12) y `eval:rag` 10/10 (meta ≥ 8).<br>• Ningún PR posterior tocó el agente, los prompts, el RAG ni los casos (`git log 20754da..HEAD` sobre esas rutas sale vacío), así que el resultado sigue vigente. |
| 9 | Pendientes declarados (días 8 y 9 del curso) | ✅ | En el README, sección «Pendientes declarados», y en `mobile/README.md`:<br>• app móvil nativa (día 8) y cloud/escalamiento (día 9);<br>• auth definitiva;<br>• ingesta CNE/CEAD (bencinas sin precio y avisos como enlaces);<br>• ordenanzas solo de 4 comunas.<br>Langfuse y Sentry quedan fuera de alcance por decisión (ADR-14). |

## Verificaciones adicionales (23-dic-2026)

| Punto | Estado | Cómo se comprobó |
| --- | --- | --- |
| CAPTCHA exigido | ✅ | `POST /auth/v1/signup` sin token da `400 captcha_failed`. |
| Alcance de 28 comunas | ✅ | Búsqueda de 1 km: Maipú da 9 estacionamientos, Puente Alto 11 y Ñuñoa 29; Colina da `fuera_de_alcance`. |
| Cabeceras de seguridad | ✅ | HSTS (`max-age=63072000; includeSubDomains; preload`), `X-Frame-Options: DENY` y `nosniff`. |
| Versión publicada | ✅ | `/version` da `fc77fb1`, igual a `main`. |
| Observabilidad | ✅ | Evidencia de producción en `docs/observabilidad.md` (ADR-14). |

## Día de la entrega (25-dic)

- [x] Repetir los puntos 5 y 6 (salud y Supabase activo): cerrado, según confirmó Alex el 31-dic-2026.
- [x] Alex confirma el punto 4 (tope de gasto en Anthropic): US$10 mensual, el 23-dic-2026.
- [x] Punto 7b (iPhone): fuera de alcance por decisión de Alex (23-dic-2026).
- [x] Alex envía el video por correo al evaluador: enviado, según confirmó Alex el 31-dic-2026.
