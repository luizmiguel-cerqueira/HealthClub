# HealthClub

O Express publica o site, a área do cliente e o painel administrativo e conecta as três interfaces ao PostgreSQL. Para cadastrar clientes e consultar assinaturas, abra o site pelo servidor. O GitHub Pages publica somente arquivos estáticos.

## Como rodar no seu computador

Use Node.js 20 ou superior e PostgreSQL. Se já tiver um `.env`, preserve-o. Em uma instalação nova, copie `.env.example` para `.env` e preencha `URL_BANCO` e `URL_APLICACAO`. Por padrão, o servidor de desenvolvimento aceita conexões locais na porta 3000.

```bash
npm ci
npm run db:init
npm run db:dados
npm run dev
```

Use `npm run db:init` na instalação e ao atualizar o esquema. O comando preserva as linhas existentes e adiciona os campos de acesso a `clientes`. O comando `npm run db:dados` cadastra o plano oficial HealthClub Mensal de R$ 69,90 se ainda não existir. Ele preserva alterações posteriores no preço do plano.

Nesta máquina, o PostgreSQL 19 do Windows atende em `127.0.0.1:5432`. Para usar o Docker em outra instalação, configure `POSTGRES_PASSWORD` com a mesma senha da URL do banco e execute `docker compose up -d db` antes de iniciar o esquema. Use apenas uma instância por porta.

## Páginas e dados

- [Página inicial](http://localhost:3000/) mostra o valor mensal do plano ativo.
- [Criar conta](http://localhost:3000/conta.html#cadastro) grava os dados em `clientes` com aceite dos termos e senha protegida por scrypt. O CPF é único. O acesso usa e-mail e senha de 12 a 128 caracteres.
- [Minha conta](http://localhost:3000/conta.html#entrar) exibe a situação da assinatura, o número da sorte e os pagamentos do titular. Cada cliente tem uma sessão de até sete dias. Um novo login substitui a sessão anterior. O logout invalida a sessão no banco. Registros antigos sem senha precisam de confirmação de titularidade antes de receber acesso.
- [Administração](http://localhost:3000/admin.html) permite consultar totais, clientes, assinaturas, pagamentos e planos. Defina uma chave longa e aleatória em `CHAVE_ADMIN` no servidor. Sem ela, o painel fica desativado. A chave só permanece em memória no navegador enquanto o painel está aberto.
- [Assinatura](http://localhost:3000/assinar.html) usa o cadastro da sessão e o preço publicado. O Pix usa `MP_TOKEN_ACESSO`. Para oferecer cartão, preencha também `MP_CHAVE_PUBLICA`. Em produção, configure também `MP_SEGREDO_WEBHOOK`. Enquanto o pagamento estiver indisponível, os outros recursos continuam funcionando.

## API

- `GET /health` verifica o acesso à fila e às notificações.
- `GET /api/config` retorna `plano`, `chavePublicaMp`, `pixHabilitado` e `pixTeste`. O plano é nulo quando indisponível.
- `POST /api/conta/cadastro` recebe nome, cpf, dataNascimento, email, telefone, aceite e senha. `POST /api/conta/entrar` recebe email e senha. Ambos criam o cookie HttpOnly de sessão.
- `GET /api/conta/sessao` consulta a conta autenticada. `POST /api/conta/sair` recebe um objeto JSON vazio e remove a sessão.
- `GET /api/admin` e as rotas `/clientes`, `/assinaturas`, `/pagamentos` e `/planos` sob esse prefixo exigem autenticação Bearer. As listas aceitam busca, situacao e pagina.
- `POST /api/pix` exige a sessão do titular, aceite e valorAnunciado. Gera ou recupera a cobrança. `GET /api/pix` consulta o Pix do titular. Os dois retornam o campo `pix` com a situação e, quando disponíveis, valor, codigo, imagem e expiraEm.
- `POST /api/subscribe` recebe os campos do cadastro exceto senha, mais tokenCartao e valorAnunciado. O servidor confere o preço no banco antes de contratar. Clientes da API anterior que omitem o valor continuam limitados a R$ 69,90. Um cadastro existente só pode ser usado com a sessão do titular.

Veja os detalhes no [modelo de dados](MODELO_DADOS.md).

## Pix por mensalidade

O associado escolhe Pix, lê o valor e aceita os termos antes de gerar uma cobrança. A página mostra o QR Code e o Pix Copia e Cola quando o provedor os disponibiliza. O titular pode retomar o pagamento em Minha conta. Nenhuma ordem é criada ao visitar uma página.

1. O servidor reserva uma assinatura pendente e um pagamento em uma transação do PostgreSQL. A referência única do pagamento serve também de chave de idempotência no [Checkout Transparente com Orders](https://www.mercadopago.com.br/developers/pt/docs/checkout-api-orders/payment-integration/websites/pix). Uma repetição após falha de rede reutiliza a referência.
2. A página consulta a situação a cada dez segundos enquanto estiver aberta. O servidor revisa as pendências em segundo plano, além de processar notificações assinadas. A consulta usa o Access Token do servidor. O backend confere a referência, os identificadores, a forma de pagamento e o valor creditado antes de liberar acesso.
3. O Pix de produção libera uma mensalidade após a confirmação. A próxima data é calculada pelo calendário de São Paulo. No vencimento, a assinatura é pausada. O associado escolhe renovar e autoriza outro Pix. Não há débito automático.

Em desenvolvimento, use [credenciais de teste](https://www.mercadopago.com.br/developers/pt/docs/checkout-api-orders/create-application) e mantenha `NODE_ENV=development`. O servidor confere o tipo da conta no Mercado Pago antes de criar a ordem. O checkout identifica o ambiente de teste. O Pix de teste não libera benefícios, não dispara boas-vindas e fica fora do faturamento. O Mercado Pago pode concluir uma [ordem de teste](https://www.mercadopago.com.br/developers/pt/docs/checkout-api-orders/integration-test/pix) sem exibir um QR pagável.

Para receber de verdade, cadastre uma chave Pix na conta recebedora do Mercado Pago, configure as credenciais de produção e `NODE_ENV=production` em servidor HTTPS com webhook assinado. A chave Pix do recebedor não precisa ser cadastrada no código. Use bancos separados para desenvolvimento e produção.

## Cartão e benefícios

1. A página (`public/assinar.html`) valida os dados e gera o token do cartão no navegador com o SDK do Mercado Pago. Os dados do cartão nunca passam pelo nosso servidor.
2. `POST /api/subscribe` valida tudo de novo (inclusive o CPF), vincula o titular e cria a assinatura mensal no Mercado Pago pelo valor confirmado.
3. `POST /api/webhooks/mercadopago` recebe os avisos do Mercado Pago (assinatura e cobranças de cada ciclo), confere a assinatura do aviso e atualiza a situação: `authorized` vira `ativa`, `paused` e `cancelled` tiram o acesso.
4. Ao **ativar**: gera o número da sorte sequencial (uma única vez por CPF), coloca o CPF na fila da TotalPass e envia as boas-vindas.
5. Ao **pausar ou cancelar**: coloca a remoção do CPF na fila da TotalPass.
6. A cada minuto, `src/services/totalpass.ts` processa a fila:
   - `TOTALPASS_MODO=csv`: gera `exports/totalpass-elegiveis.csv` com todos os ativos e avisa o `EMAIL_OPERACAO`.
   - `TOTALPASS_MODO=api`: chama a API da TotalPass (ajuste URL e corpo ao contrato real, em `chamarApi`).

## Configurar o webhook no Mercado Pago

Na [configuração de webhooks](https://www.mercadopago.com.br/developers/pt/docs/checkout-api-orders/notifications), cadastre `https://SEU-DOMINIO/api/webhooks/mercadopago` e marque **Order (Mercado Pago)** para Pix e **Planos e assinaturas** para cartão. Guarde a assinatura secreta do ambiente correto em `MP_SEGREDO_WEBHOOK`. Sem esse segredo, as notificações ficam desativadas. Em desenvolvimento, a consulta direta de Pix continua funcionando.

## Pendências que dependem de você

- **TotalPass:** confirmar com o gerente de contas se há API de elegibilidade em tempo real ou envio por planilha/SFTP, e ajustar `src/services/totalpass.ts`. Não há envio por SFTP implementado.
- **Regra de saída:** hoje, cancelar ou pausar remove o CPF na próxima execução da fila. O briefing fala em remover "no ciclo seguinte"; se o assinante deve manter o acesso até o fim do mês pago, é preciso guardar a data de fim do ciclo.
- O pagamento por boleto ainda não está integrado.
- **Textos legais:** Termos de Uso e Política de Privacidade (LGPD). Revise os textos em `public/termos.html` e `public/privacidade.html` antes da publicação.
- **Link do grupo do WhatsApp** (`URL_GRUPO_WHATSAPP`) e provedor de WhatsApp (`WHATSAPP_URL_API`). Sem ele, as boas-vindas por WhatsApp aparecem só no console.
- **Sorteios:** o sistema só gera o número da sorte. A promoção em si precisa seguir a Lei 5.768/1971 (autorização da SPA/MF ou título de capitalização). Nunca use a palavra "rifa" na página.
- **LGPD:** CPF e data de nascimento ficam em texto no banco. Em produção, use disco criptografado, backups protegidos e acesso restrito.

## Testes sugeridos (sandbox do Mercado Pago)

Cartão aprovado, cartão recusado, cancelamento da assinatura pelo painel e reenvio do mesmo webhook (cada entrega é registrada e a mesma cobrança atualiza um único pagamento). Use os cartões de teste da documentação do Mercado Pago.

## Produção

`npm run build` e `npm start`. Defina `NODE_ENV=production` (isso torna a assinatura do webhook obrigatória), use HTTPS e coloque `URL_APLICACAO` com o domínio real.
