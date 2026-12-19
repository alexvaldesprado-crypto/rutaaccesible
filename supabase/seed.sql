-- Datos de prueba SINTÉTICOS para Supabase local (spec.md §5). Se cargan con `supabase db reset`.
-- Nunca se aplican a producción: allí las plazas vienen de OSM (`npm run seed:osm`) y de
-- registros propios verificados. Direcciones, usuarios y reportes son inventados.
--
-- Zonas de la demo: Costanera Center (Providencia), GAM (Santiago) y Plaza Ñuñoa (Ñuñoa),
-- más una plaza en Las Condes para probar el filtro por comuna.

-- Usuarios sintéticos (dominio reservado ejemplo.test)
insert into auth.users (id, instance_id, aud, role, email, is_anonymous) values
  ('00000000-0000-0000-0000-00000000a001', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', null, true),
  ('00000000-0000-0000-0000-00000000a002', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', null, true),
  ('00000000-0000-0000-0000-00000000a003', '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', 'demo@ejemplo.test', false);

-- Plazas sintéticas (fuente 'propio', sin verificar)
insert into public.estacionamientos (id, comuna, ubicacion, direccion, capacidad, fuente, verificado) values
  -- Costanera Center
  ('11111111-0000-0000-0000-000000000001', 'providencia', 'SRID=4326;POINT(-70.6068 -33.4177)', '[sintético] Av. Andrés Bello frente a acceso norte', 2, 'propio', false),
  ('11111111-0000-0000-0000-000000000002', 'providencia', 'SRID=4326;POINT(-70.6052 -33.4170)', '[sintético] Nueva Tajamar esquina Andrés Bello', 1, 'propio', false),
  ('11111111-0000-0000-0000-000000000003', 'providencia', 'SRID=4326;POINT(-70.6081 -33.4189)', '[sintético] Los Leones cerca de Providencia', 1, 'propio', false),
  -- GAM
  ('11111111-0000-0000-0000-000000000004', 'santiago', 'SRID=4326;POINT(-70.6404 -33.4390)', '[sintético] Av. Libertador B. O''Higgins frente al GAM', 2, 'propio', false),
  ('11111111-0000-0000-0000-000000000005', 'santiago', 'SRID=4326;POINT(-70.6391 -33.4382)', '[sintético] Villavicencio esquina Lastarria', 1, 'propio', false),
  -- Plaza Ñuñoa
  ('11111111-0000-0000-0000-000000000006', 'nunoa', 'SRID=4326;POINT(-70.5977 -33.4568)', '[sintético] Irarrázaval frente a Plaza Ñuñoa', 1, 'propio', false),
  ('11111111-0000-0000-0000-000000000007', 'nunoa', 'SRID=4326;POINT(-70.5989 -33.4559)', '[sintético] Manuel Montt cerca de Irarrázaval', 1, 'propio', false),
  -- Las Condes (filtro por comuna)
  ('11111111-0000-0000-0000-000000000008', 'las_condes', 'SRID=4326;POINT(-70.5985 -33.4160)', '[sintético] Av. Apoquindo con Enrique Foster', 1, 'propio', false);

-- Reportes sintéticos relativos a now(): cubren todos los estados estimados.
insert into public.reportes (estacionamiento_id, usuario_id, estado, creado_en, expira_en, idempotency_key) values
  -- 001 → libre (reporte de hace 5 min)
  ('11111111-0000-0000-0000-000000000001', '00000000-0000-0000-0000-00000000a001', 'libre',   now() - interval '5 minutes',  now() + interval '40 minutes', 'seed-001'),
  -- 002 → ocupado (el más reciente gana sobre un libre anterior)
  ('11111111-0000-0000-0000-000000000002', '00000000-0000-0000-0000-00000000a001', 'libre',   now() - interval '30 minutes', now() + interval '15 minutes', 'seed-002'),
  ('11111111-0000-0000-0000-000000000002', '00000000-0000-0000-0000-00000000a002', 'ocupado', now() - interval '3 minutes',  now() + interval '42 minutes', 'seed-003'),
  -- 003 → sin_datos (solo un reporte expirado)
  ('11111111-0000-0000-0000-000000000003', '00000000-0000-0000-0000-00000000a002', 'libre',   now() - interval '2 hours',    now() - interval '75 minutes', 'seed-004'),
  -- 004 → mal_uso
  ('11111111-0000-0000-0000-000000000004', '00000000-0000-0000-0000-00000000a003', 'mal_uso', now() - interval '12 minutes', now() + interval '33 minutes', 'seed-005'),
  -- 005 → inexistente (dos reportes vigentes de usuarios distintos)
  ('11111111-0000-0000-0000-000000000005', '00000000-0000-0000-0000-00000000a001', 'inexistente', now() - interval '20 minutes', now() + interval '25 minutes', 'seed-006'),
  ('11111111-0000-0000-0000-000000000005', '00000000-0000-0000-0000-00000000a002', 'inexistente', now() - interval '8 minutes',  now() + interval '37 minutes', 'seed-007'),
  -- 006 → libre (un solo 'inexistente' no basta)
  ('11111111-0000-0000-0000-000000000006', '00000000-0000-0000-0000-00000000a003', 'libre',       now() - interval '15 minutes', now() + interval '30 minutes', 'seed-008'),
  ('11111111-0000-0000-0000-000000000006', '00000000-0000-0000-0000-00000000a001', 'inexistente', now() - interval '4 minutes',  now() + interval '41 minutes', 'seed-009');
  -- 007 y 008 → sin reportes (sin_datos)
