# HealthClub - Roteiro de Implementação

Última atualização: 2026-12-09

Este documento consolida os requisitos do briefing técnico e compara cada necessidade com o estado atual do projeto.

Legenda:

- `[x]` implementado no projeto atual
- `[~]` parcialmente implementado ou depende de configuração/contrato externo
- `[ ]` ainda pendente

Consulte [o modelo de dados](MODELO_DADOS.md) para as nove tabelas, seus relacionamentos e as regras de migração.

## 1. Visão geral

Objetivo: landing page mobile-first com cadastro, assinatura recorrente do Mercado Pago, ativação da elegibilidade TotalPass, comunidade e número da sorte.

Assinatura: R$ 69,90 por mês.

## 2. Página e experiência

- [x] Landing page responsiva em `public/index.html`.
- [x] Hero com proposta de valor e CTA.
- [x] Seção de benefícios.
- [x] Seção “Como funciona”.
- [x] Checkout integrado na mesma página.
- [x] FAQ.
- [x] Rodapé com dados institucionais básicos.
- [~] Termos de Uso publicados em versão inicial, sujeitos a revisão jurídica.
- [~] Política de Privacidade publicada em versão inicial, sujeita a revisão jurídica.
- [x] Links legais direcionando para páginas próprias.
- [ ] Thank-you page específica após pagamento aprovado.
- [ ] Redirecionamento confirmado para o grupo oficial do WhatsApp.

## 3. Cadastro

- [x] Nome completo.
- [x] CPF.
- [x] Data de nascimento.
- [x] E-mail.
- [x] Telefone/WhatsApp.
- [x] Validação matemática de CPF no backend em `src/cpf.ts`.
- [x] Validação de idade mínima de acordo com a implementação atual.
- [x] Validação básica de e-mail e telefone no backend.
- [x] Checkbox obrigatório de aceite dos termos.
- [~] LGPD: aceite registrado em `data_aceite_termos`, mas faltam política, finalidade e processo de exclusão.
- [ ] Enriquecimento ou validação completa de telefone com DDI/DDD.
- [x] Registro da versão dos Termos de Uso aceitos.

## 4. Banco de dados

- [x] PostgreSQL configurado em `docker-compose.yml`.
- [x] Tabelas `clientes`, `planos` e `assinaturas` criadas em `db/schema.sql`.
- [x] Situação da assinatura: pendente, ativa, pausada, cancelada e falha.
- [x] Identificador da assinatura Mercado Pago.
- [x] Número da sorte e sequência.
- [x] Datas de aceite, ativação, cancelamento e boas-vindas.
- [x] Tabela `notificacoes_recebidas` para recebimento de notificações.
- [x] Tabela `fila_integracao` para sincronização com TotalPass.
- [x] Índices adicionais para consultas operacionais, fila e webhook.
- [ ] Backup criptografado e rotina diária.
- [ ] Controle de acesso, criptografia em repouso e rotinas LGPD.
- [ ] Auditoria administrativa de consultas e alterações.

## 5. Mercado Pago

- [x] SDK carregado na página em `public/app.js`.
- [x] Tokenização dos dados do cartão no frontend.
- [x] Endpoint de assinatura em `src/routes/subscribe.ts`.
- [x] Valor configurado em R$ 69,90.
- [x] Criação da assinatura recorrente no backend.
- [x] Configuração das credenciais por ambiente em `src/config.ts`.
- [~] Webhook em `src/routes/webhook.ts`, mas a chave secreta ainda precisa ser preenchida.
- [~] Chave pública configurável em `/api/config`.
- [~] Credenciais de teste adicionadas apenas como placeholders no `.env` local.
- [ ] Credenciais reais de sandbox e produção.
- [ ] Configuração do plano mensal na conta Mercado Pago.
- [ ] Validação da assinatura do webhook em produção.
- [ ] Habilitação e validação de Pix/boleto, conforme a conta.
- [~] Estrutura de `payment_failed` implementada; validação final depende dos tópicos e payloads reais do Mercado Pago.
- [ ] Conciliação periódica de assinaturas pendentes ou divergentes.

## 6. Webhooks

- [x] Rota `POST /api/webhooks/mercadopago` criada.
- [x] Registros enviados para `notificacoes_recebidas`.
- [~] Tratamento de evento para assinatura/preapproval.
- [~] Tratamento parcial dos estados authorized, paused e cancelled.
- [x] Processamento idempotente por chave única `(tipo_evento, id_recurso_externo)`.
- [~] Validação criptográfica implementada com segredo configurável e janela temporal de 5 minutos; depende da chave real em produção.
- [ ] Consulta da assinatura na API para confirmar a situação.
- [ ] Tratamento dedicado de `payment_failed`.
- [x] Registro de falha e possibilidade de reprocessamento pelo event loop do webhook.
- [ ] Testes com reencontro de webhook duplicado.
- [ ] Testes com cancelamento, pausa, falha e atraso de notificações.

## 7. TotalPass

- [~] Fila de sincronização criada.
- [~] Gatilho de ativação à situação ativa.
- [~] Gatilho de remoção à situação pausada/cancelada.
- [~] Modo planilha/CSV implementado em `src/services/totalpass.ts`.
- [~] Modo API preparado, mas não integrado ao contrato real.
- [~] Exportação dos assinantes ativos em CSV.
- [~] Alerta operacional por e-mail.
- [~] Retry de até cinco tentativas no modo API.
- [ ] Contrato REST corporativo da TotalPass.
- [ ] Endpoints oficiais de ativação e remoção.
- [ ] Autenticação oficial.
- [ ] Payload oficial no formato exigido.
- [ ] Ambiente de homologação da TotalPass.
- [ ] Credenciais de homologação e produção.
- [ ] Confirmação do formato da planilha/SFTP, caso seja lote.
- [ ] Regra do ciclo seguinte para inadimplência/cancelamento.
- [ ] Definição da data final de elegibilidade após cancelamento.
- [ ] Testes com beneficiários fictícios autorizados pela TotalPass.
- [ ] Conciliação entre a situação local e elegibilidade externa.
- [ ] SLA de ativação monitorado.

## 8. Boas-vindas e comunidade

- [~] Estrutura de número da sorte criada.
- [~] Mensagem de boas-vindas por e-mail preparada em `src/services/notify.ts`.
- [~] Mensagem de WhatsApp preparada como log/console quando não há API.
- [~] URL da comunidade configurável em `URL_GRUPO_WHATSAPP`.
- [ ] API oficial de WhatsApp ou provedor contratado.
- [ ] Template aprovado da mensagem de boas-vindas.
- [ ] Thank-you page com botão para o grupo.
- [ ] Confirmação de liberação somente após pagamento aprovado.
- [ ] Auditoria de entregas por WhatsApp/e-mail.
- [ ] Retry de mensagens não entregues.

## 9. Número da sorte

- [x] Campo `numero_sorte` no banco.
- [x] Sequência `sequencia_numero_sorte` criada.
- [x] Restrição de unicidade no banco.
- [~] Geração ligada ao fluxo de ativação.
- [ ] Proibição de mostrar o número para membro não ativo.
- [ ] Auditoria de geração e uso do número.
- [ ] Definição da campanha promocional autorizada.
- [ ] Modalidade jurídica aprovada por advogado/especialista.
- [ ] Nunca utilizar a palavra “rifa” na interface ou comunicação comercial.

## 10. Conformidade jurídica e LGPD

- [~] Aceite obrigatório registrado no banco.
- [ ] Termos de Uso completos.
- [ ] Política de Privacidade completa.
- [ ] Consentimento separado para marketing, se aplicável.
- [ ] Finalidades e bases legais documentadas.
- [ ] Informação sobre compartilhamento com Mercado Pago, TotalPass e WhatsApp.
- [ ] Processo de correção e exclusão de dados.
- [ ] Prazo de retenção definido.
- [ ] Procedimento para atendimento de titular.
- [ ] Proteção reforçada de CPF e dados sensíveis.
- [ ] Registro de incidentes e plano de resposta.

## 11. Campanhas promocionais

- [ ] Validar modalidade antes de qualquer divulgação.
- [ ] Distribuição gratuita registrada no SCPC, se escolhida.
- [ ] Plano de operação e regulamento auditado.
- [ ] Apuração lastreada em resultado da Loteria Federal, se aplicável.
- [ ] Título de capitalização autorizado pela SUSEP, se escolhido.
- [ ] Parceria formal com sociedade de capitalização.
- [ ] Associação do número a membros ativos e adimplentes.
- [ ] Regras públicas de elegibilidade e apuração.
- [ ] Comunicação de prêmios legalmente revisada.

## 12. Testes

- [x] Teste de cadastro com CPF válido.
- [x] Teste de cadastro com CPF inválido.
- [ ] Teste de campos obrigatórios.
- [ ] Teste de aceite obrigatório.
- [ ] Teste de cartão aprovado no sandbox.
- [ ] Teste de cartão recusado no sandbox.
- [ ] Teste de pagamento pendente.
- [ ] Teste de cancelamento pelo painel Mercado Pago.
- [ ] Teste de pausa da assinatura.
- [ ] Reenvio do mesmo webhook.
- [ ] Teste de ativação no modo CSV.
- [ ] Teste de ativação no modo API TotalPass.
- [ ] Teste de remoção no modo CSV/API.
- [ ] Teste de retry após falha.
- [ ] Teste de confirmação de boas-vindas.
- [ ] Teste mobile em navegadores principais.
- [ ] Teste de carga no checkout.
- [ ] Teste de segurança e limites de requisição.

## 13. Produção

- [x] Aplicação Express configurada.
- [x] Health check em `/health`.
- [x] Servidor local executando na porta 3000.
- [x] Banco PostgreSQL executado em Docker no ambiente local.
- [x] Schema inicial aplicado no banco local.
- [ ] Variáveis reais de produção.
- [ ] HTTPS e domínio público.
- [ ] Processo gerenciado com reinício automático.
- [ ] PostgreSQL gerenciado ou com volume persistente e backup.
- [ ] Logs centralizados.
- [ ] Monitoramento e alertas.
- [ ] Secret manager ou armazenamento seguro de credenciais.
- [ ] Rotina de deploy.
- [ ] Plano de rollback.

## 14. Indicadores

- [ ] Taxa de conversão da página.
- [ ] Taxa de aprovação do checkout.
- [ ] Tempo de ativação da TotalPass.
- [ ] Taxa de inadimplência.
- [ ] Churn mensal.
- [~] Falhas de webhook contabilizadas no health check e registradas em `notificacoes_recebidas`.
- [ ] Falhas de sincronização TotalPass.
- [ ] Entrega de e-mail e WhatsApp.
- [ ] Eventos pendentes na fila.

## 15. Arquivos principais do projeto

- `README.md`: instruções básicas de execução.
- `package.json`: scripts e dependências.
- `docker-compose.yml`: PostgreSQL.
- `db/schema.sql`: tabelas e sequência.
- `src/config.ts`: configurações e variáveis.
- `src/server.ts`: servidor Express e health check.
- `src/cpf.ts`: validação de CPF.
- `src/routes/subscribe.ts`: criação da assinatura.
- `src/routes/webhook.ts`: tratamento de notificações.
- `src/services/totalpass.ts`: fila e integração TotalPass.
- `src/services/notify.ts`: e-mail e WhatsApp.
- `public/index.html`: interface da landing page.
- `public/app.js`: interação e tokenização Mercado Pago.

## 16. Próxima sequência recomendada

1. Obter contrato técnico e credenciais da TotalPass.
2. Obter credenciais reais do Mercado Pago em sandbox.
3. Completar webhook com validação criptográfica e testes.
4. Completar integração da TotalPass em homologação.
5. Conectar thank-you page e WhatsApp.
6. Produzir Termos de Uso e Política de Privacidade.
7. Executar testes sandbox.
8. Revisar segurança e LGPD.
9. Publicar em produção.
10. Monitorar os indicadores.
