-- Estaciones del Metro de Santiago (fase 3, decisión del 20-dic-2026): red completa de las líneas
-- en operación, desde OpenStreetMap con `npm run seed:metro`. Solo nombre, líneas y ubicación:
-- no hay datos de accesibilidad de las estaciones (ascensores: metro.cl).
-- Tabla aparte de `lugares`: una estación tiene varias líneas y la red sale de las 4 comunas.
-- Datos © OpenStreetMap contributors, licencia ODbL.

create table public.estaciones_metro (
  id uuid primary key default gen_random_uuid(),
  osm_id text unique not null,
  nombre text not null check (length(nombre) between 1 and 120),
  lineas text[] not null check (
    cardinality(lineas) between 1 and 7
    and lineas <@ array['L1', 'L2', 'L3', 'L4', 'L4A', 'L5', 'L6', 'L7']
  ),
  ubicacion extensions.geography(Point, 4326) not null,
  actualizado_en timestamptz not null default now()
);
create index estaciones_metro_ubicacion_idx on public.estaciones_metro using gist (ubicacion);

alter table public.estaciones_metro enable row level security;
create policy "lectura publica" on public.estaciones_metro
  for select to anon, authenticated using (true);

-- Red completa para el mapa (~130 filas): nombre, líneas y coordenadas.
create function public.listar_estaciones_metro()
returns table (nombre text, lineas text[], est_lat double precision, est_lng double precision)
language sql
stable
set search_path = ''
as $$
  select
    e.nombre,
    e.lineas,
    extensions.st_y(e.ubicacion::extensions.geometry),
    extensions.st_x(e.ubicacion::extensions.geometry)
  from public.estaciones_metro e
  order by e.nombre;
$$;

-- Estaciones cercanas a un punto, para la tool buscar_metro del agente.
create function public.buscar_estaciones_metro(
  lat double precision,
  lng double precision,
  radio_m integer default 1500,
  k integer default 5
)
returns table (
  nombre text,
  lineas text[],
  distancia_m integer,
  est_lat double precision,
  est_lng double precision
)
language plpgsql
stable
set search_path = ''
as $$
declare
  punto extensions.geography := extensions.st_setsrid(extensions.st_makepoint(lng, lat), 4326)::extensions.geography;
begin
  if lat is null or lng is null or radio_m is null or radio_m < 1 or radio_m > 3000 then
    raise exception 'lat, lng y radio_m (1 a 3.000) son obligatorios' using errcode = '22023';
  end if;
  if k is null or k < 1 or k > 20 then
    raise exception 'k fuera de rango (1 a 20)' using errcode = '22023';
  end if;

  return query
  select
    e.nombre,
    e.lineas,
    round(extensions.st_distance(e.ubicacion, punto))::integer,
    extensions.st_y(e.ubicacion::extensions.geometry),
    extensions.st_x(e.ubicacion::extensions.geometry)
  from public.estaciones_metro e
  where extensions.st_dwithin(e.ubicacion, punto, radio_m)
  order by extensions.st_distance(e.ubicacion, punto), e.id
  limit k;
end;
$$;

revoke all on function public.listar_estaciones_metro() from public, anon, authenticated;
grant execute on function public.listar_estaciones_metro() to service_role;
revoke all on function public.buscar_estaciones_metro(double precision, double precision, integer, integer) from public, anon, authenticated;
grant execute on function public.buscar_estaciones_metro(double precision, double precision, integer, integer) to service_role;
