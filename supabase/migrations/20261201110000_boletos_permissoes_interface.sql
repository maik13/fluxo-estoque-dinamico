BEGIN;

-- A tabela de acesso permanece privada: a interface só a manipula através
-- destas funções, que também conferem a permissão administrativa do chamador.
CREATE OR REPLACE FUNCTION public.boletos_pode_gerenciar_acessos()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.user_id = auth.uid()
      AND p.ativo
      AND (
        p.tipo_usuario = 'administrador'
        OR public.permissao_individual_efetiva(auth.uid(), 'pode_gerenciar_usuarios')
      )
  );
$$;

REVOKE ALL ON FUNCTION public.boletos_pode_gerenciar_acessos() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.boletos_pode_gerenciar_acessos() TO authenticated;

CREATE OR REPLACE FUNCTION public.boletos_obter_acesso(p_user_id uuid)
RETURNS TABLE (visualizar boolean, editar boolean, vincular boolean, pagar boolean)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT public.boletos_pode_gerenciar_acessos() THEN
    RAISE EXCEPTION 'Sem permissão para gerenciar acessos de boletos';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE user_id = p_user_id) THEN
    RAISE EXCEPTION 'Usuário não encontrado';
  END IF;

  RETURN QUERY
  SELECT a.user_id IS NOT NULL, COALESCE(a.editar, false), COALESCE(a.vincular, false), COALESCE(a.pagar, false)
  FROM (SELECT p_user_id AS user_id) alvo
  LEFT JOIN public.boletos_acessos a ON a.user_id = alvo.user_id;
END;
$$;

CREATE OR REPLACE FUNCTION public.boletos_salvar_acesso(
  p_user_id uuid,
  p_visualizar boolean,
  p_editar boolean DEFAULT false,
  p_vincular boolean DEFAULT false,
  p_pagar boolean DEFAULT false
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT public.boletos_pode_gerenciar_acessos() THEN
    RAISE EXCEPTION 'Sem permissão para gerenciar acessos de boletos';
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE user_id = p_user_id) THEN
    RAISE EXCEPTION 'Usuário não encontrado';
  END IF;

  IF NOT p_visualizar THEN
    DELETE FROM public.boletos_acessos WHERE user_id = p_user_id;
    RETURN;
  END IF;

  INSERT INTO public.boletos_acessos (user_id, editar, vincular, pagar)
  VALUES (p_user_id, COALESCE(p_editar, false), COALESCE(p_vincular, false), COALESCE(p_pagar, false))
  ON CONFLICT (user_id) DO UPDATE SET
    editar = EXCLUDED.editar,
    vincular = EXCLUDED.vincular,
    pagar = EXCLUDED.pagar;
END;
$$;

REVOKE ALL ON FUNCTION public.boletos_obter_acesso(uuid) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.boletos_salvar_acesso(uuid, boolean, boolean, boolean, boolean) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.boletos_obter_acesso(uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.boletos_salvar_acesso(uuid, boolean, boolean, boolean, boolean) TO authenticated;

COMMIT;
