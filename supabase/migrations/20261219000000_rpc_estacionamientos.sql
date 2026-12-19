-- RPC de búsqueda y detalle de estacionamientos con estado estimado (spec.md §5, fase 1).
--
-- Estado estimado de una plaza, a partir de sus reportes vigentes (expira_en > now()):
--   1. 'inexistente' si hay 2 o más reportes vigentes 'inexistente'.
--   2. Si no, el estado del reporte vigente más reciente que no sea 'inexistente'.
--   3. Si no hay ninguno, 'sin_datos'.
--
-- En buscar_estacionamientos las columnas de salida comuna/lat/lng se llaman plaza_* porque
-- Postgres no permite que coincidan con los parámetros de entrada (lat, lng, comuna de la spec).
--
-- Las funciones son security definer porque reportes no tiene política de select:
-- nunca devuelven usuario_id ni idempotency_key. Solo las ejecuta el backend (service_role).

create function public.estado_estimado(p_estacionamiento_id uuid)
returns table (estado text, ultimo_reporte timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  with vigentes as (
    select r.estado, r.creado_en
    from public.reportes r
    where r.estacionamiento_id = p_estacionamiento_id
      and r.expira_en > now()
  ),
  inexistentes as (
    select count(*) as n, max(creado_en) as ultimo
    from vigentes
    where estado = 'inexistente'
  ),
  ultimo_valido as (
    select v.estado::text as estado, v.creado_en
    from vigentes v
    where v.estado <> 'inexistente'
    order by v.creado_en desc
    limit 1
  )
  select
    case
      when (select n from inexistentes) >= 2 then 'inexistente'
      when exists (select 1 from ultimo_valido) then (select estado from ultimo_valido)
      else 'sin_datos'
    end,
    case
      when (select n from inexistentes) >= 2 then (select ultimo from inexistentes)
      else (select creado_en from ultimo_valido)
    end;
$$;

create function public.buscar_estacionamientos(
  lat double precision,
  lng double precision,
  radio_m integer default 500,
  comuna public.comuna default null
)
returns table (
  id uuid,
  plaza_comuna public.comuna,
  direccion text,
  capacidad integer,
  fuente text,
  verificado boolean,
  plaza_lat double precision,
  plaza_lng double precision,
  distancia_m integer,
  estado_estimado text,
  ultimo_reporte timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  centro extensions.geography;
begin
  if buscar_estacionamientos.lat is null or buscar_estacionamientos.lat not between -90 and 90
     or buscar_estacionamientos.lng is null or buscar_estacionamientos.lng not between -180 and 180 then
    raise exception 'coordenadas fuera de rango' using errcode = '22023';
  end if;
  if buscar_estacionamientos.radio_m is null or buscar_estacionamientos.radio_m not between 1 and 3000 then
    raise exception 'radio_m debe estar entre 1 y 3000' using errcode = '22023';
  end if;

  centro := extensions.st_setsrid(
    extensions.st_makepoint(buscar_estacionamientos.lng, buscar_estacionamientos.lat), 4326
  )::extensions.geography;

  return query
  select
    e.id,
    e.comuna,
    e.direccion,
    e.capacidad,
    e.fuente,
    e.verificado,
    extensions.st_y(e.ubicacion::extensions.geometry),
    extensions.st_x(e.ubicacion::extensions.geometry),
    round(extensions.st_distance(e.ubicacion, centro))::integer,
    s.estado,
    s.ultimo_reporte
  from public.estacionamientos e
  cross join lateral public.estado_estimado(e.id) s
  where extensions.st_dwithin(e.ubicacion, centro, buscar_estacionamientos.radio_m)
    and (buscar_estacionamientos.comuna is null or e.comuna = buscar_estacionamientos.comuna)
  order by extensions.st_distance(e.ubicacion, centro), e.id
  limit 200;
end;
$$;

-- Detalle de una plaza con su estado y el resumen de reportes vigentes (sin datos de usuarios).
create function public.detalle_estacionamiento(p_id uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'id', e.id,
    'comuna', e.comuna,
    'direccion', e.direccion,
    'capacidad', e.capacidad,
    'fuente', e.fuente,
    'verificado', e.verificado,
    'lat', extensions.st_y(e.ubicacion::extensions.geometry),
    'lng', extensions.st_x(e.ubicacion::extensions.geometry),
    'actualizado_en', e.actualizado_en,
    'estado_estimado', s.estado,
    'ultimo_reporte', s.ultimo_reporte,
    'reportes_vigentes', coalesce((
      select jsonb_object_agg(t.estado, t.n)
      from (
        select r.estado, count(*) as n
        from public.reportes r
        where r.estacionamiento_id = e.id and r.expira_en > now()
        group by r.estado
      ) t
    ), '{}'::jsonb),
    'ultimos_reportes', coalesce((
      select jsonb_agg(jsonb_build_object('estado', u.estado, 'creado_en', u.creado_en))
      from (
        select r.estado, r.creado_en
        from public.reportes r
        where r.estacionamiento_id = e.id
        order by r.creado_en desc
        limit 5
      ) u
    ), '[]'::jsonb)
  )
  from public.estacionamientos e
  cross join lateral public.estado_estimado(e.id) s
  where e.id = p_id;
$$;

-- Solo el backend las ejecuta: el navegador no llama a la base salvo para Auth.
revoke all on function public.estado_estimado(uuid) from public, anon, authenticated;
revoke all on function public.buscar_estacionamientos(double precision, double precision, integer, public.comuna) from public, anon, authenticated;
revoke all on function public.detalle_estacionamiento(uuid) from public, anon, authenticated;
grant execute on function public.estado_estimado(uuid) to service_role;
grant execute on function public.buscar_estacionamientos(double precision, double precision, integer, public.comuna) to service_role;
grant execute on function public.detalle_estacionamiento(uuid) to service_role;
