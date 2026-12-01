import { useCallback, useEffect, useMemo, useState } from 'react';
import { Bell, BellRing, ClipboardList, FileText, Mail, ReceiptText } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { ScrollArea } from '@/components/ui/scroll-area';

type ResumoAlertaBoletos = {
  alertas_ativos: boolean;
  dias_alerta: number;
  quantidade: number;
  valor_total: number;
};

type CentralNotificacoesProps = {
  mostrarBoletos: boolean;
  solicitacoesMaterial: number;
  solicitacoesCotacao: number;
  mensagensNaoLidas: number;
  onQuantidadeBoletosChange: (quantidade: number) => void;
  onAbrirBoletos: () => void;
  onAbrirSolicitacoes: () => void;
  onAbrirCotacoes: () => void;
  onAbrirMensagens: () => void;
};

type Notificacao = {
  id: string;
  quantidade: number;
  titulo: string;
  descricao: string;
  icone: typeof Bell;
  cor: string;
  acao: () => void;
};

const db = supabase as any;
const dinheiro = (valor: number) => Number(valor).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export const CentralNotificacoes = ({
  mostrarBoletos,
  solicitacoesMaterial,
  solicitacoesCotacao,
  mensagensNaoLidas,
  onQuantidadeBoletosChange,
  onAbrirBoletos,
  onAbrirSolicitacoes,
  onAbrirCotacoes,
  onAbrirMensagens,
}: CentralNotificacoesProps) => {
  const [resumoBoletos, setResumoBoletos] = useState<ResumoAlertaBoletos | null>(null);
  const [aberta, setAberta] = useState(false);

  const carregarResumoBoletos = useCallback(async () => {
    if (!mostrarBoletos) {
      setResumoBoletos(null);
      onQuantidadeBoletosChange(0);
      return;
    }

    try {
      const { data, error } = await db.rpc('boletos_alerta_resumo');
      if (error) {
        console.error('Não foi possível carregar alertas de boletos:', error.message);
        return;
      }

      const item = Array.isArray(data) ? data[0] : data;
      const proximoResumo = item ? item as ResumoAlertaBoletos : null;
      setResumoBoletos(proximoResumo);
      onQuantidadeBoletosChange(
        proximoResumo?.alertas_ativos ? Math.max(0, Number(proximoResumo.quantidade) || 0) : 0,
      );
    } catch (error) {
      console.error('Não foi possível carregar alertas de boletos:', error);
    }
  }, [mostrarBoletos, onQuantidadeBoletosChange]);

  useEffect(() => {
    void carregarResumoBoletos();
    const timer = window.setInterval(() => void carregarResumoBoletos(), 60_000);
    return () => window.clearInterval(timer);
  }, [carregarResumoBoletos]);

  const notificacoes = useMemo<Notificacao[]>(() => {
    const lista: Notificacao[] = [];
    const quantidadeBoletos = resumoBoletos?.alertas_ativos ? Number(resumoBoletos.quantidade) : 0;

    if (quantidadeBoletos > 0 && resumoBoletos) {
      lista.push({
        id: 'boletos',
        quantidade: quantidadeBoletos,
        titulo: quantidadeBoletos === 1 ? 'Boleto próximo do vencimento' : 'Boletos próximos do vencimento',
        descricao: `Vencem em até ${resumoBoletos.dias_alerta} dias · ${dinheiro(resumoBoletos.valor_total)} no total`,
        icone: ReceiptText,
        cor: 'text-amber-300 bg-amber-500/10 border-amber-500/25',
        acao: onAbrirBoletos,
      });
    }

    if (solicitacoesMaterial > 0) {
      lista.push({
        id: 'solicitacoes-material',
        quantidade: solicitacoesMaterial,
        titulo: solicitacoesMaterial === 1 ? 'Solicitação de material pendente' : 'Solicitações de material pendentes',
        descricao: 'Aguardam atendimento no Menu Principal',
        icone: ClipboardList,
        cor: 'text-sky-300 bg-sky-500/10 border-sky-500/25',
        acao: onAbrirSolicitacoes,
      });
    }

    if (solicitacoesCotacao > 0) {
      lista.push({
        id: 'cotacoes',
        quantidade: solicitacoesCotacao,
        titulo: solicitacoesCotacao === 1 ? 'Cotação pendente' : 'Cotações pendentes',
        descricao: 'Aguardam análise na Central de Cotações',
        icone: FileText,
        cor: 'text-violet-300 bg-violet-500/10 border-violet-500/25',
        acao: onAbrirCotacoes,
      });
    }

    if (mensagensNaoLidas > 0) {
      lista.push({
        id: 'mensagens',
        quantidade: mensagensNaoLidas,
        titulo: mensagensNaoLidas === 1 ? 'Mensagem não lida' : 'Mensagens não lidas',
        descricao: 'Há conversas aguardando sua leitura',
        icone: Mail,
        cor: 'text-emerald-300 bg-emerald-500/10 border-emerald-500/25',
        acao: onAbrirMensagens,
      });
    }

    return lista;
  }, [mensagensNaoLidas, onAbrirBoletos, onAbrirCotacoes, onAbrirMensagens, onAbrirSolicitacoes, resumoBoletos, solicitacoesCotacao, solicitacoesMaterial]);

  const total = notificacoes.reduce((soma, notificacao) => soma + notificacao.quantidade, 0);
  const textoBotao = total > 0
    ? `${total} ${total === 1 ? 'notificação pendente' : 'notificações pendentes'}`
    : 'Nenhuma notificação pendente';

  const abrirNotificacao = (acao: () => void) => {
    setAberta(false);
    acao();
  };

  return (
    <Popover open={aberta} onOpenChange={setAberta}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={textoBotao}
          className="relative border border-border/80 bg-muted/40 text-muted-foreground hover:border-primary/40 hover:bg-primary/10 hover:text-primary"
        >
          {total > 0 ? <BellRing className="h-[18px] w-[18px]" /> : <Bell className="h-[18px] w-[18px]" />}
          {total > 0 && (
            <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-background bg-primary px-1 text-[10px] font-bold leading-none text-primary-foreground">
              {total > 99 ? '99+' : total}
            </span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[360px] p-0" sideOffset={10}>
        <div className="border-b border-border px-4 py-3">
          <p className="font-semibold">Notificações</p>
          <p className="text-xs text-muted-foreground">{textoBotao}</p>
        </div>
        {notificacoes.length > 0 ? (
          <ScrollArea className="max-h-[360px]">
            <div className="space-y-1 p-2">
              {notificacoes.map((notificacao) => {
                const Icone = notificacao.icone;
                return (
                  <button
                    key={notificacao.id}
                    type="button"
                    onClick={() => abrirNotificacao(notificacao.acao)}
                    className="flex w-full items-start gap-3 rounded-lg p-3 text-left transition-colors hover:bg-muted/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <span className={`mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${notificacao.cor}`}>
                      <Icone className="h-4 w-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-start justify-between gap-3">
                        <span className="font-medium leading-5">{notificacao.titulo}</span>
                        <span className="inline-flex min-w-6 items-center justify-center rounded-full bg-muted px-1.5 py-0.5 text-xs font-semibold tabular-nums">
                          {notificacao.quantidade > 99 ? '99+' : notificacao.quantidade}
                        </span>
                      </span>
                      <span className="mt-1 block text-xs leading-4 text-muted-foreground">{notificacao.descricao}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          </ScrollArea>
        ) : (
          <div className="px-4 py-9 text-center">
            <Bell className="mx-auto mb-3 h-7 w-7 text-muted-foreground/60" />
            <p className="text-sm font-medium">Tudo em dia</p>
            <p className="mt-1 text-xs text-muted-foreground">Não há notificações pendentes para você.</p>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
};
