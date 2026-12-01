# Gestão de Boletos — MVP (branch de revisão)

Módulo independente de PN, RC e PC. Não altera o Financeiro, não gera lançamentos e não escreve na Página 54. Não realiza pagamentos.

## Ativação
1. Revisar e testar a migração aditiva em Supabase de homologação com cópia sanitizada das estruturas da Página 54; **não executar em produção antes da revisão**. Conferir status e semântica de débito/data realizados no conector real.
2. Administradores ativos acessam por padrão. Para usuários específicos, administrador do banco concede acesso via `INSERT INTO public.boletos_acessos(user_id,editar,vincular,pagar) VALUES (...,true,true,false)`; revogar apagando a linha. Não conceder permissões sem autorização. A tabela não é editável pelo cliente.
3. Testar build, vitest, acesso anônimo negado, perfil inativo negado, usuário sem concessão negado, leitura sem edição e upload privado; testar uma despesa real sanitizada com vínculo confirmado e situações pago, agendado, valor divergente, cancelado e sincronização repetida. Verificar que o fluxo de caixa não sofre alterações.
4. A baixa da Página 54 é **derivada**, consultada a cada 30 segundos enquanto a tela estiver aberta ou ao reabri-la. Não há trigger no Financeiro, nem evento de baixa automática persistido; se a fonte for revertida, a visualização volta ao estado correspondente. Baixas manuais são auditadas. Não considerar o pagamento informado como conciliação.
5. O vínculo exige ID estável único e correspondência confirmada; divergências são sinalizadas; pagamentos agrupados/parciais não são tratados nesta versão.
6. A primeira versão inclui cadastro manual, parcelas em intervalo de dias, anexação privada após cadastro, validação de linha bancária de 47 dígitos, painel, calendário, busca e vínculo e histórico. Pendentes: extração de PDF/OCR, arrecadação 48 dígitos, recorrências automáticas, alertas fora da tela, exportações, gestão de permissões na interface, edição geral, trilha de eventos automáticos e tratamento formal de estornos/juros/descontos/pagamentos parciais. Não usar para substituir a conciliação bancária.

## Testes
`npm run build` e `npm test -- src/components/boletos/regras.test.ts`. Testes SQL e revisão de RLS obrigatórios antes do merge. Nenhuma migração foi executada por este commit.
