# Matriz de permissões — auditoria funcional inicial
**Data da leitura:** 17/12/2026  
**Projeto:** Fluxo de Estoque Dinâmico — Bambusa  
**Banco consultado:** projeto Supabase `zhnmblqzvvicqzkzqvrb`  
**Repositório:** `maik13/fluxo-estoque-dinamico`

## 1. Objetivo e limites
Este documento registra o estado observado das permissões e propõe uma matriz de referência para revisão. Não é uma autorização para alterar perfis, usuários, políticas RLS ou dados.

- Consultas realizadas em modo somente leitura.
- Nenhuma alteração aplicada ao banco.
- Nenhum deploy ou merge executado.
- Os valores de perfil são padrões da tabela `permissoes_tipo_usuario`; permissões individuais podem permitir/negar exceções.
- A autorização efetiva deve ser conferida no banco (RLS/RPC), não apenas na interface.

## 2. Como o sistema decide permissões hoje
A aplicação possui três camadas relevantes:
1. Perfil em `profiles.tipo_usuario` e `profiles.ativo`.
2. Padrões por perfil em `permissoes_tipo_usuario`.
3. Exceções individuais em `usuario_permissoes_individuais`, com estados `herdar`, `permitir` e `negar`.

A função `permissao_individual_efetiva(user_id, permissao)` considera primeiro a situação do usuário, concede tudo ao perfil administrador, aplica exceção individual e, se não houver exceção, consulta o padrão do perfil. A interface também converte parte dessas permissões para chaves de funcionalidades legadas.

**Ponto de atenção:** há regras paralelas e antigas, por exemplo `can_manage_inventory()`, que libera ações por tipo de perfil (`administrador`, `gestor`, `estoquista`, `mestre`) sem consultar todas as permissões individuais. Isso pode produzir diferença entre o que a tela exibe e o que o banco aceita.

## 3. Perfis encontrados
Contagem de registros em `profiles` na leitura:
| Perfil | Total | Ativos |
|---|---:|---:|
| administrador | 3 | 1 |
| colaborador | 25 | 6 |
| engenharia | 8 | 1 |
| estoquista | 4 | 2 |
| financeiro | 2 | 1 |
| gestor | 2 | 2 |
| menor_aprendiz | 1 | 1 |

Não foram listados nomes, e-mails ou identificadores pessoais.

## 4. Padrões atualmente gravados por perfil
Legenda: ✓ habilitado no padrão do perfil; — desabilitado no padrão. O administrador também recebe bypass nas funções `is_admin()`/permissão efetiva, independentemente de vários campos-base estarem falsos.

| Perfil | Cadastro/edição de itens | Movimentação geral | Solicitar/devolver | Entrada/saída direta | Transferir | Compras | Apontar produção | Conferir produção | Configurar produção | Financeiro |
|---|---|---|---|---|---|---|---|---|---|---|
| Administrador | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | bypass administrativo |
| Gestor | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | — | — | — | — |
| Estoquista | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | — |
| Engenharia | — | — | — | — | — | ✓ | ✓ | ✓ | ✓ | — |
| Mestre | — | ✓ | ✓ | — | — | — | — | — | — | — |
| Colaborador | — | — | ✓ | ✓* | — | — | — | — | — | — |
| Menor aprendiz | ✓* | — | ✓ | ✓* | — | — | — | — | — | — |
| Financeiro | — | — | — | — | — | — | — | — | — | ✓ |

* **Inconsistências para revisar:** colaborador e menor aprendiz têm entrada/saída direta habilitadas no padrão legado, embora a política de inserção em `movements` dependa de `can_manage_inventory()`, que não inclui esses perfis. Menor aprendiz também tem cadastro de itens habilitado no padrão, mas a política de inserção em `items` não o autoriza pelo helper atual. Isso é um desalinhamento entre matriz/tela e regra do banco, não uma confirmação de que essas ações funcionem.

O perfil estoquista tem as três permissões principais de produção habilitadas no padrão, apesar de a função `can_manage_inventory()` e o desenho de negócio sugerirem foco em almoxarifado. É necessário confirmar se isso é intencional antes de retirar qualquer acesso.

## 5. Matriz funcional proposta para validação
Esta é uma proposta de segregação mínima por função, não a configuração atual. A ideia é separar execução, conferência, aprovação e administração.

| Módulo / ação | Administrador | Gestor | Estoquista | Engenharia | Mestre | Colaborador | Menor aprendiz | Financeiro |
|---|---|---|---|---|---|---|---|---|
| Consultar catálogo e saldo de estoque | ✓ | ✓ | ✓ | ✓ conforme projeto | ✓ conforme projeto | ✓ leitura operacional | ✓ leitura operacional | — |
| Cadastrar/editar item | ✓ | ✓ | ✓ | — | — | — | — | — |
| Excluir item | ✓ | ✓ mediante regra/auditoria | solicitar ao gestor | — | — | — | — | — |
| Registrar entrada/saída de estoque | ✓ | ✓ | ✓ | — | somente quando autorizado | — | — | — |
| Transferir entre estoques | ✓ | ✓ | ✓ | — | mediante autorização | — | — | — |
| Solicitar material | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | ✓ | — |
| Devolver material | ✓ | ✓ | ✓ | conforme fluxo | ✓ | ✓ | ✓ | — |
| Gerenciar solicitações/RC/PC | ✓ | ✓ | ✓ conforme fluxo | abrir/acompanhar necessidade | — | — | — | visualizar impacto financeiro quando autorizado |
| Cotar e registrar propostas | ✓ | ✓ | ✓ | especificar tecnicamente | — | — | — | consulta de impacto, sem editar cotação |
| Apontar produção | ✓ | — | não por padrão | ✓ | conforme escala/equipe | conforme designação | conforme designação e supervisão | — |
| Conferir/cancelar apontamento | ✓ | — | não por padrão | ✓ se designado | conforme designação | — | — | — |
| Configurar projetos/processos/tarefas de produção | ✓ | — | — | ✓ | — | — | — | — |
| Consultar financeiro | ✓ | — | somente necessidades ligadas ao almoxarifado, se mantido | — | — | — | — | ✓ |
| Criar/ajustar necessidade e lançamento | ✓ | — | origem de necessidade do almoxarifado | — | — | — | — | ✓ |
| Aprovar compromissos | ✓ ou aprovador executivo designado | conforme alçada formal | — | — | — | — | — | ✓ conforme alçada |
| Programar pagamentos | ✓ ou tesouraria designada | — | — | — | — | — | — | ✓ |
| Conciliar banco | ✓ ou conciliador designado | — | — | — | — | — | — | ✓ |
| RH — consultar dados de colaboradores | ✓ | somente se autorizado | — | — | — | — | — | — |
| RH — editar cadastro/jornadas/feriados | ✓ | somente se autorizado | — | — | — | — | — | — |
| Ponto — registrar próprio ponto | ✓ | conforme vínculo | conforme vínculo | conforme vínculo | conforme vínculo | conforme vínculo | conforme vínculo | conforme vínculo |
| Ponto — gerenciar/aprovar | ✓ | apenas se delegado | — | — | — | — | — | — |

### Regras que precisam ser confirmadas pelo responsável do negócio
- Se o estoquista realmente deve apontar, conferir e configurar produção.
- Se engenharia deve conferir apontamentos ou apenas criar/acompanhar e encaminhar para conferência.
- Se mestre pode registrar movimentações diretas ou apenas solicitar/devolver material.
- Se colaboradores e menor aprendiz podem registrar entrada/saída direta; a recomendação inicial é manter apenas solicitação/devolução, com supervisão.
- Se gestores devem acessar financeiro ou somente aprovar despesas dentro de uma alçada formal.
- Quem pode excluir documentos de compras e quais exclusões exigem dupla aprovação.
- Quais perfis precisam consultar dados de projetos compartilhados e em quais limites.

## 6. Situação das políticas RLS observadas
RLS está habilitado nas tabelas consultadas, mas isso não significa que as regras estejam restritas corretamente.

### Almoxarifado
- `items`: leitura disponível a autenticados; inserção/edição usa helper por perfil; exclusão usa gestor/admin.
- `movements`: inserção usa `can_manage_inventory()`, mas UPDATE e DELETE alcançam qualquer usuário autenticado. **Prioridade crítica:** validar e restringir edição/exclusão de movimentações com regra de autorização e trilha de auditoria.
- `solicitacoes` e `solicitacao_itens`: criação e leitura estão abertas a autenticados; UPDATE é limitado por helper de gestão. Confirmar se cada solicitante deve ver somente suas próprias solicitações ou se a consulta geral é necessária para o fluxo.
- `transferencias`: leitura ampla; criação e atualização dependem do helper de gestão.
- `pedidos_compra` e itens: leitura ampla a autenticados; escrita depende de helper/perfil e exclusão administrativa.
- `cotacao_solicitacoes` e `cotacoes`: políticas mais específicas, com acesso do criador enquanto a solicitação está em estado inicial e acesso a perfis de compras/estoque.

### Compras
O módulo utiliza permissões de pedido de compra, perfil estoquista e condição de criador/status em solicitações de cotação. Há uma exceção de leitura financeira associada a um UUID fixo nas tabelas de cotação; isso deve ser substituído por uma permissão nomeada e dinâmica, após mapear o usuário/necessidade legítima. O UUID não é reproduzido neste relatório.

### Financeiro
- `financeiro_lancamentos`: SELECT/INSERT/UPDATE vinculados a permissões financeiras; INSERT exige gerenciamento financeiro; UPDATE permite gerenciar ou aprovar.
- `financeiro_necessidades`: leitura para financeiro e também uma regra específica para administrador/estoquista consultarem necessidades; criação/alteração vinculadas a gestão/aprovação.
- `financeiro_programacoes`: escrita exige gestão ou programação financeira; leitura exige acesso/gestão/programação.
- A matriz atual concede ao perfil financeiro acesso, gestão, aprovação, programação e conciliação. Recomenda-se avaliar segregação de funções, para que quem cria/edita não seja automaticamente o único aprovador e conciliador.

### Produção
As seis tabelas abaixo têm políticas de INSERT/UPDATE/DELETE para qualquer usuário autenticado, enquanto SELECT usa `usuario_tem_permissao_producao('visualizar')`:
- `producao_apontamentos`
- `producao_apontamento_anexos`
- `producao_apontamento_membros`
- `producao_materiais_projeto`
- `producao_membros`
- `producao_tarefas`

Isso ignora as permissões granulares existentes para lançar, conferir, configurar, administrar membros, anexos e materiais. Não corrigir em massa até testar todos os RPCs e fluxos operacionais.

### RH e ponto
As tabelas consultadas usam `permissao_individual_efetiva` para leitura/escrita. Em geral, o modelo é mais granular que as políticas antigas do estoque e da produção. A inserção/edição de registros de ponto é restrita a gestão/aprovação, enquanto o fluxo de registro próprio precisa ser validado pelos RPCs dedicados.

## 7. Prioridade de correção recomendada
1. **Crítica — Movimentações:** UPDATE/DELETE em `movements` aceitam qualquer usuário autenticado; desenhar regra de edição/cancelamento por permissão, sem permitir alterar histórico livremente.
2. **Crítica — Produção:** remover escrita genérica das seis tabelas e substituir por verificações equivalentes às ações já existentes em `usuario_tem_permissao_producao`, preservando RPCs e fluxos aprovados.
3. **Alta — Solicitações:** avaliar visibilidade por solicitante, gestor e estoque; conferir integridade de `solicitacoes` + itens.
4. **Alta — Perfis:** alinhar padrões de colaborador/menor aprendiz/estoquista/engenharia com o que a tela, RLS e operação realmente permitem.
5. **Alta — Compras:** substituir exceção por UUID fixo por permissão explícita e auditar leitura ampla de pedidos/itens.
6. **Alta — Financeiro:** testar segregação entre lançamento, aprovação, programação e conciliação.
7. **Média — RH/Ponto:** validar fluxos de registro próprio, correção, aprovação e acesso a dados pessoais com contas de teste.

## 8. Plano de testes antes de qualquer migração
Criar/usar contas de teste de cada perfil e testar:
- usuário sem permissão: leitura, INSERT, UPDATE e DELETE negados;
- solicitante: cria e acompanha suas solicitações, sem editar pedido de outro;
- estoquista: executa somente operações de estoque autorizadas;
- mestre: registra apenas as ações formalmente delegadas;
- engenharia: opera produção conforme função, sem acesso financeiro indevido;
- financeiro: separação entre gestão, aprovação, programação e conciliação;
- RH: dados pessoais visíveis somente a quem tem permissão;
- administrador: mantém acesso administrativo integral;
- exceções individuais `permitir` e `negar` prevalecem sobre o padrão, sem contornar a inativação do usuário.

Os testes devem cobrir tanto interface quanto chamadas diretas à API, pois esconder um botão não é controle de segurança.

## 9. Próximo passo técnico
Antes de escrever migrations de RLS, fechar a matriz de negócio acima com o responsável e corrigir o pipeline CI (lockfile desalinhado). Em seguida, implementar uma área por vez, começando por `movements` e pelas seis tabelas de produção, com testes negativos e positivos. Nenhuma política deve ser substituída por um simples bloqueio genérico.
