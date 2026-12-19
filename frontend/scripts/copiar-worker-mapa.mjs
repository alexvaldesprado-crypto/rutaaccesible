// MapLibre 6 carga su worker desde un archivo aparte que el bundler de Next no copia.
// Se publica en /vendor/ antes de dev y build (el archivo copiado no se versiona).
import { copyFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const origen = join(
  dirname(require.resolve("maplibre-gl/package.json")),
  "dist",
  "maplibre-gl-worker.mjs",
);
const destino = join(dirname(fileURLToPath(import.meta.url)), "..", "public", "vendor");
mkdirSync(destino, { recursive: true });
copyFileSync(origen, join(destino, "maplibre-gl-worker.mjs"));
