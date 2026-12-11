-- PREVALIDACION DE PRODUCCION: solo lectura, no modifica datos ni esquema.
-- Ejecutar primero en Supabase SQL Editor y revisar todos los resultados.
BEGIN TRANSACTION READ ONLY;

SELECT
  current_database() AS database_name,
  current_user AS database_user,
  current_setting('server_version') AS postgres_version,
  now() AS checked_at;

SELECT
  table_name,
  column_name,
  data_type,
  udt_name,
  is_nullable
FROM information_schema.columns
WHERE table_schema = 'public'
  AND (
    (table_name = 'employees' AND column_name = 'id')
    OR
    (table_name = 'sale_details' AND column_name IN ('id', 'sale_id', 'item_id', 'employee_id'))
  )
ORDER BY table_name, ordinal_position;

SELECT
  (SELECT COUNT(*) FROM public.employees) AS employees_count,
  (SELECT COUNT(*) FROM public.employees WHERE active = true) AS active_employees_count,
  (SELECT COUNT(*) FROM public.sale_details) AS sale_details_count,
  pg_size_pretty(pg_total_relation_size('public.sale_details'::regclass)) AS sale_details_total_size;

SELECT
  constraint_record.conname AS constraint_name,
  pg_get_constraintdef(constraint_record.oid) AS definition
FROM pg_constraint constraint_record
WHERE constraint_record.conrelid = 'public.sale_details'::regclass
ORDER BY constraint_record.conname;

SELECT
  index_record.indexname AS index_name,
  index_record.indexdef AS definition
FROM pg_indexes index_record
WHERE index_record.schemaname = 'public'
  AND index_record.tablename = 'sale_details'
ORDER BY index_record.indexname;

SELECT
  EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'sale_details'
      AND column_name = 'employee_id'
  ) AS employee_id_already_exists,
  EXISTS (
    SELECT 1
    FROM pg_indexes
    WHERE schemaname = 'public'
      AND tablename = 'sale_details'
      AND indexname = 'idx_sale_details_employee_id'
  ) AS expected_index_already_exists;

COMMIT;
