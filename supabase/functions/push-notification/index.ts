import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import webPush from "npm:web-push";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const SUBJECT = "mailto:admin@almoxarifado.com";

serve(async (req) => {
  try {
    if (req.method !== "POST") {
      return new Response("Método não permitido", { status: 405 });
    }

    // A função exige JWT válido. A identidade nunca é aceita do payload.
    const authorization = req.headers.get("Authorization");
    const bearer = authorization?.match(/^Bearer\s+(.+)$/i)?.[1];
    if (!bearer) return new Response("Não autorizado", { status: 401 });

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const vapidPublicKey = Deno.env.get("VAPID_PUBLIC_KEY");
    const vapidPrivateKey = Deno.env.get("VAPID_PRIVATE_KEY");

    if (!supabaseUrl || !serviceRoleKey || !vapidPublicKey || !vapidPrivateKey) {
      console.error("Configuração obrigatória ausente na Edge Function push-notification.");
      return new Response("Serviço de notificação não configurado", { status: 503 });
    }

    const supabase = createClient(supabaseUrl, serviceRoleKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const { data: authData, error: authError } = await supabase.auth.getUser(bearer);
    const authenticatedUser = authData.user;
    if (authError || !authenticatedUser) {
      return new Response("Sessão inválida", { status: 401 });
    }

    const payload = await req.json();
    const record = payload?.record;
    const threadId = record?.thread_id;
    if (typeof threadId !== "string" || !threadId) {
      return new Response("Conversa inválida", { status: 400 });
    }

    // Compatibilidade com registros antigos que guardaram profiles.id.
    const resolveAuthUserId = async (id: string | null | undefined) => {
      if (!id) return null;
      const { data: byUserId } = await supabase
        .from("profiles")
        .select("user_id")
        .eq("user_id", id)
        .maybeSingle();
      if (byUserId?.user_id) return byUserId.user_id;

      const { data: byProfileId } = await supabase
        .from("profiles")
        .select("user_id")
        .eq("id", id)
        .maybeSingle();
      return byProfileId?.user_id ?? null;
    };

    const { data: thread, error: threadError } = await supabase
      .from("viewer_message_threads")
      .select("created_by, recipient_id, viewer_id")
      .eq("id", threadId)
      .maybeSingle();

    if (threadError || !thread) {
      return new Response("Conversa não encontrada", { status: 404 });
    }

    const [createdBy, recipientId, viewerId] = await Promise.all([
      resolveAuthUserId(thread.created_by),
      resolveAuthUserId(thread.recipient_id),
      resolveAuthUserId(thread.viewer_id),
    ]);
    const participants = new Set([createdBy, recipientId, viewerId].filter(Boolean));

    // Não confia em sender_id enviado pelo navegador; exige participação real.
    if (!participants.has(authenticatedUser.id)) {
      return new Response("Acesso negado à conversa", { status: 403 });
    }

    const messageId = record?.id;
    if (typeof messageId !== "string" || !messageId) {
      return new Response("Mensagem inválida", { status: 400 });
    }

    // Confirma exatamente a mensagem que acionou o trigger, não apenas
    // alguma mensagem antiga do mesmo remetente na mesma conversa.
    const { data: sentMessage, error: messageError } = await supabase
      .from("viewer_thread_messages")
      .select("id")
      .eq("id", messageId)
      .eq("thread_id", threadId)
      .eq("sender_id", authenticatedUser.id)
      .maybeSingle();

    if (messageError || !sentMessage) {
      return new Response("Mensagem não autorizada para notificação", { status: 403 });
    }

    const targetUserId = [recipientId, createdBy, viewerId]
      .find((participantId) => participantId && participantId !== authenticatedUser.id);

    if (!targetUserId) {
      return new Response(JSON.stringify({ success: true, delivered: 0 }), {
        headers: { "Content-Type": "application/json" },
      });
    }

    const { data: subscriptions, error: subscriptionsError } = await supabase
      .from("push_subscriptions")
      .select("id, subscription")
      .eq("user_id", targetUserId);

    if (subscriptionsError) {
      console.error("Falha ao consultar inscrições push:", subscriptionsError);
      return new Response("Falha ao consultar inscrições", { status: 500 });
    }

    if (!subscriptions?.length) {
      return new Response(JSON.stringify({ success: true, delivered: 0 }), {
        headers: { "Content-Type": "application/json" },
      });
    }

    webPush.setVapidDetails(SUBJECT, vapidPublicKey, vapidPrivateKey);
    const notificationPayload = JSON.stringify({
      title: "Nova mensagem",
      body: "Você recebeu uma nova mensagem no almoxarifado.",
      url: "/",
    });

    let delivered = 0;
    await Promise.all(subscriptions.map(async (subscription) => {
      try {
        await webPush.sendNotification(subscription.subscription, notificationPayload);
        delivered += 1;
      } catch (error) {
        const statusCode = (error as { statusCode?: number })?.statusCode;
        if (statusCode === 404 || statusCode === 410) {
          await supabase.from("push_subscriptions").delete().eq("id", subscription.id);
        } else {
          console.error("Falha ao enviar notificação push:", error);
        }
      }
    }));

    return new Response(JSON.stringify({ success: true, delivered }), {
      headers: { "Content-Type": "application/json" },
    });
  } catch (error) {
    console.error("Erro na Edge Function push-notification:", error);
    return new Response("Erro interno ao processar notificação", { status: 500 });
  }
});
