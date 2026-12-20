-- Estacionamientos de uso público (fase 3, pedido por Alex el 20-dic-2026).
--
-- OpenStreetMap casi no registra cupos reservados (15 en las 4 comunas). La Ley 20.422 y la OGUC
-- (art. 2.4.2) obligan a todo recinto de estacionamientos de uso público a reservar cupos para
-- personas con discapacidad según su tamaño. Se cargan como categoría "publico": la app los
-- muestra como "por norma debe tener N cupos reservados; no verificado".
--   categoria = 'reservado' → cupos registrados (OSM, municipal o propio). capacidad = esos cupos.
--   categoria = 'publico'   → capacidad = cupos exigidos por la norma (mínimo 1);
--                             cupos_totales = capacidad total del recinto si OSM la trae.

alter table public.estacionamientos
  add column categoria text not null default 'reservado'
    check (categoria in ('reservado', 'publico')),
  add column cupos_totales integer check (cupos_totales is null or cupos_totales > 0);

create index estacionamientos_categoria_idx on public.estacionamientos (categoria);

-- Cambia el tipo de retorno: hay que borrarlas y crearlas de nuevo.
drop function public.buscar_estacionamientos(double precision, double precision, integer, public.comuna);
drop function public.detalle_estacionamiento(uuid);

create function public.buscar_estacionamientos(
  lat double precision,
  lng double precision,
  radio_m integer default 500,
  comuna public.comuna default null,
  solo_reservados boolean default false
)
returns table (
  id uuid,
  plaza_comuna public.comuna,
  direccion text,
  capacidad integer,
  fuente text,
  verificado boolean,
  categoria text,
  cupos_totales integer,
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
    e.categoria,
    e.cupos_totales,
    extensions.st_y(e.ubicacion::extensions.geometry),
    extensions.st_x(e.ubicacion::extensions.geometry),
    round(extensions.st_distance(e.ubicacion, centro))::integer,
    s.estado,
    s.ultimo_reporte
  from public.estacionamientos e
  cross join lateral public.estado_estimado(e.id) s
  where extensions.st_dwithin(e.ubicacion, centro, buscar_estacionamientos.radio_m)
    and (buscar_estacionamientos.comuna is null or e.comuna = buscar_estacionamientos.comuna)
    and (not coalesce(buscar_estacionamientos.solo_reservados, false) or e.categoria = 'reservado')
  order by extensions.st_distance(e.ubicacion, centro), e.id
  limit 200;
end;
$$;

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
    'categoria', e.categoria,
    'cupos_totales', e.cupos_totales,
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

revoke all on function public.buscar_estacionamientos(double precision, double precision, integer, public.comuna, boolean) from public, anon, authenticated;
revoke all on function public.detalle_estacionamiento(uuid) from public, anon, authenticated;
grant execute on function public.buscar_estacionamientos(double precision, double precision, integer, public.comuna, boolean) to service_role;
grant execute on function public.detalle_estacionamiento(uuid) to service_role;
