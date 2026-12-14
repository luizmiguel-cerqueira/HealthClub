# HealthClub

Landing page com checkout de assinatura recorrente (Mercado Pago), fila de integração com a TotalPass, número da sorte e boas-vindas para a comunidade. Stack: TypeScript, Node.js (Express 5), PostgreSQL.

## Como rodar no seu computador

Pré-requisitos: Node.js 20 ou mais novo e PostgreSQL local ou via Docker.

```bash
npm install
# Apenas na primeira instalação, copie .env.example para .env e ajuste as credenciais.
docker compose up -d        # somente se usar o banco do Docker
npm run db:init             # cria a estrutura sem dados
npm run db:dados            # opcional, cadastra o plano para testar assinaturas
npm run dev                 # http://localhost:3000
```

Preencha no `.env` ao menos `MP_TOKEN_ACESSO` e `MP_CHAVE_PUBLICA` (credenciais de **teste** do Mercado Pago).

Veja as nove tabelas e seus relacionamentos no [modelo de dados](MODELO_DADOS.md).

## Interface principal

O Express publica os arquivos de `public/`. A [página inicial](public/index.html) usa a identidade visual em dourado e marinho.

- `/` abre a página inicial.
- `/conta.html#entrar` e `/conta.html#cadastro` abrem o fluxo demonstrativo de acesso e pagamento. Use apenas dados fictícios.
- `/admin.html` abre o painel com dados locais de exemplo. As alterações não são gravadas no banco.
- `/assinar.html` mantém o formulário integrado ao Mercado Pago via `/api/subscribe`. O link “Assinar com Mercado Pago” fica no rodapé da página inicial. Para testar, use o servidor com as credenciais de teste do provedor.

## Configuração do banco

No PostgreSQL 19 desta máquina, URL_BANCO aponta para 127.0.0.1 na porta 5433. O exemplo usa a porta 5432 do Docker. Mantenha as credenciais locais no arquivo .env.

Defina `URL_BANCO` e execute `npm run db:init` para criar as nove tabelas vazias com `db/schema.sql`. O comando preserva os dados existentes. Para habilitar a contratação, execute `npm run db:dados` separadamente. O arquivo `db/dados_iniciais.sql` cadastra o plano HealthClub Mensal de R$ 69,90 sem sobrescrever um plano de mesmo nome.

Os caminhos HTTP foram mantidos. Clientes externos precisam usar os novos campos JSON.

- GET /api/config devolve chavePublicaMp.
- POST /api/subscribe recebe nome, cpf, dataNascimento, email, telefone, aceite e tokenCartao. Retorna ok, situacao, numeroSorte e urlWhatsapp. Erros da aplicação usam erro.
- GET /health informa fila e notificacoes, com contagens em pendente e falha.
- O webhook mantém o formato exigido pelo Mercado Pago.

## Como funciona

1. A página (`public/assinar.html`) valida os dados e gera o token do cartão no navegador com o SDK do Mercado Pago. Os dados do cartão nunca passam pelo nosso servidor.
2. `POST /api/subscribe` valida tudo de novo (inclusive o CPF), grava o assinante e cria a assinatura mensal de R$ 69,90 no Mercado Pago.
3. `POST /api/webhooks/mercadopago` recebe os avisos do Mercado Pago (assinatura e cobranças de cada ciclo), confere a assinatura do aviso e atualiza a situação: `authorized` vira `ativa`, `paused` e `cancelled` tiram o acesso.
4. Ao **ativar**: gera o número da sorte sequencial (uma única vez por CPF), coloca o CPF na fila da TotalPass e envia as boas-vindas.
5. Ao **pausar ou cancelar**: coloca a remoção do CPF na fila da TotalPass.
6. A cada minuto, `src/services/totalpass.ts` processa a fila:
   - `TOTALPASS_MODO=csv`: gera `exports/totalpass-elegiveis.csv` com todos os ativos e avisa o `EMAIL_OPERACAO`.
   - `TOTALPASS_MODO=api`: chama a API da TotalPass (ajuste URL e corpo ao contrato real, em `chamarApi`).

## Configurar o webhook no Mercado Pago

No painel de desenvolvedores, em Webhooks, cadastre `https://SEU-DOMINIO/api/webhooks/mercadopago` com os eventos **Planos e assinaturas** (assinatura e pagamentos recorrentes). Copie a chave secreta para `MP_SEGREDO_WEBHOOK`. Em desenvolvimento, use um túnel (ngrok ou similar) para expor a porta 3000.

## Pendências que dependem de você

- **TotalPass:** confirmar com o gerente de contas se há API de elegibilidade em tempo real ou envio por planilha/SFTP, e ajustar `src/services/totalpass.ts`. Não há envio por SFTP implementado.
- **Regra de saída:** hoje, cancelar ou pausar remove o CPF na próxima execução da fila. O briefing fala em remover "no ciclo seguinte"; se o assinante deve manter o acesso até o fim do mês pago, é preciso guardar a data de fim do ciclo.
- **Pix e boleto:** esta versão aceita só cartão de crédito. Assinatura recorrente por Pix/boleto depende do que a sua conta do Mercado Pago oferece.
- **Textos legais:** Termos de Uso e Política de Privacidade (LGPD). Revise os textos em `public/termos.html` e `public/privacidade.html` antes da publicação.
- **Link do grupo do WhatsApp** (`URL_GRUPO_WHATSAPP`) e provedor de WhatsApp (`WHATSAPP_URL_API`). Sem ele, as boas-vindas por WhatsApp aparecem só no console.
- **Sorteios:** o sistema só gera o número da sorte. A promoção em si precisa seguir a Lei 5.768/1971 (autorização da SPA/MF ou título de capitalização). Nunca use a palavra "rifa" na página.
- **LGPD:** CPF e data de nascimento ficam em texto no banco. Em produção, use disco criptografado, backups protegidos e acesso restrito.

## Testes sugeridos (sandbox do Mercado Pago)

Cartão aprovado, cartão recusado, cancelamento da assinatura pelo painel e reenvio do mesmo webhook (cada entrega é registrada e a mesma cobrança atualiza um único pagamento). Use os cartões de teste da documentação do Mercado Pago.

## Produção

`npm run build` e `npm start`. Defina `NODE_ENV=production` (isso torna a assinatura do webhook obrigatória), use HTTPS e coloque `URL_APLICACAO` com o domínio real.
