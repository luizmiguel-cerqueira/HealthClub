import { readFileSync } from 'fs';
import { join } from 'path';
import 'dotenv/config';
import { Client } from 'pg';

(async () => {
  if (!process.env.URL_BANCO) throw new Error('Defina URL_BANCO antes de executar o script.');
  const arquivo = process.argv.includes('--dados') ? 'dados_iniciais.sql' : 'schema.sql';
  const sql = readFileSync(join(__dirname, '..', 'db', arquivo), 'utf8');
  const conexao = new Client({ connectionString: process.env.URL_BANCO });
  await conexao.connect();
  try {
    await conexao.query(['BEGIN;', sql, 'COMMIT;'].join('\n'));
    console.log(arquivo, 'executado com sucesso.');
  } finally {
    await conexao.end();
  }
})().catch((erro) => {
  console.error(erro);
  process.exit(1);
});
