BEGIN;

-- Parâmetro único do módulo. O cliente nunca acessa esta tabela diretamente:
-- leitura e gravação passam por RPCs que respeitam o acesso ao módulo.
CREATE TABLE public.boletos_configuracoes (
  id boolean PRIMARY KEY DEFAULT true CHECK (id),
  alertas_ativos boolean NOT NULL DEFAULT true,
  dias_alerta integer NOT NULL DEFAULT 7 CHECK (dias_alerta BETWEEN 1 AND 180),
  atualizado_em timestamptz NOT NULL DEFAULT now(),
  atualizado_por uuid REFERENCES auth.users(id) ON DELETE SET NULL
);

ALTER TABLE public.boletos_configuracoes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.boletos_configuracoes FROM anon, authenticated;

INSERT INTO public.boletos_configuracoes (id, alertas_ativos, dias_alerta)
VALUES (true, true, 7)
ON CONFLICT (id) DO NOTHING;

CREATE OR REPLACE FUNCTION public.boletos_pode_configurar_alertas()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles p
    WHERE p.user_id = (select auth.uid())
      AND p.ativo
      AND (
        p.tipo_usuario = 'administrador'
        OR public.permissao_individual_efetiva((select auth.uid()), 'pode_gerenciar_configuracoes')
      )
  );
$$;

CREATE OR REPLACE FUNCTION public.boletos_obter_configuracao_alertas()
RETURNS TABLE (alertas_ativos boolean, dias_alerta integer, pode_configurar boolean)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT public.boletos_permite('ver') THEN
    RAISE EXCEPTION 'Sem permissão para visualizar boletos';
  END IF;

  RETURN QUERY
  SELECT c.alertas_ativos, c.dias_alerta, public.boletos_pode_configurar_alertas()
  FROM public.boletos_configuracoes c
  WHERE c.id = true;
END;
$$;

CREATE OR REPLACE FUNCTION public.boletos_salvar_configuracao_alertas(
  p_alertas_ativos boolean,
  p_dias_alerta integer
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT public.boletos_pode_configurar_alertas() THEN
    RAISE EXCEPTION 'Sem permissão para configurar alertas de boletos';
  END IF;

  IF p_dias_alerta IS NULL OR p_dias_alerta NOT BETWEEN 1 AND 180 THEN
    RAISE EXCEPTION 'Informe um prazo entre 1 e 180 dias';
  END IF;

  UPDATE public.boletos_configuracoes
  SET alertas_ativos = coalesce(p_alertas_ativos, true),
      dias_alerta = p_dias_alerta,
      atualizado_em = now(),
      atualizado_por = (select auth.uid())
  WHERE id = true;
END;
$$;

CREATE OR REPLACE FUNCTION public.boletos_alerta_resumo()
RETURNS TABLE (alertas_ativos boolean, dias_alerta integer, quantidade integer, valor_total numeric)
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_config public.boletos_configuracoes%ROWTYPE;
  v_hoje date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
BEGIN
  IF NOT public.boletos_permite('ver') THEN
    RAISE EXCEPTION 'Sem permissão para visualizar boletos';
  END IF;

  SELECT * INTO v_config FROM public.boletos_configuracoes WHERE id = true;

  RETURN QUERY
  SELECT
    v_config.alertas_ativos,
    v_config.dias_alerta,
    CASE WHEN v_config.alertas_ativos THEN count(*)::integer ELSE 0 END,
    CASE WHEN v_config.alertas_ativos THEN coalesce(sum(b.valor), 0) ELSE 0 END
  FROM public.boletos_compromissos b
  WHERE b.cancelado_em IS NULL
    AND b.data_pagamento IS NULL
    AND b.vencimento BETWEEN v_hoje AND (v_hoje + v_config.dias_alerta);
END;
$$;

REVOKE ALL ON FUNCTION public.boletos_pode_configurar_alertas() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.boletos_obter_configuracao_alertas() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.boletos_salvar_configuracao_alertas(boolean, integer) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.boletos_alerta_resumo() FROM PUBLIC;

GRANT EXECUTE ON FUNCTION public.boletos_pode_configurar_alertas() TO authenticated;
GRANT EXECUTE ON FUNCTION public.boletos_obter_configuracao_alertas() TO authenticated;
GRANT EXECUTE ON FUNCTION public.boletos_salvar_configuracao_alertas(boolean, integer) TO authenticated;
GRANT EXECUTE ON FUNCTION public.boletos_alerta_resumo() TO authenticated;

COMMIT;
