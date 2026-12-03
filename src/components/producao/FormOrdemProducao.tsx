import { FormEvent, useEffect, useMemo, useState } from 'react';
import { ClipboardList, Loader2, Plus, Users } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { SearchableSelect } from '@/components/ui/searchable-select';
import { Textarea } from '@/components/ui/textarea';
import { CampoDescricaoComVoz } from './CampoDescricaoComVoz';
import { supabase } from '@/integrations/supabase/client';
import type {
  NovaOrdemProducao,
  ProducaoLocalTipo,
  ProducaoMembro,
  ProducaoOrdemProducao,
  ProducaoPrioridade,
  ProducaoProcesso,
  ProducaoTarefa,
} from '@/types/producao';

type ParametroPadrao = {
  id: string;
  tipologia: string;
  detalhamento: string | null;
  tempo_unitario_horas: number | null;
  tempo_unitario_texto: string | null;
  ritmo_padrao: string | null;
  complexidade: string | null;
  gargalos_criticos: string | null;
};

interface Props {
  processo: ProducaoProcesso;
  processosDisponiveis?: ProducaoProcesso[];
  ordens: ProducaoOrdemProducao[];
  tarefas: ProducaoTarefa[];
  onEmitir: (dados: NovaOrdemProducao) => Promise<unknown>;
}

const numero = (value: string) => Number(value.replace(',', '.'));

const formatarQuantidade = (value: number) =>
  new Intl.NumberFormat('pt-BR', {
    maximumFractionDigits: 4,
  }).format(value);

export const FormOrdemProducao = ({
  processo,
  processosDisponiveis,
  ordens,
  tarefas,
  onEmitir,
}: Props) => {
  const processosDaEtapa = useMemo(() => {
    const candidatos = processosDisponiveis?.length ? processosDisponiveis : [processo];
    return candidatos.some((item) => item.id === processo.id)
      ? candidatos
      : [processo, ...candidatos];
  }, [processo, processosDisponiveis]);
  const [processoId, setProcessoId] = useState(processo.id);
  const processoAtual = useMemo(
    () => processosDaEtapa.find((item) => item.id === processoId) ?? processo,
    [processo, processoId, processosDaEtapa],
  );
  const [aberto, setAberto] = useState(false);
  const [quantidade, setQuantidade] = useState('');
  const [tarefaId, setTarefaId] = useState('');
  const [duracaoHoras, setDuracaoHoras] = useState('');
  const [inicio, setInicio] = useState('');
  const [fim, setFim] = useState('');
  const [localTipo, setLocalTipo] =
    useState<ProducaoLocalTipo>('Fábrica');
  const [responsavel, setResponsavel] = useState(
    processoAtual.responsavel_nome_snapshot ?? '',
  );
  const [equipe, setEquipe] = useState(
    processoAtual.pessoas_necessarias == null
      ? ''
      : String(processoAtual.pessoas_necessarias),
  );
  const [membros, setMembros] = useState<ProducaoMembro[]>([]);
  const [membrosPlanejadosIds, setMembrosPlanejadosIds] = useState<string[]>([]);
  const [prioridade, setPrioridade] =
    useState<ProducaoPrioridade>(processoAtual.prioridade);
  const [descricao, setDescricao] = useState('');
  const [instrucoes, setInstrucoes] = useState('');
  const [salvando, setSalvando] = useState(false);
  const [parametrosPadrao, setParametrosPadrao] = useState<ParametroPadrao[]>([]);
  const [parametroPadraoId, setParametroPadraoId] = useState('');

  useEffect(() => {
    if (!aberto) return;
    void (async () => {
      const [parametrosResult, membrosResult] = await Promise.all([
        (supabase as any)
          .from('producao_parametros_padrao')
          .select('id,tipologia,detalhamento,tempo_unitario_horas,tempo_unitario_texto,ritmo_padrao,complexidade,gargalos_criticos')
          .eq('ativo', true)
          .order('fonte_linha'),
        supabase.from('producao_membros').select('*').eq('ativo', true).order('nome'),
      ]);
      if (!parametrosResult.error) setParametrosPadrao((parametrosResult.data ?? []) as ParametroPadrao[]);
      if (!membrosResult.error) setMembros((membrosResult.data ?? []) as unknown as ProducaoMembro[]);
    })();
  }, [aberto]);

  const parametroSelecionado = useMemo(
    () => parametrosPadrao.find((item) => item.id === parametroPadraoId) ?? null,
    [parametroPadraoId, parametrosPadrao],
  );

  const aplicarDuracaoSugerida = () => {
    if (!parametroSelecionado?.tempo_unitario_horas) {
      toast.error('Este parâmetro não possui duração numérica cadastrada.');
      return;
    }
    const qtd = numero(quantidade || '1');
    const fator = Number.isFinite(qtd) && qtd > 0 ? qtd : 1;
    setDuracaoHoras(String(Number(parametroSelecionado.tempo_unitario_horas) * fator));
    toast.success('Duração sugerida aplicada. Você ainda pode editar o valor antes de criar a OP.');
  };

  const ordensDaEtapa = useMemo(
    () => ordens.filter((ordem) => ordem.processo_id === processoAtual.id),
    [ordens, processoAtual.id],
  );

  const resumo = useMemo(() => {
    const abertas = ordensDaEtapa.filter((ordem) =>
      ['rascunho', 'liberada', 'em_execucao'].includes(ordem.status),
    );
    const concluidas = ordensDaEtapa.filter(
      (ordem) => ordem.status === 'concluida',
    );
    const canceladas = ordensDaEtapa.filter(
      (ordem) => ordem.status === 'cancelada',
    );
    const naoCanceladas = ordensDaEtapa.filter(
      (ordem) => ordem.status !== 'cancelada',
    );
    const planejadoNaoCancelado = naoCanceladas.reduce(
      (soma, ordem) => soma + Number(ordem.quantidade_planejada || 0),
      0,
    );
    const confirmado = ordensDaEtapa.reduce(
      (soma, ordem) => soma + Number(ordem.quantidade_realizada || 0),
      0,
    );
    const meta = Number(processoAtual.quantidade_planejada || 0);

    return {
      abertas: abertas.length,
      concluidas: concluidas.length,
      canceladas: canceladas.length,
      planejadoNaoCancelado,
      confirmado,
      saldoMeta: meta > 0 ? Math.max(meta - confirmado, 0) : null,
      excedenteMeta: meta > 0 ? Math.max(confirmado - meta, 0) : 0,
    };
  }, [ordensDaEtapa, processoAtual.quantidade_planejada]);

  const abrir = (open: boolean) => {
    setAberto(open);
    if (!open) return;
    setQuantidade('');
    setTarefaId('');
    setDuracaoHoras('');
    setInicio('');
    setFim('');
    setParametroPadraoId('');
    setProcessoId(processo.id);
    setResponsavel(processo.responsavel_nome_snapshot ?? '');
    setEquipe(processo.pessoas_necessarias == null ? '' : String(processo.pessoas_necessarias));
    setMembrosPlanejadosIds([]);
    setPrioridade(processo.prioridade);
  };

  const alternarMembroPlanejado = (membroId: string, checked: boolean) => {
    const proximos = checked
      ? [...new Set([...membrosPlanejadosIds, membroId])]
      : membrosPlanejadosIds.filter((id) => id !== membroId);
    setMembrosPlanejadosIds(proximos);
    // Enquanto houver seleção nominal, o total da OP acompanha a equipe escolhida.
    // Ao limpar a seleção, preservamos o campo para permitir planejamento apenas por quantidade.
    if (proximos.length > 0) setEquipe(String(proximos.length));
  };

  const emitir = async (event: FormEvent) => {
    event.preventDefault();
    const quantidadeNormalizada = numero(quantidade);
    if (!tarefaId) {
      toast.error('Selecione a atividade que dará nome à OP.');
      return;
    }
    const equipeNormalizada = membrosPlanejadosIds.length || (equipe.trim() ? Number(equipe) : null);
    const duracaoNormalizada = numero(duracaoHoras);

    if (!Number.isFinite(quantidadeNormalizada) || quantidadeNormalizada <= 0) {
      toast.error('Informe uma quantidade maior que zero.');
      return;
    }
    if (!Number.isFinite(duracaoNormalizada) || duracaoNormalizada <= 0) {
      toast.error('Informe o tempo estimado de execução da OP em horas.');
      return;
    }
    if ((inicio && !fim) || (!inicio && fim) || (inicio && fim && fim < inicio)) {
      toast.error('Informe as duas datas da programação ou deixe ambas em branco.');
      return;
    }
    if (
      equipeNormalizada === null ||
      !Number.isInteger(equipeNormalizada) ||
      equipeNormalizada <= 0
    ) {
      toast.error('Informe uma equipe necessária de pelo menos 1 pessoa.');
      return;
    }

    setSalvando(true);
    try {
      await onEmitir({
        processo_id: processoAtual.id,
        tarefa_id: tarefaId,
        quantidade_planejada: quantidadeNormalizada,
        duracao_estimada_horas: duracaoNormalizada,
        data_inicio_prevista: inicio || null,
        data_fim_prevista: fim || null,
        local_tipo: localTipo,
        responsavel_nome: responsavel.trim() || null,
        membros_planejados_ids: membrosPlanejadosIds,
        equipe_prevista: equipeNormalizada,
        descricao: descricao.trim() || null,
        instrucoes: instrucoes.trim() || null,
        prioridade,
      });
      toast.success(
        inicio
          ? 'OP criada e programada. Ela já pode entrar no fluxo de execução.'
          : 'OP criada como “A programar”. Defina as datas quando organizar o calendário da produção.',
      );
      setAberto(false);
      setQuantidade('');
      setTarefaId('');
      setDuracaoHoras('');
      setDescricao('');
      setInstrucoes('');
      setMembrosPlanejadosIds([]);
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : 'Não foi possível emitir a OP.',
      );
    } finally {
      setSalvando(false);
    }
  };

  const unidade = processoAtual.unidade_medida ?? '';

  return (
    <Dialog open={aberto} onOpenChange={abrir}>
      <DialogTrigger asChild>
        <Button
          size="sm"
          variant="outline"
          title="Criar uma nova Ordem de Produção nesta Etapa"
        >
          <ClipboardList className="mr-2 h-4 w-4" />
          Emitir nova OP
        </Button>
      </DialogTrigger>

      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Emitir nova Ordem de Produção</DialogTitle>
          <DialogDescription>
            A OP será criada dentro da Etapa {processoAtual.codigo} · {processoAtual.nome}.
            Enquanto a Etapa não estiver finalizada ou cancelada, você poderá
            emitir quantas OPs forem necessárias.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={emitir} className="space-y-5">
          <div className="space-y-4 rounded-lg border bg-muted/20 p-4 text-sm">
            {processosDaEtapa.length > 1 && (
              <div className="space-y-2">
                <Label>Peça desta etapa</Label>
                <Select
                  value={processoId}
                  onValueChange={(id) => {
                    const selecionado = processosDaEtapa.find((item) => item.id === id);
                    if (!selecionado) return;
                    setProcessoId(id);
                    setResponsavel(selecionado.responsavel_nome_snapshot ?? '');
                    setEquipe(
                      selecionado.pessoas_necessarias == null
                        ? ''
                        : String(selecionado.pessoas_necessarias),
                    );
                    setPrioridade(selecionado.prioridade);
                  }}
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {processosDaEtapa.map((item) => (
                      <SelectItem key={item.id} value={item.id}>
                        {item.projeto?.nome ?? item.codigo} · {item.codigo}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            <div>
              <p>
                <strong>Projeto:</strong> {processoAtual.projeto?.nome ?? '—'}
              </p>
              <p>
                <strong>Etapa:</strong> {processoAtual.codigo} · {processoAtual.nome}
              </p>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-md border bg-background/40 p-3">
                <p className="text-xs text-muted-foreground">Meta da Etapa</p>
                <p className="font-semibold">
                  {processoAtual.quantidade_planejada == null
                    ? 'Não informada'
                    : `${formatarQuantidade(Number(processoAtual.quantidade_planejada))} ${unidade}`}
                </p>
              </div>
              <div className="rounded-md border bg-background/40 p-3">
                <p className="text-xs text-muted-foreground">Produção confirmada</p>
                <p className="font-semibold text-emerald-500">
                  {formatarQuantidade(resumo.confirmado)} {unidade}
                </p>
              </div>
              <div className="rounded-md border bg-background/40 p-3">
                <p className="text-xs text-muted-foreground">
                  {resumo.excedenteMeta > 0 ? 'Excedente da meta' : 'Saldo da meta'}
                </p>
                <p className="font-semibold">
                  {resumo.excedenteMeta > 0
                    ? formatarQuantidade(resumo.excedenteMeta)
                    : resumo.saldoMeta == null
                      ? 'Não calculado'
                      : formatarQuantidade(resumo.saldoMeta)}{' '}
                  {unidade}
                </p>
              </div>
            </div>

            <div className="grid gap-2 text-xs sm:grid-cols-2">
              <p><strong>OPs abertas:</strong> {resumo.abertas}</p>
              <p><strong>OPs concluídas:</strong> {resumo.concluidas}</p>
              <p><strong>OPs canceladas:</strong> {resumo.canceladas}</p>
              <p>
                <strong>Planejado em OPs não canceladas:</strong>{' '}
                {formatarQuantidade(resumo.planejadoNaoCancelado)} {unidade}
              </p>
            </div>

            <p className="text-xs text-muted-foreground">
              Produção confirmada soma somente apontamentos com status
              “Conferido”. Apontamentos cancelados permanecem no Histórico para
              auditoria, mas não entram no realizado nem no saldo da meta. A
              quantidade planejada nas OPs é uma previsão e não representa
              produção executada.
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2 sm:col-span-2">
              <Label>Atividade / nome da OP *</Label>
              <SearchableSelect
                value={tarefaId}
                onValueChange={setTarefaId}
                placeholder="Selecione a atividade que identificará esta OP"
                searchPlaceholder="Buscar atividade..."
                options={tarefas.filter((tarefa) => tarefa.ativo).map((tarefa) => ({ value: tarefa.id, label: tarefa.nome }))}
              />
              <p className="text-xs text-muted-foreground">
                O número continuará sendo gerado automaticamente. Esta atividade ficará gravada como o nome da OP.
              </p>
            </div>
            <div className="space-y-2">
              <Label>Quantidade desta OP *</Label>
              <Input
                value={quantidade}
                onChange={(event) => setQuantidade(event.target.value)}
                inputMode="decimal"
                placeholder="Informe a quantidade deste lote"
                required
              />
            </div>
            <div className="space-y-2">
              <Label>Local operacional *</Label>
              <Select
                value={localTipo}
                onValueChange={(value) =>
                  setLocalTipo(value as ProducaoLocalTipo)
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Fábrica">Fábrica</SelectItem>
                  <SelectItem value="Execução">Execução</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2 sm:col-span-2 rounded-lg border bg-muted/20 p-3">
              <Label>Parâmetro padrão de fabricação — opcional</Label>
              <div className="mt-2 grid gap-2 sm:grid-cols-[1fr_auto]">
                <SearchableSelect
                  value={parametroPadraoId}
                  onValueChange={setParametroPadraoId}
                  placeholder="Consultar parâmetro padrão"
                  searchPlaceholder="Buscar parâmetro..."
                  options={parametrosPadrao.map((item) => ({ value: item.id, label: item.tipologia }))}
                />
                <Button type="button" variant="outline" onClick={aplicarDuracaoSugerida} disabled={!parametroSelecionado}>
                  Aplicar duração sugerida
                </Button>
              </div>
              {parametroSelecionado && (
                <div className="mt-2 grid gap-1 text-xs text-muted-foreground sm:grid-cols-2">
                  <p><strong>Tempo base:</strong> {parametroSelecionado.tempo_unitario_texto ?? '—'}</p>
                  <p><strong>Ritmo:</strong> {parametroSelecionado.ritmo_padrao ?? '—'}</p>
                  <p><strong>Complexidade:</strong> {parametroSelecionado.complexidade ?? '—'}</p>
                  <p><strong>Gargalo:</strong> {parametroSelecionado.gargalos_criticos ?? '—'}</p>
                  {parametroSelecionado.detalhamento && <p className="sm:col-span-2"><strong>Referência:</strong> {parametroSelecionado.detalhamento}</p>}
                </div>
              )}
              <p className="mt-2 text-xs text-muted-foreground">
                O parâmetro é apenas uma sugestão. A aplicação depende de ação explícita e o valor continua editável.
              </p>
            </div>
            <div className="space-y-2">
              <Label>Tempo estimado de execução (horas) *</Label>
              <Input
                value={duracaoHoras}
                onChange={(event) => setDuracaoHoras(event.target.value)}
                inputMode="decimal"
                placeholder="Ex.: 16"
                required
              />
              <p className="text-xs text-muted-foreground">
                Tempo de relógio previsto para executar esta OP.
              </p>
            </div>
            <div className="space-y-2">
              <Label>Quantidade de pessoas na equipe *</Label>
              <Input
                type="number"
                min="1"
                step="1"
                value={equipe}
                onChange={(event) => setEquipe(event.target.value)}
                required
              />
              <p className="text-xs text-muted-foreground">
                {membrosPlanejadosIds.length > 0
                  ? `${membrosPlanejadosIds.length} funcionário(s) selecionado(s) abaixo; este total será usado na OP.`
                  : 'O sistema usará tempo × equipe para ponderar o progresso do projeto.'}
              </p>
            </div>
            <div className="space-y-3 sm:col-span-2 rounded-lg border bg-muted/20 p-3">
              <div>
                <Label className="flex items-center gap-2"><Users className="h-4 w-4" />Funcionários previstos nesta OP</Label>
                <p className="mt-1 text-xs text-muted-foreground">
                  Opcional: selecione a equipe que fará esta produção. Ela ficará pré-selecionada ao iniciar a OP, podendo ser ajustada naquele momento.
                </p>
              </div>
              <div className="grid max-h-48 gap-2 overflow-y-auto sm:grid-cols-2">
                {membros.map((membro) => {
                  const marcado = membrosPlanejadosIds.includes(membro.id);
                  return (
                    <label key={membro.id} className="flex cursor-pointer items-start gap-2 rounded-md border bg-background/60 p-2 text-sm hover:bg-muted/30">
                      <Checkbox
                        checked={marcado}
                        onCheckedChange={(checked) => alternarMembroPlanejado(membro.id, checked === true)}
                      />
                      <span><span className="font-medium">{membro.nome}</span>{membro.funcao && <span className="block text-xs text-muted-foreground">{membro.funcao}</span>}</span>
                    </label>
                  );
                })}
              </div>
              {membros.length === 0 && <p className="text-xs text-muted-foreground">Nenhum funcionário ativo está cadastrado na equipe de Produção.</p>}
            </div>
            <div className="space-y-2 sm:col-span-2 rounded-lg border bg-muted/20 p-3">
              <p className="text-sm font-medium">Programação da OP — opcional agora</p>
              <p className="text-xs text-muted-foreground">
                Você pode criar todas as OPs primeiro e informar as datas depois. Sem datas, a OP ficará como “A programar”.
              </p>
            </div>
            <div className="space-y-2">
              <Label>Início planejado</Label>
              <Input
                type="date"
                value={inicio}
                onChange={(event) => setInicio(event.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label>Prazo da OP</Label>
              <Input
                type="date"
                value={fim}
                onChange={(event) => setFim(event.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label>Responsável</Label>
              <Input
                value={responsavel}
                onChange={(event) => setResponsavel(event.target.value)}
              />
            </div>

            <div className="space-y-2 sm:col-span-2">
              <Label>Prioridade</Label>
              <Select
                value={prioridade}
                onValueChange={(value) =>
                  setPrioridade(value as ProducaoPrioridade)
                }
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="baixa">Baixa</SelectItem>
                  <SelectItem value="normal">Normal</SelectItem>
                  <SelectItem value="alta">Alta</SelectItem>
                  <SelectItem value="urgente">Urgente</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-2">
            <Label>Descrição</Label>
            <CampoDescricaoComVoz
              value={descricao}
              onChange={setDescricao}
              placeholder="Descreva de forma objetiva o que deve ser executado nesta OP."
              rows={4}
            />
          </div>

          <div className="space-y-2">
            <Label>Instruções para execução</Label>
            <Textarea
              value={instrucoes}
              onChange={(event) => setInstrucoes(event.target.value)}
              placeholder="Medidas, critérios, acabamento e demais orientações."
              rows={4}
            />
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setAberto(false)}
              disabled={salvando}
            >
              Voltar
            </Button>
            <Button type="submit" disabled={salvando}>
              {salvando ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <Plus className="mr-2 h-4 w-4" />
              )}
              Criar OP
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
