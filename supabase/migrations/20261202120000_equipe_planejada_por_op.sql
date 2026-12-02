-- A equipe é prevista na emissão, mas somente fica reservada quando a jornada é iniciada.
BEGIN;

ALTER TABLE public.producao_ordens_producao
  ADD COLUMN IF NOT EXISTS membros_planejados_ids UUID[] NOT NULL DEFAULT ARRAY[]::UUID[];

CREATE OR REPLACE FUNCTION public.criar_ordem_producao_planejada_v1(
  p_processo_id UUID,
  p_tarefa_id UUID,
  p_quantidade_planejada NUMERIC,
  p_local_tipo TEXT,
  p_duracao_estimada_horas NUMERIC,
  p_equipe_prevista INTEGER,
  p_data_inicio_prevista DATE DEFAULT NULL,
  p_data_fim_prevista DATE DEFAULT NULL,
  p_responsavel_id UUID DEFAULT NULL,
  p_responsavel_nome TEXT DEFAULT NULL,
  p_instrucoes TEXT DEFAULT NULL,
  p_descricao TEXT DEFAULT NULL,
  p_prioridade TEXT DEFAULT 'normal',
  p_membros_planejados UUID[] DEFAULT ARRAY[]::UUID[]
)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_user UUID := auth.uid();
  v_nome TEXT;
  v_processo public.producao_processos%ROWTYPE;
  v_tarefa public.producao_tarefas%ROWTYPE;
  v_id UUID;
  v_status TEXT;
  v_membros UUID[] := COALESCE(p_membros_planejados, ARRAY[]::UUID[]);
BEGIN
  IF v_user IS NULL OR NOT public.usuario_tem_permissao_producao('processos') THEN
    RAISE EXCEPTION 'Sem permissão para emitir Ordens de Produção';
  END IF;

  IF cardinality(v_membros) <> cardinality(ARRAY(SELECT DISTINCT membro_id FROM unnest(v_membros) AS x(membro_id))) THEN
    RAISE EXCEPTION 'A equipe prevista possui funcionários repetidos';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM unnest(v_membros) AS x(membro_id)
    LEFT JOIN public.producao_membros m ON m.id = x.membro_id AND m.ativo = TRUE
    WHERE m.id IS NULL
  ) THEN
    RAISE EXCEPTION 'A equipe prevista contém funcionário inexistente ou inativo';
  END IF;

  IF cardinality(v_membros) > 0 AND p_equipe_prevista <> cardinality(v_membros) THEN
    RAISE EXCEPTION 'A quantidade da equipe deve corresponder aos funcionários selecionados';
  END IF;

  SELECT * INTO v_tarefa FROM public.producao_tarefas WHERE id = p_tarefa_id AND ativo = TRUE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Selecione uma atividade ativa para identificar a OP'; END IF;
  IF COALESCE(p_quantidade_planejada, 0) <= 0 THEN RAISE EXCEPTION 'A quantidade da OP deve ser maior que zero'; END IF;
  IF COALESCE(p_duracao_estimada_horas, 0) <= 0 THEN RAISE EXCEPTION 'Informe o tempo estimado de execução da OP em horas'; END IF;
  IF COALESCE(p_equipe_prevista, 0) <= 0 THEN RAISE EXCEPTION 'Informe uma equipe necessária de pelo menos 1 pessoa'; END IF;
  IF (p_data_inicio_prevista IS NULL) <> (p_data_fim_prevista IS NULL) THEN RAISE EXCEPTION 'Informe as duas datas da programação ou deixe ambas em branco'; END IF;
  IF p_data_inicio_prevista IS NOT NULL AND p_data_fim_prevista < p_data_inicio_prevista THEN RAISE EXCEPTION 'O prazo da OP não pode ser anterior ao início planejado'; END IF;
  IF p_local_tipo NOT IN ('Fábrica', 'Execução') THEN RAISE EXCEPTION 'Local operacional inválido'; END IF;
  IF p_prioridade NOT IN ('baixa', 'normal', 'alta', 'urgente') THEN RAISE EXCEPTION 'Prioridade inválida'; END IF;

  SELECT * INTO v_processo FROM public.producao_processos WHERE id = p_processo_id FOR SHARE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Etapa não encontrada'; END IF;
  IF v_processo.status IN ('finalizado', 'cancelado') THEN RAISE EXCEPTION 'Não é possível emitir OP para uma Etapa encerrada'; END IF;

  v_nome := public.nome_usuario_producao(v_user);
  v_status := CASE WHEN p_data_inicio_prevista IS NULL THEN 'rascunho' ELSE 'liberada' END;

  INSERT INTO public.producao_ordens_producao (
    processo_id, projeto_id, tarefa_id, tarefa_nome_snapshot, local_tipo, descricao, instrucoes,
    produto_entregavel, unidade_medida, quantidade_planejada, duracao_estimada_horas,
    data_inicio_prevista, data_fim_prevista, responsavel_id, responsavel_nome_snapshot,
    equipe_prevista, membros_planejados_ids, prioridade, status, criado_por_id, criado_por_nome_snapshot
  ) VALUES (
    v_processo.id, v_processo.projeto_id, v_tarefa.id, BTRIM(v_tarefa.nome), p_local_tipo,
    NULLIF(BTRIM(p_descricao), ''), NULLIF(BTRIM(p_instrucoes), ''), v_processo.produto_entregavel,
    v_processo.unidade_medida, p_quantidade_planejada, p_duracao_estimada_horas,
    p_data_inicio_prevista, p_data_fim_prevista, p_responsavel_id, NULLIF(BTRIM(p_responsavel_nome), ''),
    p_equipe_prevista, v_membros, p_prioridade, v_status, v_user, v_nome
  ) RETURNING id INTO v_id;

  INSERT INTO public.producao_ordem_eventos (
    ordem_producao_id, evento, novo_status, usuario_id, nome_usuario_snapshot, dados
  ) VALUES (
    v_id, 'op_planejada_v1', v_status, v_user, v_nome,
    jsonb_build_object(
      'tarefa_id', v_tarefa.id,
      'tarefa_nome_snapshot', BTRIM(v_tarefa.nome),
      'quantidade_planejada', p_quantidade_planejada,
      'duracao_estimada_horas', p_duracao_estimada_horas,
      'equipe_prevista', p_equipe_prevista,
      'membros_planejados_ids', to_jsonb(v_membros),
      'esforco_estimado_horas_homem', p_duracao_estimada_horas * p_equipe_prevista,
      'data_inicio_prevista', p_data_inicio_prevista,
      'data_fim_prevista', p_data_fim_prevista,
      'programada', p_data_inicio_prevista IS NOT NULL,
      'versao_rpc', 2
    )
  );

  RETURN v_id;
END;
$$;

REVOKE ALL ON FUNCTION public.criar_ordem_producao_planejada_v1(UUID, UUID, NUMERIC, TEXT, NUMERIC, INTEGER, DATE, DATE, UUID, TEXT, TEXT, TEXT, TEXT, UUID[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.criar_ordem_producao_planejada_v1(UUID, UUID, NUMERIC, TEXT, NUMERIC, INTEGER, DATE, DATE, UUID, TEXT, TEXT, TEXT, TEXT, UUID[]) TO authenticated, service_role;

COMMIT;
