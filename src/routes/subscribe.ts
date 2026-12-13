import { Router } from 'express';
import { z } from 'zod';
import { configuracao } from '../config';
import { apenasDigitos, cpfValido } from '../cpf';
import { banco } from '../db';
import { criarAssinatura } from '../services/mercadopago';
import { aplicarSituacao, mapearSituacaoMp } from '../subscribers';

const esquema = z.object({
  nome: z.string().trim().min(5).refine((valor) => valor.split(/\s+/).length >= 2, 'Informe nome e sobrenome.'),
  cpf: z.string().transform(apenasDigitos).refine(cpfValido, 'CPF inválido.'),
  dataNascimento: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Data de nascimento inválida.'),
  email: z.string().trim().email('E-mail inválido.'),
  telefone: z.string().transform(apenasDigitos).refine((valor) => valor.length >= 10 && valor.length <= 13, 'Telefone inválido.'),
  aceite: z.literal(true, 'É preciso aceitar os termos.'),
  tokenCartao: z.string().min(10),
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
    const cadastro = await conexao.query(
      `INSERT INTO clientes (nome, cpf, data_nascimento, email, telefone, data_aceite_termos, versao_termos)
       VALUES ($1,$2,$3,$4,$5,now(),$6)
       ON CONFLICT (cpf) DO UPDATE SET nome = $1, data_nascimento = $3, email = $4, telefone = $5,
         data_aceite_termos = now(), versao_termos = $6, data_atualizacao = now()
       RETURNING id_cliente`,
      [dados.nome, dados.cpf, dados.dataNascimento, dados.email, dados.telefone, configuracao.versaoTermos],
    );
    const contrato = await conexao.query(
      `INSERT INTO assinaturas (id_cliente, id_plano, valor_contratado)
       SELECT $1, id_plano, valor FROM planos
       WHERE nome = 'HealthClub Mensal' AND ativo AND periodicidade = 'mensal' AND valor = 69.90
       RETURNING id_assinatura, valor_contratado`, [cadastro.rows[0].id_cliente],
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
    urlWhatsapp: configuracao.urlGrupoWhatsapp,
  });
});
