import { Pool } from 'pg';
import { configuracao } from './config';

export const banco = new Pool({ connectionString: configuracao.urlBanco });
