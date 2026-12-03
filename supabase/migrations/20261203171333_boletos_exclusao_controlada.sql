BEGIN;

-- A exclusão usa a mesma autorização de edição já configurada no módulo.
-- Boletos com pagamento ou vínculo financeiro não podem ser apagados: devem
-- ser cancelados/inativados para preservar a rastreabilidade financeira.
CREATE OR REPLACE FUNCTION public.boletos_permite(p_acao text DEFAULT 'ver') RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
 SELECT EXISTS (
   SELECT 1 FROM public.profiles p LEFT JOIN public.boletos_acessos a ON a.user_id=p.user_id
   WHERE p.user_id=auth.uid() AND p.ativo
   AND (p.tipo_usuario='administrador' OR (a.user_id IS NOT NULL AND CASE p_acao
     WHEN 'ver' THEN true WHEN 'cadastrar' THEN a.editar WHEN 'editar' THEN a.editar
     WHEN 'anexar' THEN a.editar WHEN 'vincular' THEN a.vincular WHEN 'programar' THEN a.editar
     WHEN 'cancelar' THEN a.editar WHEN 'excluir' THEN a.editar WHEN 'pagar' THEN a.pagar
     WHEN 'auditoria' THEN a.editar WHEN 'relatorios' THEN true ELSE false END))
 );
$$;

DROP POLICY IF EXISTS boletos_obj_excluir ON storage.objects;
CREATE POLICY boletos_obj_excluir ON storage.objects FOR DELETE TO authenticated
USING (
  bucket_id='boletos-privados'
  AND public.boletos_permite('excluir')
  AND EXISTS (
    SELECT 1 FROM public.boletos_compromissos b
    WHERE b.id::text=(storage.foldername(name))[1]
  )
);

CREATE OR REPLACE FUNCTION public.boletos_excluir(p_id uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE v_boleto public.boletos_compromissos%ROWTYPE;
BEGIN
  IF NOT public.boletos_permite('excluir') THEN
    RAISE EXCEPTION 'Sem permissão para excluir boleto';
  END IF;

  SELECT * INTO v_boleto FROM public.boletos_compromissos WHERE id=p_id FOR UPDATE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Boleto não encontrado';
  END IF;
  IF v_boleto.data_pagamento IS NOT NULL OR v_boleto.pagina54_id IS NOT NULL THEN
    RAISE EXCEPTION 'Boletos pagos ou vinculados ao Financeiro devem ser cancelados, não excluídos';
  END IF;

  DELETE FROM public.boletos_auditoria WHERE boleto_id=p_id;
  DELETE FROM public.boletos_compromissos WHERE id=p_id;
END;
$$;

REVOKE ALL ON FUNCTION public.boletos_excluir(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.boletos_excluir(uuid) TO authenticated;

COMMIT;
