# Gestão de Boletos

## Objetivo e fronteiras

Este módulo mantém compromissos financeiros independentes de PN, RC, PC e almoxarifado. Ele não cria lançamentos no `financeiro_lancamentos` e não escreve na Página 54. A única automação é de leitura, no sentido Página 54 → Financeiro existente → boleto previamente vinculado.

## Migrações

Aplicar, em ordem, as duas migrações abaixo exclusivamente depois da homologação:

1. `20261201095000_gestao_boletos_mvp.sql` cria o núcleo do módulo, bucket privado e as permissões globais `boletos.*`.
2. `20261201100000_gestao_boletos_operacional.sql` acrescenta pagamentos parciais, documentos com hash, eventos de integração, divergências, estrutura de recorrência e a persistência de baixas da Página 54.

As permissões aparecem na matriz de permissões existente, em `Gestão de Boletos`; não existe mais uma tabela paralela de concessões. Administradores ativos mantêm o comportamento padrão do sistema. Para os demais perfis, conceda explicitamente `boletos.visualizar` e as ações necessárias pela interface atual de usuários/permissões.

## Integração Página 54

O vínculo inicial é manual e exige a permissão `boletos.vincular`. O vínculo usa o ID estável `pagina54_integracao_id`, jamais a linha da planilha. Depois de vinculado, o gatilho em `financeiro_lancamentos` só registra uma baixa se todos estes critérios forem verdadeiros:

- lançamento de saída e origem `pagina54`;
- situação original conclusiva (`PAGO`, `QUITADO` ou `LIQUIDADO` e variações previstas);
- data realizada original válida;
- débito original positivo, sem crédito, igual ao valor do compromisso;
- sincronização da importação concluída.

Cada evento possui uma chave idempotente e é gravado em `boletos_eventos_integracao`. Valor diferente, pagamento parcial e qualquer situação que não possa ser baixada criam divergência; não sobrescrevem pagamento manual, conciliado, cancelado ou estornado. Exceções são capturadas pelo gatilho para que uma falha de boletos não interrompa a sincronização original do Financeiro.

## Documentos

O bucket `boletos-privados` é privado. O cliente só pode enviar PDF, PNG ou JPG de até 10 MB dentro da pasta do compromisso; depois, a RPC `boletos_registrar_documento` registra hash, tamanho, MIME, responsável e caminho. A visualização usa URL assinada curta. Não há bucket público, chave de serviço no frontend nem sobrescrita de objeto.

## Linha digitável e PDF

`regras.ts` valida boleto bancário de 47 dígitos e arrecadação de 48 dígitos, incluindo dígitos verificadores. Para o fator de vencimento bancário, apresenta ambos os ciclos possíveis desde o reinício de 22/02/2025; a interface não escolhe uma data ambígua.

`src/lib/boletoPdfParser.ts` é o parser conservador para o texto já extraído de PDF/OCR. Ele só retorna campos rotulados e deixa explícitos os ausentes; não inventa beneficiário ou vencimento. A ligação da fila de importação em lote com o extrator de PDF.js/OCR existente em Cotações permanece pendente de homologação de PDFs reais e deve manter confirmação humana antes de gravar.

## Homologação obrigatória

1. Aplicar as migrações em um projeto Supabase de homologação com dados sanitizados.
2. Gerar os tipos Supabase e executar `npm ci`, `npm run lint`, `npm run build` e `npm run test`.
3. Validar RLS como anônimo, usuário inativo, leitura, cadastro, anexação, vínculo e baixa.
4. Confirmar os cenários de linha 47/48, parcelas com centavos, parcela parcial, duplicidade de hash/linha, vínculo estável, PAGO, AGENDADO, valor divergente, reimportação repetida e alteração da fonte após a baixa.
5. Conferir que o Financeiro e a planilha não ganharam lançamentos nem foram alterados pelo módulo.

## Limitações atuais

Ainda faltam a tela de edição completa, importação em lote com fila, extração PDF/OCR conectada à interface, calendário semanal/diário, alertas fora da tela, execução agendada de recorrências, relatórios/exportações e a central visual de divergências. Nenhuma migração foi aplicada ou deploy realizado por esta branch.

## Rollback

Não execute rollback destrutivo em produção. Para interromper a automação, desabilite/remova somente `trg_boletos_processar_baixa_pagina54`; os registros existentes ficam preservados para auditoria. A remoção de tabelas, documentos ou pagamentos exige plano de retenção aprovado.
