# Checklist de producción (spec.md §13)

Revisado el 20-dic-2026 contra producción, con la versión `0.1.0+2055ab5`.

- Web: https://rutaaccesible-web.vercel.app
- API: https://rutaaccesible-api.vercel.app

| # | Punto | Estado | Cómo se comprobó |
| --- | --- | --- | --- |
| 1 | gitleaks limpio en todo el historial | ✅ | `gitleaks detect --source .`: hay 2 falsos positivos en el commit `3b074b7`: `"clave-123456"`, la clave de idempotencia de prueba de `frontend/lib/detalle.test.ts`, que no es un secreto. Quedaron registrados con su motivo en `.gitleaksignore`; con eso, «no leaks found». El CI corre gitleaks en cada PR. |
| 2 | `.env.example` sin valores | ✅ | Tiene 20 variables y todas vacías (`NOMBRE=`). `.env*` está en `.gitignore`; el único versionado es `.env.example`. |
| 3 | RLS verificado | ✅ | **Contra producción con la clave pública (anon):** `POST` a las 8 tablas da 401 (sin escritura anónima); `GET reportes` da `[]` (un anónimo no ve reportes); las RPC dan 401 a anon (solo `service_role`, en el backend). Las tablas públicas (`estacionamientos`, `lugares`, `estaciones_metro`, RAG, `bencineras`, `avisos`) se leen, como define spec.md §5. **En CI:** el job «Base de datos (RLS y RPC)» corre 28 tests en cada PR. |
| 4 | Tope de gasto en Anthropic activo | ⏳ Alex | Se configura en la consola de Anthropic y no se puede ver desde el repo. El 20-dic-2026 se alcanzó una vez y luego se ajustó, lo que muestra que está activo. Alex debe confirmar el monto en *Settings → Limits*. |
| 5 | `/api/health` 200 en producción | ✅ | `{"status":"ok","version":"0.1.0+2055ab5","checks":{"db":"ok","redis":"ok","llm":"ok"}}` |
| 6 | Supabase no pausado | ✅ | `supabase projects list` da `rutaaccesible ACTIVE_HEALTHY sa-east-1`. En el plan gratuito se pausa tras 7 días sin actividad; hay que revisarlo de nuevo el día de la entrega. |
| 7 | PWA instalable en Chrome Android | ✅ | Chrome (CDP) da `Page.getInstallabilityErrors: []`. El manifest es válido (`standalone`, `es-CL`, íconos 192/512 y maskable) y `sw.js` está activo. |
| 7b | PWA instalable en Safari iOS | ⏳ Alex | El HTML ya trae `apple-touch-icon`, `apple-mobile-web-app-title`, `apple-mobile-web-app-status-bar-style` y `mobile-web-app-capable`. Falta probar «Compartir → Agregar a pantalla de inicio» en un iPhone real. |
| 8 | Evals en meta | ✅ | Corrida en CI del 20-dic-2026 (run 50670213623, PR #50): `eval:rag` 10/10 (meta ≥ 8) y `eval:agente` 11/13 (meta ≥ 10). Latencia p50 6,9 s, primer token 1,1 s, ≈ US$0,014 por conversación. |
| 9 | Pendientes declarados (días 8 y 9 del curso) | ✅ | En el README, «Pendientes declarados»: app móvil nativa (día 8) y cloud/escalamiento (día 9), auth definitiva + CAPTCHA, Langfuse/Sentry, ingesta CNE/CEAD (avisos como enlaces, bencinas sin precio). También en `mobile/README.md`. |

**Antes de entregar** (24–25 dic):

- [ ] repetir los puntos 5 y 6 el día de la entrega;
- [ ] Alex confirma los puntos 4 y 7b.
