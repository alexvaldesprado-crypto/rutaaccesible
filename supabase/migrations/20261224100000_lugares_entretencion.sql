-- Guía local con más datos (decisión del 20-dic-2026): nuevo tipo 'entretencion' (bares, pubs,
-- discotecas, cines, teatros, centros culturales y salas de eventos de OSM). Los cafés entran
-- como 'restaurante', sin cambio de esquema. Sigue siendo información turística general.

alter table public.lugares drop constraint lugares_tipo_check;
alter table public.lugares add constraint lugares_tipo_check
  check (tipo in ('parque', 'restaurante', 'atractivo', 'entretencion', 'bencinera'));

create or replace function public.buscar_lugares(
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
  if tipo is not null and tipo not in ('parque', 'restaurante', 'atractivo', 'entretencion', 'bencinera') then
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
