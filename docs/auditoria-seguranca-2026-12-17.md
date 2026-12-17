# Auditoria de segurança — 17/12/2026

## Escopo
Auditoria inicial de políticas RLS, funções SQL, Edge Functions, gatilhos e CI. Alterações em branch de revisão; sem aplicação ao banco ou deploy.

## Alterações propostas nesta branch
- A RPC `send_visualizador_thread_message` valida participação na conversa.
- As políticas RLS de leitura e escrita das tabelas de conversas/mensagens passam a verificar participação.
- A Edge Function `push-notification` valida JWT, identidade, participação e a mensagem exata que acionou o trigger.
- A chave VAPID deixa de estar no código e passa a ser lida de secrets.
- `verify_jwt` foi configurado como true na configuração local do projeto.

## Bloqueio importante antes de publicar
O trigger PostgreSQL `on_message_created_push` chama a Edge Function `push-notification` sem cabeçalho Authorization. Portanto, com `verify_jwt=true`, a chamada do trigger será rejeitada pelo gateway antes de chegar à função. Antes de publicar, escolher e testar uma destas arquiteturas:
1. fornecer JWT de serviço ao trigger via mecanismo seguro de secret (por exemplo Supabase Vault), sem gravar credencial literal na definição do trigger; ou
2. manter a verificação JWT do gateway desativada e validar um segredo dedicado no cabeçalho dentro da função, com rotação e armazenamento seguro.
Não implantar a configuração atual até resolver esse ponto.

## Credenciais privilegiadas em gatilhos
A inspeção do banco encontrou credencial de serviço literal nas definições de gatilhos que chamam funções HTTP:
- `viewer_message_threads.notify-new-message`
- `viewer_thread_messages.dispara-pus`

Tratar a credencial como exposta. Revogar/rotacionar a chave de serviço correspondente e substituir os valores literais por armazenamento seguro (Vault/secrets), após mapear todas as integrações que dependem dela. Não registrar nem copiar o valor da credencial em issues, logs ou documentação.
Também revisar o trigger `notify-new-message`, que aponta para a Edge Function `admin-create-user`, confirmando se essa integração é intencional.

## Políticas amplas ainda pendentes
A auditoria encontrou permissões amplas em:
- `producao_apontamento_anexos`
- `producao_apontamento_membros`
- `producao_apontamentos`
- `producao_materiais_projeto`
- `producao_membros`
- `producao_tarefas`
- `project_groups`
- `solicitacoes` (criação por qualquer autenticado)

Não restringir em massa sem desenhar a matriz de permissões e validar os fluxos do almoxarifado, projetos e produção.

## CI — bloqueio preexistente
O workflow `Production validation` falhou antes de executar lint/testes porque `npm ci` detectou divergência entre `package.json` e `package-lock.json`: faltam entradas no lockfile para versões dos plugins Lovable `@lovable.dev/vite-plugin-dev-server-bridge` e `@lovable.dev/vite-plugin-hmr-gate`. Corrigir o lockfile em commit separado e reexecutar CI. As variáveis/secrets de teste Supabase também estavam ausentes no job de integração; testes DB/E2E foram ignorados.

## Testes obrigatórios antes da publicação
1. Corrigir e validar o lockfile com `npm ci`, lint, build e Vitest.
2. Corrigir a autenticação do trigger push conforme a arquitetura escolhida.
3. Testar com dois usuários: conversa própria, conversa alheia, envio, recibos, notificações nos dois sentidos.
4. Validar registros legados com `profiles.id` e `profiles.user_id`.
5. Rotacionar credenciais privilegiadas e VAPID; configurar secrets; testar push.
6. Revisar as políticas RLS e o trigger de abertura de conversa.
7. Só então retirar status de rascunho e considerar merge/deploy.

## Limites
Nenhuma migration foi aplicada ao banco. Nenhuma Edge Function foi implantada. Nenhum merge foi realizado. A branch e o PR são propostas de correção, ainda não aprovadas para produção.
