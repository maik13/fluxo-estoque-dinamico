import { useCallback, useEffect, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import type {
  NovaOrdemProducao,
  ProducaoLocalTipo,
  ProducaoOrdemProducao,
  ProducaoOrdemStatus,
  ProducaoPrioridade,
} from '@/types/producao';
import { formatarErroSupabase } from '@/utils/supabaseError';

const EVENTO_ORDENS_ALTERADAS = 'producao:ordens-alteradas';

const erro = (value: unknown, fallback: string) =>
  new Error(formatarErroSupabase(value, fallback));

const erroRpcEmissao = (value: unknown) => {
  const mensagem = formatarErroSupabase(
    value,
    'Não foi possível emitir a Ordem de Produção.',
  );

  if (
    /criar_ordem_producao_sem_limite_v3|schema cache|could not find the function/i.test(
      mensagem,
    )
  ) {
    return new Error(
      'A atualização do banco para emissão de múltiplas OPs ainda não foi aplicada neste ambiente. Execute a migration 20260910160500_op_atividade_nome_v1.sql no Supabase conectado ao sistema.',
    );
  }

  return new Error(mensagem);
};

const erroRpcEdicao = (value: unknown) => {
  const mensagem = formatarErroSupabase(
    value,
    'Não foi possível editar a Ordem de Produção.',
  );

  if (
    /editar_ordem_producao_planejamento_v1|schema cache|could not find the function/i.test(
      mensagem,
    )
  ) {
    return new Error(
      'A atualização do banco para planejamento e programação de OP ainda não foi aplicada neste ambiente.',
    );
  }

  return new Error(mensagem);
};

export interface DadosEdicaoOrdemProducao {
  ordem_producao_id: string;
  quantidade_planejada: number;
  data_inicio_prevista?: string | null;
  data_fim_prevista?: string | null;
  duracao_estimada_horas: number;
  local_tipo: ProducaoLocalTipo;
  responsavel_id?: string | null;
  responsavel_nome?: string | null;
  equipe_prevista: number;
  instrucoes?: string | null;
  descricao?: string | null;
  prioridade: ProducaoPrioridade;
  justificativa?: string | null;
  tarefa_id?: string | null;
}

export const editarOrdemProducao = async (
  dados: DadosEdicaoOrdemProducao,
) => {
  const { error } = await (supabase.rpc as any)('editar_ordem_producao_planejamento_v1', {
    p_ordem_producao_id: dados.ordem_producao_id,
    p_quantidade_planejada: dados.quantidade_planejada,
    p_local_tipo: dados.local_tipo,
    p_duracao_estimada_horas: dados.duracao_estimada_horas,
    p_equipe_prevista: dados.equipe_prevista,
    p_data_inicio_prevista: dados.data_inicio_prevista ?? null,
    p_data_fim_prevista: dados.data_fim_prevista ?? null,
    p_responsavel_id: dados.responsavel_id ?? null,
    p_responsavel_nome: dados.responsavel_nome ?? null,
    p_instrucoes: dados.instrucoes ?? null,
    p_descricao: dados.descricao ?? null,
    p_prioridade: dados.prioridade,
    p_justificativa: dados.justificativa ?? null,
    p_tarefa_id: dados.tarefa_id ?? null,
  });

  if (error) throw erroRpcEdicao(error);
};

export const regularizarEstimativaEsforcoOrdemProducao = async (
  ordemProducaoId: string,
  duracaoEstimadaHoras: number,
  equipePrevista: number,
) => {
  const { error } = await (supabase.rpc as any)(
    'regularizar_estimativa_esforco_op_v1',
    {
      p_ordem_producao_id: ordemProducaoId,
      p_duracao_estimada_horas: duracaoEstimadaHoras,
      p_equipe_prevista: equipePrevista,
    },
  );

  if (error) {
    throw erro(
      error,
      'Não foi possível regularizar a estimativa de esforço desta OP.',
    );
  }
};

export const renomearOrdemProducao = async (
  ordemProducaoId: string,
  novoNome: string,
) => {
  const { error } = await (supabase.rpc as any)('renomear_ordem_producao_v1', {
    p_ordem_producao_id: ordemProducaoId,
    p_novo_nome: novoNome,
  });

  if (error) {
    throw erro(error, 'Não foi possível alterar o nome desta OP.');
  }

  notificarOrdensProducaoAlteradas();
};

export const notificarOrdensProducaoAlteradas = () => {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(EVENTO_ORDENS_ALTERADAS));
  }
};

export const formatarNumeroOrdemProducao = (numero: number | null | undefined) =>
  numero ? `OP ${String(numero).padStart(6, '0')}` : 'OP sem número';

// A classificação "OP de pintura" segue somente o nome da OP (campo renomeável):
// renomear a OP é a forma de ligar/desligar o comportamento de pintura.
// A descrição preserva o histórico da tarefa de origem e não participa da regra.
export const ordemProducaoEDePintura = (ordem: {
  tarefa_nome_snapshot?: string | null;
  descricao?: string | null;
} | null | undefined) =>
  /pintura/i.test(ordem?.tarefa_nome_snapshot ?? '');

export const formatarIdentificacaoOrdemProducao = (ordem: {
  numero: number | null | undefined;
  tarefa_nome_snapshot?: string | null;
  descricao?: string | null;
} | null | undefined) => {
  const numero = formatarNumeroOrdemProducao(ordem?.numero);
  const atividade = ordem?.tarefa_nome_snapshot?.trim();
  const descricao = ordem?.descricao?.trim();

  if (atividade && descricao) {
    const atividadeNormalizada = atividade.toLocaleLowerCase('pt-BR');
    const descricaoNormalizada = descricao.toLocaleLowerCase('pt-BR');
    void atividadeNormalizada;
    void descricaoNormalizada;
    // O nome da OP (renomeável) é o título; a descrição não deve parecer parte do nome.
    return `${numero} — ${atividade}`;
  }

  const identificacao = atividade || descricao;
  const base = identificacao ? `${numero} — ${identificacao}` : numero;
  const destino = (ordem as { project_group_nome?: string | null } | null | undefined)?.project_group_nome?.trim();
  return destino ? `${base} · Destino: ${destino}` : base;
};

export const useOrdensProducao = () => {
  const [ordens, setOrdens] = useState<ProducaoOrdemProducao[]>([]);
  const [loading, setLoading] = useState(false);

  const listarOrdens = useCallback(async (
    processoId?: string | null,
    status?: ProducaoOrdemStatus | null,
  ) => {
    setLoading(true);
    try {
      const [
        { data, error },
        { data: pendentes, error: pendentesError },
        { data: estimativas, error: estimativasError },
      ] = await Promise.all([
        (supabase.rpc as any)('listar_ordens_producao_v2', {
          p_processo_id: processoId ?? null,
          p_status: status ?? null,
        }),
        (supabase.rpc as any)('listar_ops_pintura_pendentes_v1'),
        (supabase.rpc as any)('listar_estimativas_ops_v1'),
      ]);

      if (error) throw erro(error, 'Não foi possível carregar as Ordens de Produção.');
      if (pendentesError) {
        throw erro(
          pendentesError,
          'Não foi possível verificar as pendências de consumo de tinta.',
        );
      }
      if (estimativasError) {
        throw erro(
          estimativasError,
          'Não foi possível carregar as estimativas de esforço das OPs.',
        );
      }

      const ordensBase = (data ?? []) as ProducaoOrdemProducao[];
      const idsOrdens = ordensBase.map((ordem) => ordem.id);
      const { data: destinosRaw, error: destinosError } = idsOrdens.length > 0
        ? await (supabase.from as any)('producao_ordens_producao')
            .select('id,project_group_id,membros_planejados_ids')
            .in('id', idsOrdens)
        : { data: [], error: null };

      if (destinosError) {
        console.warn('Não foi possível carregar os destinos das OPs:', destinosError);
      }

      const groupIds = Array.from(new Set(
        ((destinosRaw ?? []) as Array<{ id: string; project_group_id: string | null; membros_planejados_ids: string[] | null }>)
          .map((item) => item.project_group_id)
          .filter((id): id is string => Boolean(id)),
      ));

      const { data: gruposRaw, error: gruposError } = groupIds.length > 0
        ? await supabase.from('project_groups').select('id,nome').in('id', groupIds)
        : { data: [], error: null };

      if (gruposError) {
        console.warn('Não foi possível carregar os nomes dos destinos das OPs:', gruposError);
      }

      const gruposPorId = new Map(
        ((gruposRaw ?? []) as Array<{ id: string; nome: string }>).map((grupo) => [grupo.id, grupo.nome.trim()]),
      );
      const destinoPorOp = new Map(
        ((destinosRaw ?? []) as Array<{ id: string; project_group_id: string | null; membros_planejados_ids: string[] | null }>).map((item) => [
          item.id,
          {
            project_group_id: item.project_group_id,
            project_group_nome: item.project_group_id ? gruposPorId.get(item.project_group_id) ?? null : null,
            membros_planejados_ids: item.membros_planejados_ids ?? [],
          },
        ]),
      );

      const idsPendentes = new Set(
        (pendentes ?? []).map(
          (item: { ordem_producao_id: string }) => item.ordem_producao_id,
        ),
      );

      const estimativasPorOp = new Map<string, {
        ordem_producao_id: string;
        duracao_estimada_horas: number | null;
        esforco_estimado_horas_homem: number | null;
      }>(
        (estimativas ?? []).map(
          (item: {
            ordem_producao_id: string;
            duracao_estimada_horas: number | null;
            esforco_estimado_horas_homem: number | null;
          }): [string, {
            ordem_producao_id: string;
            duracao_estimada_horas: number | null;
            esforco_estimado_horas_homem: number | null;
          }] => [item.ordem_producao_id, item],
        ),
      );

      const resultado = ordensBase.map((ordem) => {
        const estimativa = estimativasPorOp.get(ordem.id);
        const destino = destinoPorOp.get(ordem.id);
        return {
          ...ordem,
          project_group_id: destino?.project_group_id ?? null,
          project_group_nome: destino?.project_group_nome ?? null,
          membros_planejados_ids: destino?.membros_planejados_ids ?? [],
          duracao_estimada_horas: estimativa?.duracao_estimada_horas ?? null,
          esforco_estimado_horas_homem:
            estimativa?.esforco_estimado_horas_homem ?? null,
          pendencia_consumo_tinta: idsPendentes.has(ordem.id),
        };
      });

      setOrdens(resultado);
      return resultado;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;

    const recarregar = () => {
      void listarOrdens().catch((error) => {
        console.error('Não foi possível recarregar as Ordens de Produção.', error);
      });
    };

    window.addEventListener(EVENTO_ORDENS_ALTERADAS, recarregar);
    return () => window.removeEventListener(EVENTO_ORDENS_ALTERADAS, recarregar);
  }, [listarOrdens]);

  const criarOrdem = useCallback(async (dados: NovaOrdemProducao) => {
    const { data: id, error } = await (supabase.rpc as any)(
      'criar_ordem_producao_planejada_v1',
      {
        p_processo_id: dados.processo_id,
        p_tarefa_id: dados.tarefa_id,
        p_quantidade_planejada: dados.quantidade_planejada,
        p_local_tipo: dados.local_tipo,
        p_duracao_estimada_horas: dados.duracao_estimada_horas,
        p_equipe_prevista: dados.equipe_prevista,
        p_data_inicio_prevista: dados.data_inicio_prevista ?? null,
        p_data_fim_prevista: dados.data_fim_prevista ?? null,
        p_responsavel_id: dados.responsavel_id ?? null,
        p_responsavel_nome: dados.responsavel_nome ?? null,
        p_membros_planejados: [...new Set(dados.membros_planejados_ids ?? [])],
        p_instrucoes: dados.instrucoes ?? null,
        p_descricao: dados.descricao ?? null,
        p_prioridade: dados.prioridade ?? 'normal',
      },
    );
    if (error) throw erroRpcEmissao(error);
    const atualizadas = await listarOrdens();
    const ordem = atualizadas.find((item) => item.id === id);
    if (!ordem) throw new Error('A OP foi emitida, mas não pôde ser recarregada.');
    return ordem;
  }, [listarOrdens]);

  const transicaoOrdem = useCallback(async (
    id: string,
    acao: 'iniciar' | 'concluir' | 'cancelar' | 'reabrir',
    justificativa?: string | null,
  ) => {
    const { error } = await (supabase.rpc as any)('transicao_ordem_producao', {
      p_ordem_producao_id: id,
      p_acao: acao,
      p_justificativa: justificativa ?? null,
    });
    if (error) throw erro(error, `Não foi possível ${acao} a Ordem de Produção.`);
    await listarOrdens();
  }, [listarOrdens]);

  return {
    ordens,
    loading,
    listarOrdens,
    criarOrdem,
    transicaoOrdem,
  };
};
