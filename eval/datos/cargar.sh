#!/usr/bin/env bash
# Carga la copia de OpenStreetMap de eval/datos/ en una base local (CI de evals o pruebas en local),
# sin depender de Overpass, que falla a ratos. Datos © OpenStreetMap contributors, licencia ODbL.
#
# Uso:   eval/datos/cargar.sh "postgresql://postgres:postgres@127.0.0.1:54322/postgres"
# Sin psql en el equipo, con el contenedor de `supabase start`:
#   PSQL="docker exec -i supabase_db_rutaaccesible psql -U postgres" eval/datos/cargar.sh
set -euo pipefail
DIR="$(cd "$(dirname "$0")" && pwd)"
if [ -z "${PSQL:-}" ]; then
  PSQL="psql ${1:?uso: cargar.sh <DB_URL> (o define PSQL)}"
fi
for tabla in estacionamientos lugares estaciones_metro; do
  columnas="$(head -1 "$DIR/$tabla.csv")"
  $PSQL -v ON_ERROR_STOP=1 -q \
    -c "\\copy public.$tabla($columnas) from stdin with (format csv, header true)" \
    < "$DIR/$tabla.csv"
  echo "$tabla: $(($(wc -l < "$DIR/$tabla.csv") - 1)) filas"
done
