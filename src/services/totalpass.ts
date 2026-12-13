import { mkdir, writeFile } from 'fs/promises';
import { dirname } from 'path';
import { configuracao } from '../config';
import { banco } from '../db';
import { avisarOperacao } from './notify';

const celulaCsv = (valor: unknown) => `"${String(valor ?? '').replace(/"/g, '""')}"`;

/** Modo planilha: gera o arquivo completo com todos os assinantes ativos e avisa a operação. */
async function exportarCsv(): Promise<number> {
  const { rows: registros } = await banco.query(
    `SELECT nome, cpf, to_char(data_nascimento, 'DD/MM/YYYY') AS data_nascimento, email, telefone
       FROM clientes JOIN assinaturas USING (id_cliente) WHERE situacao = 'ativa' ORDER BY id_cliente`,
  );
  const cabecalho = 'nome,cpf,data_nascimento,email,telefone';
  const linhas = registros.map((registro) => [registro.nome, registro.cpf, registro.data_nascimento, registro.email, registro.telefone].map(celulaCsv).join(','));
  await mkdir(dirname(configuracao.totalpass.caminhoCsv), { recursive: true });
  await writeFile(configuracao.totalpass.caminhoCsv, [cabecalho, ...linhas].join('\n'), 'utf8');
  await avisarOperacao(
    'HealthClub: base de elegíveis atualizada',
    `${registros.length} assinante(s) ativo(s) em ${configuracao.totalpass.caminhoCsv}. Envie o arquivo à TotalPass.`,
  );
  return registros.length;
}

/** Modo API: ajuste URL, autenticação e corpo ao contrato real da TotalPass. */
async function chamarApi(acao: 'incluir' | 'remover', assinante: Record<string, string>) {
  const resposta = await fetch(configuracao.totalpass.urlApi, {
    method: acao === 'incluir' ? 'POST' : 'DELETE',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${configuracao.totalpass.chaveApi}` },
    body: JSON.stringify({ cpf: assinante.cpf, nome: assinante.nome, data_nascimento: assinante.data_nascimento, email: assinante.email, telefone: assinante.telefone }),
  });
  if (!resposta.ok) throw new Error(`TotalPass respondeu ${resposta.status}`);
}

let emExecucao = false;

export async function processarFila(): Promise<void> {
  if (emExecucao) return;
  emExecucao = true;
  try {
    const { rows: registros } = await banco.query(
      `SELECT q.id_integracao, q.acao, s.cpf, s.nome, to_char(s.data_nascimento, 'YYYY-MM-DD') AS data_nascimento, s.email, s.telefone
         FROM fila_integracao q JOIN clientes s USING (id_cliente)
        WHERE q.destino = 'totalpass' AND q.situacao = 'pendente' ORDER BY q.id_integracao LIMIT 200`,
    );
    if (registros.length === 0) return;

    if (configuracao.totalpass.modo === 'csv') {
      await exportarCsv();
      await banco.query("UPDATE fila_integracao SET situacao = 'concluida', data_conclusao = now() WHERE id_integracao = ANY($1)", [registros.map((registro) => registro.id_integracao)]);
      return;
    }

    for (const registro of registros) {
      try {
        await chamarApi(registro.acao, registro);
        await banco.query("UPDATE fila_integracao SET situacao = 'concluida', data_conclusao = now() WHERE id_integracao = $1", [registro.id_integracao]);
      } catch (erro) {
        await banco.query(
          `UPDATE fila_integracao SET tentativas = tentativas + 1, ultimo_erro = $2,
                 situacao = CASE WHEN tentativas + 1 >= 5 THEN 'falha' ELSE 'pendente' END
           WHERE id_integracao = $1`,
          [registro.id_integracao, (erro as Error).message],
        );
      }
    }
  } finally {
    emExecucao = false;
  }
}
