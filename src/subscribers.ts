import { PoolClient } from 'pg';
import { banco } from './db';
import { enviarBoasVindas } from './services/notify';

export type Situacao = 'pendente' | 'ativa' | 'pausada' | 'cancelada' | 'falha';

export const mapearSituacaoMp = (situacaoMp: string): Situacao => {
  if (situacaoMp === 'authorized') return 'ativa';
  if (situacaoMp === 'paused') return 'pausada';
  if (situacaoMp === 'cancelled') return 'cancelada';
  if (['failed', 'rejected', 'expired'].includes(situacaoMp)) return 'falha';
  return 'pendente';
};

// O chamador controla a transação. No Pix, pagamento e concessão de acesso são atômicos.
export async function alterarSituacao(conexao: PoolClient, id: number, novaSituacao: Situacao) {
  const resultado = await conexao.query(`SELECT a.*, c.nome, c.email, c.telefone, n.numero AS numero_sorte
     FROM assinaturas a JOIN clientes c USING (id_cliente)
     LEFT JOIN numeros_sorte n ON n.id_cliente = c.id_cliente AND n.id_campanha IS NULL
     WHERE a.id_assinatura = $1 FOR UPDATE OF a, c`, [id]);
  const assinante = resultado.rows[0];
  if (!assinante) return null;
  const situacaoAnterior = assinante.situacao as Situacao;
  if (situacaoAnterior === novaSituacao) return { ...assinante, alterou: false };
  let numeroSorte: number | null = assinante.numero_sorte;
  if (novaSituacao === 'ativa' && numeroSorte == null) {
    const sorte = await conexao.query(
      'INSERT INTO numeros_sorte (id_cliente) VALUES ($1) RETURNING numero', [assinante.id_cliente],
    );
    numeroSorte = sorte.rows[0].numero;
  }
  const atualizacao = await conexao.query(
    `UPDATE assinaturas SET situacao = $2,
       data_ativacao = CASE WHEN $2 = 'ativa' AND data_ativacao IS NULL THEN now() ELSE data_ativacao END,
       data_cancelamento = CASE WHEN $2 = 'cancelada' THEN now() ELSE data_cancelamento END,
       data_atualizacao = now()
     WHERE id_assinatura = $1 RETURNING *`,
    [id, novaSituacao],
  );
  if (novaSituacao === 'ativa') await conexao.query("INSERT INTO fila_integracao (id_cliente, acao) VALUES ($1, 'incluir')", [assinante.id_cliente]);
  if (situacaoAnterior === 'ativa') await conexao.query("INSERT INTO fila_integracao (id_cliente, acao) VALUES ($1, 'remover')", [assinante.id_cliente]);
  return { ...assinante, ...atualizacao.rows[0], numero_sorte: numeroSorte, alterou: true };
}

export async function avisarAtivacao(registro: Awaited<ReturnType<typeof alterarSituacao>>) {
  if (!registro?.alterou || registro.situacao !== 'ativa' || registro.data_envio_boas_vindas) return;
  try {
    await enviarBoasVindas(registro);
    await banco.query('UPDATE assinaturas SET data_envio_boas_vindas = now() WHERE id_assinatura = $1', [registro.id_assinatura]);
  } catch {
    console.error('Falha ao enviar boas-vindas.');
  }
}

export async function aplicarSituacao(id: number, novaSituacao: Situacao) {
  const conexao = await banco.connect();
  let registro;
  try {
    await conexao.query('BEGIN');
    registro = await alterarSituacao(conexao, id, novaSituacao);
    await conexao.query('COMMIT');
  } catch (erro) {
    await conexao.query('ROLLBACK');
    throw erro;
  } finally {
    conexao.release();
  }
  await avisarAtivacao(registro);
  return registro;
}
