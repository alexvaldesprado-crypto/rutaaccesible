-- Lugares de la guía local precargados desde OpenStreetMap (fase 2, decisión del 19-dic-2026).
-- Son información turística general para cualquier visitante: la accesibilidad (discapacidad)
-- aplica solo a los estacionamientos, por eso aquí no hay columna ni filtro de accesibilidad.
--
-- La tool buscar_lugares consultaba Overpass en vivo, pero los servidores públicos respondían
-- 2 de cada 12 consultas y en 12-14 s. Se precargan con `npm run seed:lugares` (como seed:osm)
-- y la tool consulta esta tabla con PostGIS. Solo datos de OSM (ODbL); nada de Google Places.

create table public.lugares (
  id uuid primary key default gen_random_uuid(),
  osm_id text unique not null,
  tipo text not null check (tipo in ('parque', 'restaurante', 'atractivo', 'bencinera')),
  nombre text not null check (length(nombre) between 1 and 120),
  comuna public.comuna not null,
  ubicacion extensions.geography(Point, 4326) not null,
  actualizado_en timestamptz not null default now()
);
create index lugares_ubicacion_idx on public.lugares using gist (ubicacion);
create index lugares_tipo_idx on public.lugares (tipo);

alter table public.lugares enable row level security;
create policy "lectura publica" on public.lugares
  for select to anon, authenticated using (true);

create function public.buscar_lugares(
  lat double precision,
  lng double precision,
  radio_m integer default 1500,
  tipo text default null,
  k integer default 10
)
returns table (
  id uuid,
  nombre text,
  lugar_tipo text,
  lugar_comuna public.comuna,
  distancia_m integer,
  lugar_lat double precision,
  lugar_lng double precision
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
  if k is null or k < 1 or k > 50 then
    raise exception 'k fuera de rango (1 a 50)' using errcode = '22023';
  end if;
  if tipo is not null and tipo not in ('parque', 'restaurante', 'atractivo', 'bencinera') then
    raise exception 'tipo inválido' using errcode = '22023';
  end if;

  return query
  select
    l.id,
    l.nombre,
    l.tipo,
    l.comuna,
    round(extensions.st_distance(l.ubicacion, punto))::integer,
    extensions.st_y(l.ubicacion::extensions.geometry),
    extensions.st_x(l.ubicacion::extensions.geometry)
  from public.lugares l
  where extensions.st_dwithin(l.ubicacion, punto, radio_m)
    and (buscar_lugares.tipo is null or l.tipo = buscar_lugares.tipo)
  order by extensions.st_distance(l.ubicacion, punto), l.id
  limit k;
end;
$$;

revoke all on function public.buscar_lugares(double precision, double precision, integer, text, integer) from public, anon, authenticated;
grant execute on function public.buscar_lugares(double precision, double precision, integer, text, integer) to service_role;
