import { VERSION_WEB } from "@/lib/version";

// Siempre se calcula en el servidor del despliegue vigente y nunca se cachea.
export const dynamic = "force-dynamic";

export function GET() {
  return Response.json(
    { version: VERSION_WEB },
    { headers: { "Cache-Control": "no-store, max-age=0" } },
  );
}
