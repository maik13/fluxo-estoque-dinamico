BEGIN;

-- Complementa o MVP sem escrever no Financeiro nem na Página 54. O módulo
-- mantém os seus próprios eventos e usa somente a leitura do lançamento já
-- sincronizado como origem de confirmação.
CREATE SEQUENCE IF NOT EXISTS public.boletos_compromissos_numero_seq START 1;

ALTER TABLE public.boletos_compromissos
  ADD COLUMN IF NOT EXISTS numero bigint DEFAULT nextval('public.boletos_compromissos_numero_seq'::regclass),
  ADD COLUMN IF NOT EXISTS subcategoria text,
  ADD COLUMN IF NOT EXISTS projeto text,
  ADD COLUMN IF NOT EXISTS data_emissao date,
  ADD COLUMN IF NOT EXISTS numero_documento text,
  ADD COLUMN IF NOT EXISTS nosso_numero text,
  ADD COLUMN IF NOT EXISTS nota_fiscal text,
  ADD COLUMN IF NOT EXISTS recorrencia_id uuid,
  ADD COLUMN IF NOT EXISTS competencia date,
  ADD COLUMN IF NOT EXISTS situacao_documental text NOT NULL DEFAULT 'aguardando_documento',
  ADD COLUMN IF NOT EXISTS situacao_financeira text NOT NULL DEFAULT 'aguardando_programacao',
  ADD COLUMN IF NOT EXISTS situacao_integracao text NOT NULL DEFAULT 'sem_vinculo',
  ADD COLUMN IF NOT EXISTS atualizado_por uuid REFERENCES auth.users(id) ON DELETE SET NULL;

ALTER TABLE public.boletos_compromissos
  ADD CONSTRAINT boletos_compromissos_numero_unico UNIQUE (numero),
  ADD CONSTRAINT boletos_situacao_documental_check CHECK (situacao_documental IN ('aguardando_documento','recebido','em_conferencia','validado','substituido')),
  ADD CONSTRAINT boletos_situacao_financeira_check CHECK (situacao_financeira IN ('previsto','aguardando_programacao','programado','parcialmente_pago','pago','conciliado','cancelado','estornado')),
  ADD CONSTRAINT boletos_situacao_integracao_check CHECK (situacao_integracao IN ('sem_vinculo','correspondencia_sugerida','vinculado','baixado_pagina54','divergencia','erro_sincronizacao','pendente_conferencia'));

CREATE INDEX IF NOT EXISTS boletos_compromissos_abertos_idx
  ON public.boletos_compromissos(vencimento, situacao_financeira)
  WHERE cancelado_em IS NULL AND data_pagamento IS NULL;
CREATE INDEX IF NOT EXISTS boletos_compromissos_fornecedor_idx
  ON public.boletos_compromissos(lower(fornecedor));

CREATE TABLE IF NOT EXISTS public.boletos_documentos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  boleto_id uuid NOT NULL REFERENCES public.boletos_compromissos(id),
  tipo text NOT NULL CHECK (tipo IN ('boleto','nota_fiscal','comprovante','complementar')),
  caminho_storage text NOT NULL UNIQUE CHECK (caminho_storage ~ '^[0-9a-f-]{36}/[a-z_]+-[a-f0-9]{64}\.(pdf|png|jpg)$'),
  nome_original text NOT NULL CHECK (length(btrim(nome_original)) BETWEEN 1 AND 255),
  mime_type text NOT NULL CHECK (mime_type IN ('application/pdf','image/png','image/jpeg')),
  tamanho_bytes integer NOT NULL CHECK (tamanho_bytes > 0 AND tamanho_bytes <= 10485760),
  sha256 text NOT NULL CHECK (sha256 ~ '^[a-f0-9]{64}$'),
  substituido_por uuid NULL REFERENCES public.boletos_documentos(id),
  anexado_por uuid DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (boleto_id, sha256)
);
ALTER TABLE public.boletos_documentos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.boletos_documentos FROM anon, authenticated;
GRANT SELECT ON public.boletos_documentos TO authenticated;
CREATE POLICY boletos_documentos_ler ON public.boletos_documentos FOR SELECT TO authenticated
  USING (public.boletos_permite('ver'));

CREATE TABLE IF NOT EXISTS public.boletos_pagamentos (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  boleto_id uuid NOT NULL REFERENCES public.boletos_compromissos(id),
  data_pagamento date NOT NULL,
  valor numeric(14,2) NOT NULL CHECK (valor > 0),
  juros numeric(14,2) NOT NULL DEFAULT 0 CHECK (juros >= 0),
  multa numeric(14,2) NOT NULL DEFAULT 0 CHECK (multa >= 0),
  desconto numeric(14,2) NOT NULL DEFAULT 0 CHECK (desconto >= 0),
  banco_conta text,
  origem text NOT NULL CHECK (origem IN ('manual','pagina54','conciliacao')),
  pagina54_id text,
  lancamento_id uuid REFERENCES public.financeiro_lancamentos(id) ON DELETE SET NULL,
  evento_chave text UNIQUE,
  observacoes text,
  registrado_por uuid DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.boletos_pagamentos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.boletos_pagamentos FROM anon, authenticated;
GRANT SELECT ON public.boletos_pagamentos TO authenticated;
CREATE POLICY boletos_pagamentos_ler ON public.boletos_pagamentos FOR SELECT TO authenticated
  USING (public.boletos_permite('ver'));

CREATE TABLE IF NOT EXISTS public.boletos_eventos_integracao (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  boleto_id uuid NOT NULL REFERENCES public.boletos_compromissos(id),
  lancamento_id uuid REFERENCES public.financeiro_lancamentos(id) ON DELETE SET NULL,
  pagina54_id text NOT NULL,
  evento_chave text NOT NULL UNIQUE,
  resultado text NOT NULL CHECK (resultado IN ('baixa_registrada','divergencia','ignorado','erro')),
  dados_origem jsonb NOT NULL DEFAULT '{}'::jsonb,
  criado_em timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.boletos_eventos_integracao ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.boletos_eventos_integracao FROM anon, authenticated;
GRANT SELECT ON public.boletos_eventos_integracao TO authenticated;
CREATE POLICY boletos_eventos_ler ON public.boletos_eventos_integracao FOR SELECT TO authenticated
  USING (public.boletos_permite('auditoria'));

CREATE TABLE IF NOT EXISTS public.boletos_divergencias (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  boleto_id uuid NOT NULL REFERENCES public.boletos_compromissos(id),
  evento_integracao_id uuid REFERENCES public.boletos_eventos_integracao(id) ON DELETE SET NULL,
  tipo text NOT NULL CHECK (tipo IN ('valor','pagamento_parcial','pagamento_agrupado','fornecedor','vinculo_ambiguo','cancelamento','estorno','fonte_alterada','sincronizacao')),
  detalhes jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'aberta' CHECK (status IN ('aberta','em_analise','resolvida','descartada')),
  criado_em timestamptz NOT NULL DEFAULT now(),
  resolvido_em timestamptz,
  resolvido_por uuid REFERENCES auth.users(id) ON DELETE SET NULL
);
ALTER TABLE public.boletos_divergencias ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.boletos_divergencias FROM anon, authenticated;
GRANT SELECT ON public.boletos_divergencias TO authenticated;
CREATE POLICY boletos_divergencias_ler ON public.boletos_divergencias FOR SELECT TO authenticated
  USING (public.boletos_permite('ver'));

CREATE TABLE IF NOT EXISTS public.boletos_recorrencias (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  fornecedor text NOT NULL, empresa text NOT NULL, descricao text NOT NULL,
  categoria text, centro_custo text, forma text NOT NULL DEFAULT 'boleto', valor_estimado numeric(14,2),
  periodicidade text NOT NULL CHECK (periodicidade IN ('semanal','mensal','trimestral','semestral','anual')),
  dia_vencimento smallint CHECK (dia_vencimento BETWEEN 1 AND 31),
  inicio date NOT NULL, fim date, quantidade_futura integer NOT NULL DEFAULT 3 CHECK (quantidade_futura BETWEEN 1 AND 120),
  ativa boolean NOT NULL DEFAULT true, criado_por uuid DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (fim IS NULL OR fim >= inicio), CHECK (valor_estimado IS NULL OR valor_estimado > 0)
);
ALTER TABLE public.boletos_recorrencias ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.boletos_recorrencias FROM anon, authenticated;
GRANT SELECT ON public.boletos_recorrencias TO authenticated;
CREATE POLICY boletos_recorrencias_ler ON public.boletos_recorrencias FOR SELECT TO authenticated
  USING (public.boletos_permite('configurar'));

ALTER TABLE public.boletos_compromissos
  ADD CONSTRAINT boletos_recorrencia_fk FOREIGN KEY (recorrencia_id) REFERENCES public.boletos_recorrencias(id) ON DELETE SET NULL;
CREATE UNIQUE INDEX IF NOT EXISTS boletos_recorrencia_competencia_unica
  ON public.boletos_compromissos(recorrencia_id, competencia) WHERE recorrencia_id IS NOT NULL;

-- Registra o metadado do arquivo após o upload privado. A política do Storage
-- já exige que a primeira pasta seja o UUID do boleto; esta RPC impede que o
-- cliente forje caminho, hash ou tipo diferentes dos informados.
CREATE OR REPLACE FUNCTION public.boletos_registrar_documento(
  p_boleto uuid, p_tipo text, p_caminho text, p_nome text, p_mime text, p_tamanho integer, p_sha256 text
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_id uuid;
BEGIN
  IF NOT public.boletos_permite('anexar') THEN RAISE EXCEPTION 'Sem permissão para anexar'; END IF;
  IF substring(p_caminho from 1 for 36) <> p_boleto::text ||
     p_caminho !~ ('^' || p_boleto::text || '/[a-z_]+-[a-f0-9]{64}\.(pdf|png|jpg)$') THEN
    RAISE EXCEPTION 'Caminho do documento inválido';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM storage.objects WHERE bucket_id='boletos-privados' AND name=p_caminho) THEN
    RAISE EXCEPTION 'Arquivo privado não encontrado';
  END IF;
  INSERT INTO public.boletos_documentos(boleto_id,tipo,caminho_storage,nome_original,mime_type,tamanho_bytes,sha256)
  VALUES (p_boleto,p_tipo,p_caminho,p_nome,p_mime,p_tamanho,p_sha256)
  RETURNING id INTO v_id;
  UPDATE public.boletos_compromissos SET situacao_documental='recebido', updated_at=now(), atualizado_por=auth.uid()
  WHERE id=p_boleto AND situacao_documental='aguardando_documento';
  RETURN v_id;
END; $$;

-- Baixa manual é atômica e suporta pagamento parcial. Um pagamento nunca é
-- sobrescrito por nova execução: cada lançamento é uma linha imutável.
CREATE OR REPLACE FUNCTION public.boletos_registrar_pagamento(
  p_boleto uuid, p_data date, p_valor numeric, p_juros numeric DEFAULT 0, p_multa numeric DEFAULT 0,
  p_desconto numeric DEFAULT 0, p_banco_conta text DEFAULT NULL, p_observacoes text DEFAULT NULL
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_boleto public.boletos_compromissos%ROWTYPE; v_id uuid; v_total numeric;
BEGIN
  IF NOT public.boletos_permite('pagar') THEN RAISE EXCEPTION 'Sem permissão para baixar'; END IF;
  IF p_data IS NULL OR p_data > (now() AT TIME ZONE 'America/Sao_Paulo')::date OR p_valor IS NULL OR p_valor <= 0 THEN
    RAISE EXCEPTION 'Dados de pagamento inválidos';
  END IF;
  SELECT * INTO v_boleto FROM public.boletos_compromissos WHERE id=p_boleto FOR UPDATE;
  IF NOT FOUND OR v_boleto.cancelado_em IS NOT NULL OR v_boleto.situacao_financeira IN ('pago','conciliado','cancelado') THEN
    RAISE EXCEPTION 'Compromisso indisponível para baixa';
  END IF;
  SELECT coalesce(sum(valor + juros + multa - desconto),0) + p_valor + coalesce(p_juros,0) + coalesce(p_multa,0) - coalesce(p_desconto,0)
    INTO v_total FROM public.boletos_pagamentos WHERE boleto_id=p_boleto;
  IF v_total > v_boleto.valor THEN RAISE EXCEPTION 'Pagamento excede o valor do compromisso'; END IF;
  INSERT INTO public.boletos_pagamentos(boleto_id,data_pagamento,valor,juros,multa,desconto,banco_conta,origem,observacoes)
  VALUES (p_boleto,p_data,p_valor,coalesce(p_juros,0),coalesce(p_multa,0),coalesce(p_desconto,0),p_banco_conta,'manual',p_observacoes)
  RETURNING id INTO v_id;
  UPDATE public.boletos_compromissos SET data_pagamento=CASE WHEN v_total=v_boleto.valor THEN p_data ELSE NULL END,
    valor_pago=v_total, situacao_financeira=CASE WHEN v_total=v_boleto.valor THEN 'pago' ELSE 'parcialmente_pago' END,
    updated_at=now(), atualizado_por=auth.uid() WHERE id=p_boleto;
  RETURN v_id;
END; $$;

CREATE OR REPLACE FUNCTION public.boletos_acao(
  p_id uuid, p_acao text, p_data date DEFAULT NULL, p_valor numeric DEFAULT NULL, p_motivo text DEFAULT NULL
) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_permissao text;
BEGIN
  v_permissao := CASE p_acao WHEN 'programar' THEN 'programar' WHEN 'renegociar' THEN 'editar' WHEN 'cancelar' THEN 'cancelar' ELSE '' END;
  IF v_permissao='' OR NOT public.boletos_permite(v_permissao) THEN RAISE EXCEPTION 'Sem permissão ou ação inválida'; END IF;
  IF p_acao IN ('renegociar','cancelar') AND length(btrim(coalesce(p_motivo,'')))<3 THEN RAISE EXCEPTION 'Informe o motivo'; END IF;
  IF p_acao IN ('programar','renegociar') AND p_data IS NULL THEN RAISE EXCEPTION 'Informe a data'; END IF;
  UPDATE public.boletos_compromissos SET
    data_programada=CASE WHEN p_acao='programar' THEN p_data ELSE data_programada END,
    vencimento=CASE WHEN p_acao='renegociar' THEN p_data ELSE vencimento END,
    cancelado_em=CASE WHEN p_acao='cancelar' THEN now() ELSE cancelado_em END,
    motivo_cancelamento=CASE WHEN p_acao='cancelar' THEN p_motivo ELSE motivo_cancelamento END,
    observacoes=CASE WHEN p_acao='renegociar' THEN concat_ws(E'\n',observacoes,'Renegociação: '||p_motivo) ELSE observacoes END,
    situacao_financeira=CASE WHEN p_acao='programar' THEN 'programado' WHEN p_acao='cancelar' THEN 'cancelado' ELSE situacao_financeira END,
    atualizado_por=auth.uid(), updated_at=now()
  WHERE id=p_id AND cancelado_em IS NULL AND situacao_financeira NOT IN ('pago','conciliado','cancelado','estornado');
  IF NOT FOUND THEN RAISE EXCEPTION 'Compromisso encerrado ou indisponível'; END IF;
END; $$;

-- Esta rotina é chamada pelo próprio lançamento sincronizado. Ela exige uma
-- situação original conclusiva, data e débito de saída; nunca infere baixa só
-- de valor previsto ou de status normalizado.
CREATE OR REPLACE FUNCTION public.boletos_processar_baixa_pagina54() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_boleto public.boletos_compromissos%ROWTYPE; v_import public.financeiro_importacao_pagina54%ROWTYPE;
  v_data date; v_valor numeric; v_chave text; v_evento uuid; v_situacao text;
BEGIN
  IF NEW.origem_tipo IS DISTINCT FROM 'pagina54' OR NEW.tipo IS DISTINCT FROM 'saida' OR NEW.pagina54_integracao_id IS NULL THEN RETURN NEW; END IF;
  SELECT * INTO v_import FROM public.financeiro_importacao_pagina54 WHERE id=NEW.importacao_pagina54_id;
  v_situacao := upper(btrim(coalesce(v_import.situacao, NEW.situacao_original, '')));
  IF v_situacao NOT IN ('PAGO','PAGA','QUITADO','QUITADA','LIQUIDADO','LIQUIDADA') THEN RETURN NEW; END IF;
  v_data := public.financeiro_parse_data_br(v_import.data_realizada_original);
  v_valor := abs(public.financeiro_parse_moeda_br(v_import.debito_original));
  IF v_data IS NULL OR v_valor IS NULL OR v_valor <= 0 OR coalesce(public.financeiro_parse_moeda_br(v_import.credito_original),0) <> 0 OR v_import.sync_em IS NULL THEN RETURN NEW; END IF;
  SELECT * INTO v_boleto FROM public.boletos_compromissos WHERE lancamento_id=NEW.id AND pagina54_id=NEW.pagina54_integracao_id FOR UPDATE;
  IF NOT FOUND THEN RETURN NEW; END IF;
  v_chave := md5(NEW.pagina54_integracao_id || '|pago|' || v_data::text || '|' || v_valor::text);
  IF v_boleto.situacao_financeira IN ('pago','conciliado','cancelado','estornado') THEN
    INSERT INTO public.boletos_eventos_integracao(boleto_id,lancamento_id,pagina54_id,evento_chave,resultado,dados_origem)
    VALUES(v_boleto.id,NEW.id,NEW.pagina54_integracao_id,v_chave,'ignorado',jsonb_build_object('situacao',v_situacao,'data',v_data,'valor',v_valor)) ON CONFLICT (evento_chave) DO NOTHING;
    RETURN NEW;
  END IF;
  IF v_valor <> v_boleto.valor THEN
    INSERT INTO public.boletos_eventos_integracao(boleto_id,lancamento_id,pagina54_id,evento_chave,resultado,dados_origem)
    VALUES(v_boleto.id,NEW.id,NEW.pagina54_integracao_id,v_chave,'divergencia',jsonb_build_object('situacao',v_situacao,'data',v_data,'valor',v_valor))
    ON CONFLICT (evento_chave) DO NOTHING RETURNING id INTO v_evento;
    IF v_evento IS NOT NULL THEN INSERT INTO public.boletos_divergencias(boleto_id,eventO_integracao_id,tipo,detalhes)
      VALUES(v_boleto.id,v_evento,CASE WHEN v_valor < v_boleto.valor THEN 'pagamento_parcial' ELSE 'valor' END,jsonb_build_object('esperado',v_boleto.valor,'informado',v_valor)); END IF;
    UPDATE public.boletos_compromissos SET situacao_integracao='divergencia', updated_at=now() WHERE id=v_boleto.id;
    RETURN NEW;
  END IF;
  INSERT INTO public.boletos_eventos_integracao(boleto_id,lancamento_id,pagina54_id,evento_chave,resultado,dados_origem)
  VALUES(v_boleto.id,NEW.id,NEW.pagina54_integracao_id,v_chave,'baixa_registrada',jsonb_build_object('situacao',v_situacao,'data',v_data,'valor',v_valor))
  ON CONFLICT (evento_chave) DO NOTHING RETURNING id INTO v_evento;
  IF v_evento IS NULL THEN RETURN NEW; END IF;
  INSERT INTO public.boletos_pagamentos(boleto_id,data_pagamento,valor,origem,pagina54_id,lancamento_id,evento_chave)
  VALUES(v_boleto.id,v_data,v_valor,'pagina54',NEW.pagina54_integracao_id,NEW.id,v_chave);
  UPDATE public.boletos_compromissos SET data_pagamento=v_data,valor_pago=v_valor,situacao_financeira='pago',situacao_integracao='baixado_pagina54',updated_at=now() WHERE id=v_boleto.id;
  RETURN NEW;
EXCEPTION WHEN others THEN
  -- O Financeiro é a fonte e sua sincronização não pode falhar por este módulo.
  RAISE WARNING 'Gestão de Boletos não processou Página 54: %', SQLERRM;
  RETURN NEW;
END; $$;
DROP TRIGGER IF EXISTS trg_boletos_processar_baixa_pagina54 ON public.financeiro_lancamentos;
CREATE TRIGGER trg_boletos_processar_baixa_pagina54 AFTER INSERT OR UPDATE OF status,situacao_original,data_realizada,valor_realizado,pagina54_integracao_id
  ON public.financeiro_lancamentos FOR EACH ROW EXECUTE FUNCTION public.boletos_processar_baixa_pagina54();

REVOKE ALL ON FUNCTION public.boletos_registrar_documento(uuid,text,text,text,text,integer,text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.boletos_registrar_pagamento(uuid,date,numeric,numeric,numeric,numeric,text,text) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.boletos_processar_baixa_pagina54() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.boletos_registrar_documento(uuid,text,text,text,text,integer,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.boletos_registrar_pagamento(uuid,date,numeric,numeric,numeric,numeric,text,text) TO authenticated;

COMMIT;
