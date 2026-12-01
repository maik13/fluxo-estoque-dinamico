import { useCallback, useEffect, useState } from 'react';
import { BellRing } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { toast } from 'sonner';

type ResumoAlerta = {
  alertas_ativos: boolean;
  dias_alerta: number;
  quantidade: number;
  valor_total: number;
};

const db = supabase as any;
const dinheiro = (valor: number) => Number(valor).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export const BoletoAlertIndicator = ({ onOpen }: { onOpen: () => void }) => {
  const [resumo, setResumo] = useState<ResumoAlerta | null>(null);

  const carregar = useCallback(async () => {
    try {
      const { data, error } = await db.rpc('boletos_alerta_resumo');
      if (error) {
        console.error('Não foi possível carregar alertas de boletos:', error.message);
        return;
      }

      const item = Array.isArray(data) ? data[0] : data;
      if (!item) return;

      const proximoResumo = item as ResumoAlerta;
      setResumo(proximoResumo);

      if (proximoResumo.alertas_ativos && proximoResumo.quantidade > 0) {
        const hoje = new Date().toISOString().slice(0, 10);
        const chave = `boletos-alerta-vencimento:${hoje}:${proximoResumo.dias_alerta}:${proximoResumo.quantidade}`;
        const jaExibido = (() => {
          try {
            return sessionStorage.getItem(chave) === '1';
          } catch {
            return false;
          }
        })();

        if (!jaExibido) {
          try {
            sessionStorage.setItem(chave, '1');
          } catch {
            // A prévia pode bloquear o armazenamento da sessão. O alerta continua funcional.
          }
          toast.warning(
            proximoResumo.quantidade === 1 ? 'Há 1 boleto próximo do vencimento' : `Há ${proximoResumo.quantidade} boletos próximos do vencimento`,
            { description: `Vencem em até ${proximoResumo.dias_alerta} dias, no total de ${dinheiro(proximoResumo.valor_total)}.` },
          );
        }
      }
    } catch (error) {
      console.error('Não foi possível inicializar alertas de boletos:', error);
    }
  }, []);

  useEffect(() => {
    void carregar();
    const timer = window.setInterval(() => void carregar(), 60_000);
    return () => window.clearInterval(timer);
  }, [carregar]);

  if (!resumo?.alertas_ativos || resumo.quantidade < 1) return null;

  const texto = resumo.quantidade === 1
    ? `1 boleto vence em até ${resumo.dias_alerta} dias`
    : `${resumo.quantidade} boletos vencem em até ${resumo.dias_alerta} dias`;

  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onOpen}
            aria-label={`${texto}. Total: ${dinheiro(resumo.valor_total)}`}
            className="relative border-amber-500/30 bg-amber-500/10 text-amber-300 hover:border-amber-400/50 hover:bg-amber-500/15 hover:text-amber-200"
          >
            <BellRing className="h-[18px] w-[18px]" />
            <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-background bg-amber-500 px-1 text-[10px] font-bold leading-none text-amber-950">
              {resumo.quantidade > 99 ? '99+' : resumo.quantidade}
            </span>
          </Button>
        </TooltipTrigger>
        <TooltipContent className="max-w-xs">
          <p className="font-medium">{texto}</p>
          <p className="text-xs text-muted-foreground">Total a vencer: {dinheiro(resumo.valor_total)}. Clique para ver.</p>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
};
