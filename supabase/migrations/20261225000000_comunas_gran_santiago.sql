-- Gran Santiago con Metro (20-dic-2026): el alcance pasa de 4 a 28 comunas.
-- Fuente única de comunas: backend/src/dominio/comunas-fuente.ts (npm run comunas:generar).
-- Solo agrega valores al tipo; no cambia datos, RLS ni RPC. `add value` no se puede deshacer
-- sin recrear el tipo: si se retrocede el alcance, los valores quedan sin uso.
alter type public.comuna add value if not exists 'cerrillos';
alter type public.comuna add value if not exists 'conchali';
alter type public.comuna add value if not exists 'el_bosque';
alter type public.comuna add value if not exists 'estacion_central';
alter type public.comuna add value if not exists 'independencia';
alter type public.comuna add value if not exists 'la_cisterna';
alter type public.comuna add value if not exists 'la_florida';
alter type public.comuna add value if not exists 'la_granja';
alter type public.comuna add value if not exists 'la_reina';
alter type public.comuna add value if not exists 'lo_prado';
alter type public.comuna add value if not exists 'macul';
alter type public.comuna add value if not exists 'maipu';
alter type public.comuna add value if not exists 'pedro_aguirre_cerda';
alter type public.comuna add value if not exists 'penalolen';
alter type public.comuna add value if not exists 'pudahuel';
alter type public.comuna add value if not exists 'puente_alto';
alter type public.comuna add value if not exists 'quilicura';
alter type public.comuna add value if not exists 'quinta_normal';
alter type public.comuna add value if not exists 'recoleta';
alter type public.comuna add value if not exists 'san_bernardo';
alter type public.comuna add value if not exists 'san_joaquin';
alter type public.comuna add value if not exists 'san_miguel';
alter type public.comuna add value if not exists 'san_ramon';
alter type public.comuna add value if not exists 'vitacura';
