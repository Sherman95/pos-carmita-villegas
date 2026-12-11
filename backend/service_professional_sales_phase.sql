-- Atribución de servicios vendidos por profesional.
-- Compatible con employees.id UUID o entero. Ejecutar una sola vez por ambiente.
BEGIN;
SET LOCAL lock_timeout = '5s';
SET LOCAL statement_timeout = '60s';
DO $$
DECLARE employee_id_type text;
BEGIN
  SELECT format_type(attribute.atttypid, attribute.atttypmod) INTO employee_id_type
  FROM pg_attribute attribute
  JOIN pg_class relation ON relation.oid = attribute.attrelid
  JOIN pg_namespace namespace ON namespace.oid = relation.relnamespace
  WHERE namespace.nspname = 'public' AND relation.relname = 'employees'
    AND attribute.attname = 'id' AND attribute.attnum > 0 AND NOT attribute.attisdropped;
  IF employee_id_type IS NULL THEN RAISE EXCEPTION 'No se encontró public.employees.id'; END IF;
  EXECUTE format('ALTER TABLE public.sale_details ADD COLUMN IF NOT EXISTS employee_id %s', employee_id_type);
END $$;
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'sale_details_employee_id_fkey' AND conrelid = 'public.sale_details'::regclass) THEN
    ALTER TABLE public.sale_details ADD CONSTRAINT sale_details_employee_id_fkey
      FOREIGN KEY (employee_id) REFERENCES public.employees(id) ON UPDATE CASCADE ON DELETE SET NULL;
  END IF;
END $$;
CREATE INDEX IF NOT EXISTS idx_sale_details_employee_id ON public.sale_details(employee_id) WHERE employee_id IS NOT NULL;
COMMENT ON COLUMN public.sale_details.employee_id IS 'Profesional que realizó el servicio. Nulo para productos y ventas históricas.';
COMMIT;
