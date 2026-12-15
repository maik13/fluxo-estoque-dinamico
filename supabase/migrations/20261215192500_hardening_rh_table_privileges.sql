-- Hardening de privilégios do módulo RH.
-- Mantém as operações CRUD de authenticated sujeitas às políticas RLS.
-- Remove acessos anônimos e privilégios estruturais desnecessários.
-- Corrige também os privilégios padrão dos criadores de objetos em public.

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
    END IF;
  END LOOP;
END
$$;

-- Novas tabelas/views criadas por postgres ou supabase_admin em public
-- não devem receber privilégios anônimos por padrão.
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL ON TABLES FROM anon, PUBLIC;

ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public
  REVOKE ALL ON TABLES FROM anon, PUBLIC;

-- Usuários autenticados mantêm SELECT/INSERT/UPDATE/DELETE sujeitos ao RLS,
-- mas não recebem privilégios estruturais de TRUNCATE, REFERENCES ou TRIGGER.
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE TRUNCATE, REFERENCES, TRIGGER ON TABLES FROM authenticated;

ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public
  REVOKE TRUNCATE, REFERENCES, TRIGGER ON TABLES FROM authenticated;


-- Sequências futuras: anon/PUBLIC não recebem privilégios.
-- authenticated mantém USAGE e SELECT para inserts com identidade/serial,
-- mas não recebe UPDATE direto sobre sequências.
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE ALL ON SEQUENCES FROM anon, PUBLIC;
ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public
  REVOKE ALL ON SEQUENCES FROM anon, PUBLIC;

ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
  REVOKE UPDATE ON SEQUENCES FROM authenticated;
ALTER DEFAULT PRIVILEGES FOR ROLE supabase_admin IN SCHEMA public
  REVOKE UPDATE ON SEQUENCES FROM authenticated;

NOTIFY pgrst, 'reload schema';

COMMIT;
