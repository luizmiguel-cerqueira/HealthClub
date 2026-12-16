import { Pool } from 'pg';
import { configuracao } from './config';

export const banco = new Pool({ connectionString: configuracao.urlBanco, connectionTimeoutMillis: 5000 });

banco.on('error', (erro) => console.error('Conexão com o PostgreSQL interrompida', erro.name));
