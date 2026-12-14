# HealthClub — ponto de retomada de 14/12/2026

A interface principal está em `public/`. A home usa o novo visual e aponta para `conta.html` (acesso e pagamento simulados). O painel em `admin.html` também usa dados fictícios. O checkout com cartão integrado ao Mercado Pago fica em `assinar.html`, acessível pelo rodapé. O script do menu está em `inicio.js` para respeitar a política de segurança do servidor.

O comando `npm run db:init` cria a estrutura e `npm run db:dados` cadastra o plano separadamente.

## Ambiente local

- Node.js, TypeScript, Express 5 e PostgreSQL 19 em 127.0.0.1, porta 5433. Banco e usuário da aplicação chamados `healthclub`. O PostgreSQL 18 é outra instância. O Docker é opcional e usa outra porta.
- A conexão fica em `URL_BANCO` no arquivo local `.env`. Preserve esse arquivo. O `.env.example` contém exemplos. As variáveis internas foram traduzidas para português. PORT, NODE_ENV e campos exigidos pelos provedores mantêm seus nomes.
- Execute `npm run dev` para iniciar a aplicação local. Consulte `/health` na porta 3000. Não é preciso recriar o banco para retomar.

## Estado verificado

- O plano HealthClub Mensal de R$ 69,90 estava cadastrado. Os registros fictícios do teste inicial foram removidos. A verificação final encontrou zero clientes, pagamentos, tarefas e notificações.
- [MODELO_DADOS.md](MODELO_DADOS.md) descreve clientes, planos, assinaturas, pagamentos, historico_assinaturas, notificacoes_recebidas, fila_integracao, campanhas e numeros_sorte. Consulte também [db/schema.sql](db/schema.sql), [README.md](README.md), [IMPLEMENTACAO.md](IMPLEMENTACAO.md) e o briefing em PDF.
- CPF único, uma assinatura ativa ou pendente por cliente, histórico por gatilho e número da sorte permanente. A autorização ativa a assinatura. A cobrança é registrada separadamente. O preço anunciado ainda é fixo na página e validado no servidor.
- Compilação e sete testes unitários passaram. Um ensaio separado com serviços simulados verificou cadastro, ativação, cobrança repetida sem duplicação, cancelamento e fila. Para testes de integração, use um banco ou esquema isolado e confira o destino em todas as conexões.

## Próximos passos sugeridos

1. Homologar o fluxo do Mercado Pago com credenciais de teste, incluindo recusas, reenvios e cancelamentos. Conferir datas de pagamento, próxima cobrança e forma de pagamento, que ainda podem ficar vazias.
2. Confirmar o processo da TotalPass. O modo CSV gera a lista e requer envio manual. A API depende do contrato do provedor. A estrutura de campanhas existe e a execução de sorteios está pendente.
3. Preparar a futura implantação no Google Cloud Run com Cloud SQL para PostgreSQL. Ainda não houve implantação. Planejar credenciais distintas, armazenamento persistente dos CSVs e execução da fila, hoje acionada por um temporizador no servidor.
