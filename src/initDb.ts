import { readFileSync } from 'fs';
import { join } from 'path';
import { banco } from './db';

(async () => {
  const sql = readFileSync(join(__dirname, '..', 'db', 'schema.sql'), 'utf8');
  const migracao = readFileSync(join(__dirname, '..', 'db', 'migrar_portugues.sql'), 'utf8');
  const assinaturas = readFileSync(join(__dirname, '..', 'db', 'migrar_assinaturas.sql'), 'utf8');
  await banco.query(['BEGIN;', migracao, sql, assinaturas, 'COMMIT;'].join('\n'));
  console.log('Banco de dados pronto.');
  await banco.end();
})().catch((erro) => {
  console.error(erro);
  process.exit(1);
});
