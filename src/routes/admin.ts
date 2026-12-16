import { createHash, timingSafeEqual } from 'node:crypto';
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { configuracao } from '../config';
import { banco } from '../db';

export const rotasAdmin = Router();

const limitarTentativas = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  message: { erro: 'Muitas tentativas. Aguarde 15 minutos para tentar novamente.' },
});

const resumoChave = (valor: string) => createHash('sha256').update(valor).digest();

rotasAdmin.use((requisicao, resposta, proximo) => {
  resposta.set('Cache-Control', 'no-store');
  if (!configuracao.chaveAdmin) {
    return resposta.status(503).json({ erro: 'O acesso administrativo está desativado no servidor.' });
  }

  const chave = /^Bearer (\S+)$/i.exec(requisicao.get('Authorization') ?? '')?.[1] ?? '';
  if (timingSafeEqual(resumoChave(chave), resumoChave(configuracao.chaveAdmin))) {
    return proximo();
  }
  return limitarTentativas(requisicao, resposta, (erro) => {
    if (erro) return proximo(erro);
    resposta.status(401).json({ erro: 'Chave administrativa inválida.' });
  });
});

const assinaturaReal = `NOT EXISTS (SELECT FROM pagamentos t WHERE t.id_assinatura = a.id_assinatura AND t.pix_teste)`;

// Uma cobrança pode vencer entre duas notificações do provedor.
const situacaoPagamento = `CASE WHEN p.situacao = 'pendente'
  AND p.data_vencimento < (now() AT TIME ZONE 'America/Sao_Paulo')::date
  THEN 'vencido' ELSE p.situacao END`;

const pagamentos = `SELECT c.id_cliente, c.nome, a.id_assinatura, p.id_pagamento,
  p.valor, p.valor_pago, p.data_vencimento::text AS vencimento,
  (p.data_pagamento AT TIME ZONE 'America/Sao_Paulo')::date::text AS pagamento,
  p.forma_pagamento AS forma, ${situacaoPagamento} AS situacao
  FROM (SELECT * FROM pagamentos WHERE NOT pix_teste) p JOIN assinaturas a USING (id_assinatura) JOIN clientes c USING (id_cliente)`;

rotasAdmin.get('/', async (_requisicao, resposta) => {
  const [resumo, meses, abertas] = await Promise.all([
    banco.query(`SELECT
      (SELECT COUNT(*) FROM clientes) AS clientes,
      (SELECT COUNT(*) FROM assinaturas a WHERE situacao = 'ativa' AND ${assinaturaReal}) AS ativas,
      (SELECT COUNT(*) FROM assinaturas a WHERE situacao = 'pendente' AND ${assinaturaReal}) AS pendentes,
      (SELECT COUNT(*) FROM assinaturas a WHERE situacao = 'falha' AND ${assinaturaReal}) AS falhas,
      COALESCE(SUM(COALESCE(p.valor_pago, p.valor)) FILTER (WHERE p.situacao = 'aprovado'), 0) AS aprovados,
      COUNT(*) FILTER (WHERE p.situacao IN ('pendente','vencido')) AS abertas,
      COUNT(*) FILTER (WHERE ${situacaoPagamento} = 'vencido') AS vencidos,
      COUNT(*) FILTER (WHERE p.situacao = 'recusado') AS recusados
      FROM pagamentos p WHERE NOT p.pix_teste`),
    banco.query(`WITH calendario AS (
        SELECT date_trunc('month', now() AT TIME ZONE 'America/Sao_Paulo') - i * interval '1 month' AS inicio
        FROM generate_series(0,5) AS i
      )
      SELECT to_char(inicio, 'YYYY-MM') AS mes, COUNT(c.id_cliente)::int AS cadastros
      FROM calendario LEFT JOIN clientes c
        ON c.data_cadastro >= (inicio AT TIME ZONE 'America/Sao_Paulo')
       AND c.data_cadastro < ((inicio + interval '1 month') AT TIME ZONE 'America/Sao_Paulo')
      GROUP BY inicio ORDER BY inicio`),
    banco.query(`${pagamentos} WHERE p.situacao IN ('pendente','vencido')
      ORDER BY p.data_vencimento NULLS LAST, p.id_pagamento LIMIT 5`),
  ]);
  resposta.json({ resumo: resumo.rows[0], meses: meses.rows, abertas: abertas.rows });
});

const filtros = z.object({
  busca: z.string().trim().max(100).default(''),
  situacao: z.string().max(20).default(''),
  pagina: z.coerce.number().int().min(1).max(1000000).default(1),
});

// Os trechos SQL são constantes. A busca e os filtros entram apenas como parâmetros.
const clienteEncontrado = `($1 = '' OR strpos(lower(c.nome), lower($1)) > 0
  OR c.id_cliente::text = $1 OR 'HC-' || c.id_cliente = upper($1))`;
const consultas = {
  clientes: `SELECT c.id_cliente, c.nome, n.numero,
      (c.data_cadastro AT TIME ZONE 'America/Sao_Paulo')::date::text AS cadastro,
      a.situacao, a.plano
    FROM clientes c
    LEFT JOIN numeros_sorte n ON n.id_cliente = c.id_cliente AND n.id_campanha IS NULL
    LEFT JOIN LATERAL (
      SELECT a.situacao, pl.nome AS plano FROM assinaturas a JOIN planos pl USING (id_plano)
      WHERE a.id_cliente = c.id_cliente AND ${assinaturaReal}
      ORDER BY (a.situacao IN ('ativa','pendente')) DESC, a.data_inicio DESC, a.id_assinatura DESC LIMIT 1
    ) a ON true
    WHERE (${clienteEncontrado} OR n.numero::text = $1) AND ($2 = '' OR COALESCE(a.situacao, 'sem') = $2)
    ORDER BY c.id_cliente DESC`,
  assinaturas: `SELECT c.id_cliente, c.nome, a.id_assinatura, pl.nome AS plano, a.situacao,
      a.valor_contratado AS valor, a.data_proxima_cobranca::text AS proxima,
      (a.data_inicio AT TIME ZONE 'America/Sao_Paulo')::date::text AS inicio
    FROM assinaturas a JOIN clientes c USING (id_cliente) JOIN planos pl USING (id_plano)
    WHERE ${clienteEncontrado} AND ${assinaturaReal}
      AND ($2 = '' OR a.situacao = $2) ORDER BY a.id_assinatura DESC`,
  pagamentos: `${pagamentos} WHERE ${clienteEncontrado}
    AND ($2 = '' OR ${situacaoPagamento} = $2 OR ($2 = 'abertas' AND p.situacao IN ('pendente','vencido')))
    ORDER BY p.id_pagamento DESC`,
  planos: `SELECT nome, valor, periodicidade, ativo FROM planos
    WHERE ($1 = '' OR strpos(lower(nome), lower($1)) > 0)
      AND ($2 = '' OR (CASE WHEN ativo THEN 'ativo' ELSE 'inativo' END) = $2)
    ORDER BY nome`,
};

for (const [area, sql] of Object.entries(consultas)) {
  rotasAdmin.get('/' + area, async (requisicao, resposta) => {
    const resultado = filtros.safeParse(requisicao.query);
    if (!resultado.success) return resposta.status(400).json({ erro: 'Filtros inválidos.' });

    const { pagina, busca, situacao } = resultado.data;
    const tamanho = 25;
    const { rows } = await banco.query(`${sql} LIMIT $3 OFFSET $4`,
      [busca, situacao, tamanho + 1, (pagina - 1) * tamanho]);
    resposta.json({ registros: rows.slice(0, tamanho), temMais: rows.length > tamanho });
  });
}
