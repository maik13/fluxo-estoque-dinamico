# Auditoria de segurança — 17/12/2026

## Escopo desta branch
Esta branch prepara correções para revisão. Não aplicar automaticamente em produção.

## Corrigido nesta proposta
- A Edge Function push-notification deixa de conter chave privada VAPID no código.
- A função passa a exigir JWT válido, confirma o usuário autenticado, verifica participação na conversa e confirma que existe mensagem enviada por esse usuário antes de enviar push.
- A configuração da função passa a exigir JWT.
- A RPC de envio de mensagem valida participação na conversa antes de gravar.
- As políticas de leitura e gravação das conversas/mensagens deixam de aceitar qualquer usuário autenticado e passam a verificar participação.

## Segredos obrigatórios antes do deploy
Configurar no ambiente Supabase da função:
- VAPID_PUBLIC_KEY
- VAPID_PRIVATE_KEY

A chave privada anteriormente presente no repositório deve ser considerada exposta e rotacionada. Não reutilizar o valor antigo. A rotação e a configuração dos secrets não foram executadas por esta branch.

## Pendente de desenho de autorização
As seis tabelas abaixo ainda têm políticas de escrita amplas para authenticated:
- producao_apontamento_anexos
- producao_apontamento_membros
- producao_apontamentos
- producao_materiais_projeto
- producao_membros
- producao_tarefas

Não foram substituídas nesta proposta porque a autorização correta depende da matriz real de permissões e dos fluxos operacionais existentes. Bloquear tudo por padrão poderia impedir apontamentos, conferências, anexos e rotinas de produção legítimas.

## Validação necessária antes da publicação
1. Aplicar esta migration somente em ambiente de teste.
2. Testar leitura e envio em conversa própria.
3. Testar tentativa de leitura/envio em conversa alheia com segundo usuário.
4. Testar compatibilidade com threads legadas que usem profiles.id.
5. Configurar e validar as novas chaves VAPID em ambiente de teste.
6. Testar push nos dois sentidos.
7. Rodar build e testes automatizados.
8. Só então revisar PR e decidir publicação.

## Limites
Nenhuma migration foi aplicada ao banco. Nenhuma Edge Function foi implantada. Nenhum deploy/merge foi executado.
