-- Hardening de privilégios do módulo RH.
-- Remove acesso de anon/PUBLIC e privilégios estruturais desnecessários.
-- Preserva o CRUD autenticado das tabelas, sempre sujeito às políticas RLS.
-- A view operacional permanece somente leitura.

BEGIN;

DO $$
DECLARE
  v_obj record;
BEGIN
  FOR v_obj IN
    SELECT c.relname, c.relkind
    FROM pg_class c
    JOIN pg_namespace n ON n.oid = c.relnamespace
    WHERE n.nspname = 'public'
      AND c.relname LIKE 'rh_%'
      AND c.relkind IN ('r', 'p', 'v', 'm', 'f')
  LOOP
    EXECUTE format(
      'REVOKE ALL PRIVILEGES ON TABLE public.%I FROM anon, PUBLIC',
      v_obj.relname
    );

    IF v_obj.relkind IN ('r', 'p') THEN
      EXECUTE format(
        'REVOKE TRUNCATE, REFERENCES, TRIGGER ON TABLE public.%I FROM authenticated',
        v_obj.relname
      );
    ELSIF v_obj.relkind = 'v' THEN
      EXECUTE format(
        'REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER ON TABLE public.%I FROM authenticated',
        v_obj.relname
      );
      EXECUTE format(
        'GRANT SELECT ON TABLE public.%I TO authenticated',
        v_obj.relname
      );
    END IF;
  END LOOP;
END
$$;

NOTIFY pgrst, 'reload schema';

COMMIT;
