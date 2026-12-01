BEGIN;
-- Módulo independente. Sem escrita nas tabelas do Financeiro ou na Página 54.
-- As permissões pertencem ao catálogo global: não criamos uma segunda matriz.
INSERT INTO public.permissoes_catalogo(chave, modulo, grupo, nome, descricao, ordem)
VALUES
 ('boletos.visualizar', 'Gestão de Boletos', 'Acesso', 'Visualizar boletos', 'Consulta compromissos e documentos autorizados.', 1600),
 ('boletos.cadastrar', 'Gestão de Boletos', 'Operação', 'Cadastrar boletos', 'Inclui compromissos e parcelas.', 1610),
 ('boletos.editar', 'Gestão de Boletos', 'Operação', 'Editar boletos', 'Altera compromissos ainda abertos.', 1620),
 ('boletos.anexar', 'Gestão de Boletos', 'Documentos', 'Anexar documentos', 'Envia documentos privados.', 1630),
 ('boletos.vincular', 'Gestão de Boletos', 'Integração', 'Vincular Página 54', 'Confirma vínculo com lançamento financeiro.', 1640),
 ('boletos.programar', 'Gestão de Boletos', 'Operação', 'Programar pagamento', 'Registra uma programação interna.', 1650),
 ('boletos.baixar', 'Gestão de Boletos', 'Operação', 'Registrar pagamentos', 'Registra pagamento manual, inclusive parcial.', 1660),
 ('boletos.cancelar', 'Gestão de Boletos', 'Operação', 'Cancelar boleto', 'Cancela compromisso com justificativa.', 1670),
 ('boletos.relatorios', 'Gestão de Boletos', 'Relatórios', 'Visualizar relatórios', 'Consulta e exporta relatórios.', 1680),
 ('boletos.configurar', 'Gestão de Boletos', 'Configurações', 'Configurar boletos', 'Gerencia recorrências, alertas e parâmetros.', 1690),
 ('boletos.auditoria', 'Gestão de Boletos', 'Auditoria', 'Visualizar auditoria', 'Consulta histórico e eventos de integração.', 1700)
ON CONFLICT (chave) DO UPDATE SET modulo=EXCLUDED.modulo, grupo=EXCLUDED.grupo,
 nome=EXCLUDED.nome, descricao=EXCLUDED.descricao, ordem=EXCLUDED.ordem, ativo=true, updated_at=now();

CREATE FUNCTION public.boletos_permite(p_acao text DEFAULT 'ver') RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
 SELECT public.usuario_tem_permissao(CASE p_acao
   WHEN 'ver' THEN 'boletos.visualizar'
   WHEN 'cadastrar' THEN 'boletos.cadastrar'
   WHEN 'editar' THEN 'boletos.editar'
   WHEN 'anexar' THEN 'boletos.anexar'
   WHEN 'vincular' THEN 'boletos.vincular'
   WHEN 'programar' THEN 'boletos.programar'
   WHEN 'pagar' THEN 'boletos.baixar'
   WHEN 'cancelar' THEN 'boletos.cancelar'
   WHEN 'relatorios' THEN 'boletos.relatorios'
   WHEN 'configurar' THEN 'boletos.configurar'
   WHEN 'auditoria' THEN 'boletos.auditoria'
   ELSE '' END);
$$;
REVOKE ALL ON FUNCTION public.boletos_permite(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.boletos_permite(text) TO authenticated;
CREATE TABLE public.boletos_compromissos (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 fornecedor text NOT NULL CHECK (length(btrim(fornecedor)) BETWEEN 1 AND 300),
 documento text, descricao text NOT NULL CHECK (length(btrim(descricao)) BETWEEN 1 AND 500),
 empresa text NOT NULL CHECK (length(btrim(empresa)) > 0),
 categoria text, centro_custo text,
 forma text NOT NULL DEFAULT 'boleto' CHECK (forma IN ('boleto','pix','transferencia','debito','outro')),
 valor numeric(14,2) NOT NULL CHECK (valor > 0),
 vencimento date NOT NULL, vencimento_original date NOT NULL,
 data_programada date, linha_digitavel text CHECK (linha_digitavel IS NULL OR linha_digitavel ~ '^[0-9]{47,48}$'),
 grupo uuid, parcela integer NOT NULL DEFAULT 1, parcelas integer NOT NULL DEFAULT 1,
 CHECK (parcela BETWEEN 1 AND parcelas AND parcelas BETWEEN 1 AND 120),
 observacoes text, cancelado_em timestamptz, motivo_cancelamento text,
 data_pagamento date, valor_pago numeric(14,2) CHECK (valor_pago > 0),
 CHECK ((data_pagamento IS NULL) = (valor_pago IS NULL)),
 pagina54_id text UNIQUE, lancamento_id uuid UNIQUE REFERENCES public.financeiro_lancamentos(id) ON DELETE SET NULL,
 criado_por uuid NOT NULL DEFAULT auth.uid(), created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX boletos_linha_unica ON public.boletos_compromissos(linha_digitavel) WHERE linha_digitavel IS NOT NULL AND cancelado_em IS NULL;
CREATE INDEX boletos_vencimento ON public.boletos_compromissos(vencimento);
ALTER TABLE public.boletos_compromissos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.boletos_compromissos FROM anon,authenticated;
GRANT SELECT ON public.boletos_compromissos TO authenticated;
GRANT INSERT (fornecedor,documento,descricao,empresa,categoria,centro_custo,forma,valor,vencimento,vencimento_original,data_programada,linha_digitavel,grupo,parcela,parcelas,observacoes) ON public.boletos_compromissos TO authenticated;
CREATE POLICY boletos_ler ON public.boletos_compromissos FOR SELECT TO authenticated USING (public.boletos_permite('ver'));
CREATE POLICY boletos_inserir ON public.boletos_compromissos FOR INSERT TO authenticated WITH CHECK (public.boletos_permite('cadastrar') AND criado_por=auth.uid());
CREATE TABLE public.boletos_auditoria (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, boleto_id uuid NOT NULL REFERENCES public.boletos_compromissos(id),
 usuario_id uuid, antes jsonb, depois jsonb NOT NULL, criado_em timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.boletos_auditoria ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.boletos_auditoria FROM anon,authenticated;
GRANT SELECT ON public.boletos_auditoria TO authenticated;
CREATE POLICY boletos_audit_ler ON public.boletos_auditoria FOR SELECT TO authenticated USING (public.boletos_permite('ver'));
CREATE FUNCTION public.boletos_auditar() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 INSERT INTO public.boletos_auditoria(boleto_id,usuario_id,antes,depois)
 VALUES (NEW.id,auth.uid(),CASE WHEN TG_OP='UPDATE' THEN to_jsonb(OLD) ELSE NULL END,to_jsonb(NEW));
 RETURN NEW;
END; $$;
REVOKE ALL ON FUNCTION public.boletos_auditar() FROM PUBLIC;
CREATE TRIGGER boletos_audit AFTER INSERT OR UPDATE ON public.boletos_compromissos FOR EACH ROW EXECUTE FUNCTION public.boletos_auditar();
-- Documentos privados. Sem exclusão ou sobrescrita pelo cliente.
INSERT INTO storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
VALUES ('boletos-privados','boletos-privados',false,10485760,ARRAY['application/pdf','image/png','image/jpeg']);
CREATE POLICY boletos_obj_ler ON storage.objects FOR SELECT TO authenticated USING (bucket_id='boletos-privados' AND public.boletos_permite('ver'));
CREATE POLICY boletos_obj_criar ON storage.objects FOR INSERT TO authenticated WITH CHECK (
 bucket_id='boletos-privados' AND public.boletos_permite('anexar')
 AND EXISTS (SELECT 1 FROM public.boletos_compromissos b WHERE b.id::text=(storage.foldername(name))[1])
);
-- Busca somente saídas da Página 54, sem permitir acesso genérico às tabelas financeiras.
CREATE FUNCTION public.boletos_candidatos(p_busca text) RETURNS TABLE (
 id uuid, integracao_id text, descricao text, valor numeric, data_prevista date, situacao text
) LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NOT public.boletos_permite('vincular') THEN RAISE EXCEPTION 'Sem permissão'; END IF;
 IF length(btrim(coalesce(p_busca,'')))<3 THEN RETURN; END IF;
 RETURN QUERY SELECT l.id,l.pagina54_integracao_id,l.descricao,l.valor_previsto,l.data_prevista,i.situacao
 FROM public.financeiro_lancamentos l JOIN public.financeiro_importacao_pagina54 i ON i.id=l.importacao_pagina54_id
 WHERE l.tipo='saida' AND l.origem_tipo='pagina54' AND l.pagina54_integracao_id IS NOT NULL
 AND l.pagina54_integracao_id=i.integracao_id AND position(lower(btrim(p_busca)) in lower(l.descricao))>0
 AND NOT EXISTS (SELECT 1 FROM public.boletos_compromissos b WHERE b.pagina54_id=l.pagina54_integracao_id)
 ORDER BY l.data_prevista DESC NULLS LAST LIMIT 100;
END; $$;
REVOKE ALL ON FUNCTION public.boletos_candidatos(text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.boletos_candidatos(text) TO authenticated;
CREATE FUNCTION public.boletos_vincular(p_boleto uuid,p_lancamento uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE v_id text;
BEGIN
 IF NOT public.boletos_permite('vincular') THEN RAISE EXCEPTION 'Sem permissão'; END IF;
 SELECT l.pagina54_integracao_id INTO v_id FROM public.financeiro_lancamentos l
 JOIN public.financeiro_importacao_pagina54 i ON i.id=l.importacao_pagina54_id AND i.integracao_id=l.pagina54_integracao_id
 WHERE l.id=p_lancamento AND l.origem_tipo='pagina54' AND l.tipo='saida';
 IF v_id IS NULL THEN RAISE EXCEPTION 'Lançamento sem vínculo estável com Página 54'; END IF;
 UPDATE public.boletos_compromissos SET pagina54_id=v_id,lancamento_id=p_lancamento,updated_at=now()
 WHERE id=p_boleto AND pagina54_id IS NULL AND cancelado_em IS NULL AND data_pagamento IS NULL;
 IF NOT FOUND THEN RAISE EXCEPTION 'Boleto indisponível para vinculação'; END IF;
END; $$;
REVOKE ALL ON FUNCTION public.boletos_vincular(uuid,uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.boletos_vincular(uuid,uuid) TO authenticated;
-- Estado derivado da fonte: não cria lançamento nem altera a importação.
CREATE FUNCTION public.boletos_listar() RETURNS jsonb LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path='' AS $$
DECLARE resultado jsonb;
BEGIN
 IF NOT public.boletos_permite('ver') THEN RAISE EXCEPTION 'Sem permissão'; END IF;
 SELECT coalesce(jsonb_agg(to_jsonb(b) || jsonb_build_object(
 'situacao_planilha', i.situacao, 'sync_em', i.sync_em,
 'data_planilha',public.financeiro_parse_data_br(i.data_realizada_original),
 'valor_planilha',abs(public.financeiro_parse_moeda_br(i.debito_original)),
 'estado_integracao',CASE
 WHEN b.pagina54_id IS NULL THEN 'sem_vinculo'
 WHEN l.id IS NULL OR i.id IS NULL OR i.sync_erro IS NOT NULL OR i.revisao_pendente THEN 'revisar'
 WHEN upper(btrim(coalesce(i.situacao,'')))='CANCELADO' THEN 'revisar'
 WHEN upper(btrim(coalesce(i.situacao,''))) IN ('PAGO','PAGA','QUITADO','QUITADA','LIQUIDADO','LIQUIDADA') THEN
 CASE WHEN l.status IN ('pago','conciliado') AND i.sync_em IS NOT NULL
 AND public.financeiro_parse_data_br(i.data_realizada_original) IS NOT NULL
 AND abs(public.financeiro_parse_moeda_br(i.debito_original))=b.valor
 AND coalesce(public.financeiro_parse_moeda_br(i.credito_original),0)=0
 AND (b.data_pagamento IS NULL OR (b.data_pagamento=public.financeiro_parse_data_br(i.data_realizada_original) AND b.valor_pago=b.valor))
 THEN 'pago_planilha' ELSE 'revisar' END
 WHEN b.data_pagamento IS NOT NULL THEN 'revisar'
 ELSE 'vinculado' END
 ) ORDER BY b.vencimento,b.id),'[]'::jsonb) INTO resultado
 FROM public.boletos_compromissos b
 LEFT JOIN public.financeiro_lancamentos l ON l.id=b.lancamento_id AND l.pagina54_integracao_id=b.pagina54_id AND l.tipo='saida' AND l.origem_tipo='pagina54'
 LEFT JOIN public.financeiro_importacao_pagina54 i ON i.id=l.importacao_pagina54_id AND i.integracao_id=b.pagina54_id;
 RETURN resultado;
END; $$;
REVOKE ALL ON FUNCTION public.boletos_listar() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.boletos_listar() TO authenticated;
CREATE FUNCTION public.boletos_acao(p_id uuid,p_acao text,p_data date DEFAULT NULL,p_valor numeric DEFAULT NULL,p_motivo text DEFAULT NULL) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF p_acao NOT IN ('programar','renegociar','cancelar','pagar') OR NOT public.boletos_permite(CASE WHEN p_acao='pagar' THEN 'pagar' ELSE 'editar' END) THEN RAISE EXCEPTION 'Sem permissão ou ação inválida'; END IF;
 IF p_acao IN ('renegociar','cancelar') AND length(btrim(coalesce(p_motivo,'')))<3 THEN RAISE EXCEPTION 'Informe o motivo'; END IF;
 IF p_acao='pagar' AND (p_data IS NULL OR p_valor IS NULL OR p_valor<=0 OR p_data>(now() AT TIME ZONE 'America/Sao_Paulo')::date) THEN RAISE EXCEPTION 'Dados de pagamento inválidos'; END IF;
 IF p_acao IN ('programar','renegociar') AND p_data IS NULL THEN RAISE EXCEPTION 'Informe a data'; END IF;
 UPDATE public.boletos_compromissos SET
 data_programada=CASE WHEN p_acao='programar' THEN p_data ELSE data_programada END,
 vencimento=CASE WHEN p_acao='renegociar' THEN p_data ELSE vencimento END,
 cancelado_em=CASE WHEN p_acao='cancelar' THEN now() ELSE cancelado_em END,
 motivo_cancelamento=CASE WHEN p_acao='cancelar' THEN p_motivo ELSE motivo_cancelamento END,
 observacoes=CASE WHEN p_acao='renegociar' THEN concat_ws(E'\n',observacoes,'Renegociação: '||p_motivo) ELSE observacoes END,
 data_pagamento=CASE WHEN p_acao='pagar' THEN p_data ELSE data_pagamento END,
 valor_pago=CASE WHEN p_acao='pagar' THEN p_valor ELSE valor_pago END,
 updated_at=now()
 WHERE id=p_id AND data_pagamento IS NULL AND cancelado_em IS NULL
 AND (p_acao<>'pagar' OR p_valor=valor)
 AND (pagina54_id IS NULL OR NOT EXISTS (
 SELECT 1 FROM public.financeiro_importacao_pagina54 i WHERE i.integracao_id=pagina54_id
 AND upper(btrim(coalesce(i.situacao,''))) IN ('PAGO','PAGA','QUITADO','QUITADA','LIQUIDADO','LIQUIDADA','CANCELADO')));
 IF NOT FOUND THEN RAISE EXCEPTION 'Compromisso encerrado, divergente ou já informado na planilha'; END IF;
END; $$;
REVOKE ALL ON FUNCTION public.boletos_acao(uuid,text,date,numeric,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.boletos_acao(uuid,text,date,numeric,text) TO authenticated;
COMMIT;
