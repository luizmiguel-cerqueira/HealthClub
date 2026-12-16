import { Router } from 'express';
import { z } from 'zod';
import { configuracao } from '../config';
import { dadosCliente } from '../cliente';
import { lerSessao } from '../sessao';
import { banco } from '../db';
import { criarAssinatura } from '../services/mercadopago';
import { aplicarSituacao, mapearSituacaoMp } from '../subscribers';

const esquema = dadosCliente.extend({
  tokenCartao: z.string().min(10).max(512),
  // O checkout anterior enviava o plano fixo sem um campo de preço.
  valorAnunciado: z.number().positive().default(69.90),
});

export const rotasAssinatura = Router();

rotasAssinatura.post('/', async (requisicao, resposta) => {
  const validacao = esquema.safeParse(requisicao.body);
  if (!validacao.success) {
    return resposta.status(400).json({ erro: validacao.error.issues[0]?.message ?? 'Dados inválidos.' });
  }
  const dados = validacao.data;

  const conexao = await banco.connect();
  let id: number;
  let valor: number;
  try {
    await conexao.query('BEGIN');
    const hash = lerSessao(requisicao);
    const cadastro = hash
      ? await conexao.query(
        `UPDATE clientes SET data_aceite_termos = now(), versao_termos = $4, data_atualizacao = now()
           WHERE sessao_hash = $1 AND sessao_expira_em > now() AND cpf = $2 AND lower(email) = $3
           RETURNING id_cliente`,
        [hash, dados.cpf, dados.email, configuracao.versaoTermos],
      )
      : await conexao.query(
        `INSERT INTO clientes (nome, cpf, data_nascimento, email, telefone, data_aceite_termos, versao_termos)
           SELECT $1, $2, $3, $4, $5, now(), $6
           WHERE NOT EXISTS (SELECT FROM clientes WHERE lower(email) = $4)
           ON CONFLICT (cpf) DO NOTHING RETURNING id_cliente`,
        [dados.nome, dados.cpf, dados.dataNascimento, dados.email, dados.telefone, configuracao.versaoTermos],
      );
    if (!cadastro.rowCount) {
      await conexao.query('ROLLBACK');
      return resposta.status(409).json({ erro: 'Entre na conta correspondente ao CPF e ao e-mail para assinar.' });
    }
    const contrato = await conexao.query(
      `INSERT INTO assinaturas (id_cliente, id_plano, valor_contratado)
       SELECT $1, id_plano, valor FROM planos
       WHERE nome = 'HealthClub Mensal' AND ativo AND periodicidade = 'mensal' AND valor = $2
       RETURNING id_assinatura, valor_contratado`, [cadastro.rows[0].id_cliente, dados.valorAnunciado],
    );
    if (!contrato.rowCount) {
      await conexao.query('ROLLBACK');
      return resposta.status(409).json({ erro: 'Plano indisponível pelo valor anunciado.' });
    }
    id = Number(contrato.rows[0].id_assinatura);
    valor = Number(contrato.rows[0].valor_contratado);
    await conexao.query('COMMIT');
  } catch (erro) {
    await conexao.query('ROLLBACK');
    if ((erro as { constraint?: string }).constraint === 'assinatura_em_andamento') {
      return resposta.status(409).json({ erro: 'Este CPF já possui uma assinatura em andamento.' });
    }
    throw erro;
  } finally {
    conexao.release();
  }

  let mp;
  try {
    mp = await criarAssinatura({ idAssinatura: id, valor, email: dados.email, tokenCartao: dados.tokenCartao });
  } catch (erro) {
    console.error('Falha ao criar assinatura no Mercado Pago:', (erro as Error).message);
    await banco.query("UPDATE assinaturas SET situacao = 'falha', data_atualizacao = now() WHERE id_assinatura = $1", [id]);
    return resposta.status(402).json({ erro: 'Pagamento não aprovado. Confira os dados do cartão ou tente outro.' });
  }

  await banco.query('UPDATE assinaturas SET id_assinatura_mercado_pago = $2 WHERE id_assinatura = $1', [id, mp.id]);
  const assinante = await aplicarSituacao(id, mapearSituacaoMp(mp.situacao));

  resposta.json({
    ok: true,
    situacao: assinante?.situacao ?? 'pendente',
    numeroSorte: assinante?.numero_sorte ?? null,
    urlWhatsapp: assinante?.situacao === 'ativa' ? configuracao.urlGrupoWhatsapp : '',
  });
});
