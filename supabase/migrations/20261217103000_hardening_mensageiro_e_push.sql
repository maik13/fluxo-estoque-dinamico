BEGIN;

-- Helper restrito: valida participação na conversa e mantém compatibilidade
-- com registros legados que armazenaram profiles.id em vez de auth.users.id.
CREATE OR REPLACE FUNCTION public.viewer_is_thread_participant(p_thread_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT auth.uid() IS NOT NULL
    AND EXISTS (
      SELECT 1
      FROM public.viewer_message_threads t
      LEFT JOIN public.profiles p ON p.user_id = auth.uid()
      WHERE t.id = p_thread_id
        AND (
          t.viewer_id = auth.uid()
          OR t.created_by = auth.uid()
          OR t.recipient_id = auth.uid()
          OR t.viewer_id = p.id
          OR t.created_by = p.id
          OR t.recipient_id = p.id
        )
    );
$$;

REVOKE ALL ON FUNCTION public.viewer_is_thread_participant(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.viewer_is_thread_participant(uuid) TO authenticated;

-- A RPC continua sendo o caminho de gravação da mensagem, mas agora valida
-- que o usuário autenticado participa da conversa antes de inserir/atualizar.
CREATE OR REPLACE FUNCTION public.send_visualizador_thread_message(
  p_thread_id uuid,
  p_message text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_sender_id uuid;
BEGIN
  v_sender_id := auth.uid();

  IF v_sender_id IS NULL THEN
    RAISE EXCEPTION 'Não autorizado';
  END IF;

  IF p_message IS NULL OR length(btrim(p_message)) = 0 THEN
    RAISE EXCEPTION 'A mensagem não pode estar vazia';
  END IF;

  IF NOT public.viewer_is_thread_participant(p_thread_id) THEN
    RAISE EXCEPTION 'Você não participa desta conversa';
  END IF;

  INSERT INTO public.viewer_thread_messages (thread_id, sender_id, message)
  VALUES (p_thread_id, v_sender_id, p_message);

  UPDATE public.viewer_message_threads
  SET last_message = p_message,
      updated_at = timezone('utc'::text, now())
  WHERE id = p_thread_id;
END;
$function$;

REVOKE ALL ON FUNCTION public.send_visualizador_thread_message(uuid, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.send_visualizador_thread_message(uuid, text) TO authenticated;

-- Restringe leitura/inserção às conversas em que o usuário participa.
DROP POLICY IF EXISTS "Permitir leitura geral para logados" ON public.viewer_message_threads;
DROP POLICY IF EXISTS "Permitir inserção geral para logados" ON public.viewer_message_threads;
DROP POLICY IF EXISTS "Permitir atualização geral para logados" ON public.viewer_message_threads;
DROP POLICY IF EXISTS "Permitir leitura de mensagens para logados" ON public.viewer_thread_messages;
DROP POLICY IF EXISTS "Permitir inserção de mensagens para logados" ON public.viewer_thread_messages;

CREATE POLICY viewer_threads_select_participant
ON public.viewer_message_threads
FOR SELECT TO authenticated
USING (public.viewer_is_thread_participant(id));

CREATE POLICY viewer_threads_insert_self
ON public.viewer_message_threads
FOR INSERT TO authenticated
WITH CHECK (
  created_by = auth.uid()
  OR viewer_id = auth.uid()
);

CREATE POLICY viewer_threads_update_participant
ON public.viewer_message_threads
FOR UPDATE TO authenticated
USING (public.viewer_is_thread_participant(id))
WITH CHECK (public.viewer_is_thread_participant(id));

CREATE POLICY viewer_messages_select_participant
ON public.viewer_thread_messages
FOR SELECT TO authenticated
USING (public.viewer_is_thread_participant(thread_id));

CREATE POLICY viewer_messages_insert_sender_participant
ON public.viewer_thread_messages
FOR INSERT TO authenticated
WITH CHECK (
  sender_id = auth.uid()
  AND public.viewer_is_thread_participant(thread_id)
);

COMMIT;
