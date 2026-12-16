# HealthClub — ponto de retomada de 15/12/2026

## Ambiente local

- A aplicação original está em `HealthClub`. O [protótipo Unslop](https://github.com/luizmiguel-cerqueira/HealthClub-Unslop) fica em um repositório separado e usa dados fictícios.
- O PostgreSQL 19 do Windows atende em `127.0.0.1:5432`, banco `healthclub`, esquema `public`. Preserve o arquivo local `.env`. O Docker é opcional e disputa a mesma porta.
- Abra [o site local](http://localhost:3000/) com o servidor em execução. Para iniciá-lo, use `npm run dev` ou `npm run build` e `npm start`. Consulte `/health` para verificar a conexão.
- O esquema do projeto já foi aplicado. `npm run db:init` atualiza a estrutura. `npm run db:dados` cadastra o plano oficial apenas se estiver ausente.

## Aplicação

- As nove tabelas estão descritas em [MODELO_DADOS.md](MODELO_DADOS.md). A tabela `clientes` inclui proteção de senha e uma sessão por cliente. A nova interface usa as rotas descritas no [README](README.md).
- O plano, o cadastro, o login, o histórico do titular e o painel administrativo usam o banco local. O painel é de consulta e exige `CHAVE_ADMIN`. O GitHub Pages não executa a API.
- O checkout oferece Pix por mensalidade e cartão. A tabela `pagamentos` armazena a referência única da ordem e os campos de acompanhamento do Pix. O script `db/schema.sql` contém as alterações já aplicadas no banco local.
- O ambiente local usa credenciais de teste do Mercado Pago. A confirmação via consulta direta funciona sem webhook. Uma ordem de teste no provedor teve o valor e a referência conferidos fora do PostgreSQL. O retorno passou de processamento a aprovação sem QR disponível nas duas consultas.
- A validação local evitou gravações de clientes, contratos e pagamentos fictícios. O único dado inicial inserido foi o próprio plano do projeto.

## Próximos passos sugeridos

1. Conferir em ambiente autorizado o QR em espera, a expiração e a reabertura pela conta. Antes de receber em produção, preparar credenciais de produção, chave Pix na conta recebedora, HTTPS e webhook de Order conforme o README.
2. Confirmar o processo da TotalPass. O modo CSV gera a lista e requer envio manual. A API depende do contrato do provedor. A estrutura de campanhas existe e a execução de sorteios está pendente.
3. Preparar a futura implantação no Google Cloud Run com Cloud SQL para PostgreSQL. Ainda não houve implantação. Planejar credenciais distintas, armazenamento persistente dos CSVs e execução da fila, hoje acionada por um temporizador no servidor.
