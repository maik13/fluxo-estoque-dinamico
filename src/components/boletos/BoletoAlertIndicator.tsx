import { useCallback, useEffect, useState } from 'react';
import { BellRing } from 'lucide-react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';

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
    const { data, error } = await db.rpc('boletos_alerta_resumo');
    if (!error && data?.[0]) setResumo(data[0] as ResumoAlerta);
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
