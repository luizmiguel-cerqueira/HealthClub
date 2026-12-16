import { randomUUID } from 'node:crypto';
import { PoolClient } from 'pg';
import { configuracao } from './config';
import { banco } from './db';
import { alterarSituacao, avisarAtivacao } from './subscribers';
import { conferirAmbientePix, consultarOrdemPix, criarOrdemPix, ErroMercadoPago, OrdemPix } from './services/pix';

export class ErroPix extends Error {
  constructor(readonly status: number, mensagem: string) {
    super(mensagem);
  }
}

type Cobranca = {
  id_assinatura: string;
  referencia_pix: string;
  id_cobranca_mercado_pago: string | null;
  id_pagamento_mercado_pago: string | null;
  situacao: OrdemPix['situacao'];
  valor: string;
  pix_teste: boolean;
};

async function transacao<T>(operacao: (conexao: PoolClient) => Promise<T>) {
  const conexao = await banco.connect();
  try {
    await conexao.query('BEGIN');
    const resultado = await operacao(conexao);
    await conexao.query('COMMIT');
    return resultado;
  } catch (erro) {
    await conexao.query('ROLLBACK');
    throw erro;
  } finally {
    conexao.release();
  }
}

const hoje = "(now() AT TIME ZONE 'America/Sao_Paulo')::date";
const semSessao = () => new ErroPix(401, 'Entre na sua conta para continuar.');

// Serializa as escolhas de pagamento do titular. Nunca aguarda a API com o bloqueio aberto.
async function reservar(hash: string, valorAnunciado: number) {
  return transacao(async conexao => {
    const { rows: [titular] } = await conexao.query(
      `SELECT id_cliente, email FROM clientes WHERE sessao_hash = $1 AND sessao_expira_em > now() FOR UPDATE`, [hash],
    );
    if (!titular) throw semSessao();
    const { rows: [atual] } = await conexao.query(
      `SELECT a.id_assinatura, a.situacao AS contrato, a.data_proxima_cobranca <= ${hoje} AS venceu,
              p.referencia_pix, p.pix_teste, p.valor, p.id_cobranca_mercado_pago, p.id_pagamento_mercado_pago, p.situacao
         FROM assinaturas a
         LEFT JOIN pagamentos p ON p.id_assinatura = a.id_assinatura AND p.referencia_pix IS NOT NULL
        WHERE a.id_cliente = $1 AND a.situacao IN ('ativa','pendente') FOR UPDATE OF a`, [titular.id_cliente],
    );
    if (atual) {
      if (atual.referencia_pix && atual.contrato === 'pendente' && atual.situacao === 'pendente') {
        if (atual.pix_teste !== configuracao.mp.pixTeste || Number(atual.valor) !== valorAnunciado) {
          throw new ErroPix(409, 'Já existe um Pix pendente. Confira sua conta antes de continuar.');
        }
        return { cobranca: atual as Cobranca, email: titular.email as string };
      }
      if (configuracao.mp.pixTeste || !atual.referencia_pix || !atual.venceu || atual.contrato !== 'ativa') {
        throw new ErroPix(409, 'Você já possui uma assinatura ativa ou em andamento.');
      }
      await alterarSituacao(conexao, Number(atual.id_assinatura), 'pausada');
    }

    const { rows: [contrato] } = await conexao.query(
      `INSERT INTO assinaturas (id_cliente, id_plano, valor_contratado)
       SELECT $1, id_plano, valor FROM planos
       WHERE nome = 'HealthClub Mensal' AND ativo AND periodicidade = 'mensal' AND valor = $2 AND valor > 0
       RETURNING id_assinatura, valor_contratado`, [titular.id_cliente, valorAnunciado],
    );
    if (!contrato) throw new ErroPix(409, 'O plano mudou. Atualize a página para conferir o valor.');
    await conexao.query(
      'UPDATE clientes SET data_aceite_termos = now(), versao_termos = $2, data_atualizacao = now() WHERE id_cliente = $1',
      [titular.id_cliente, configuracao.versaoTermos],
    );
    const { rows: [cobranca] } = await conexao.query<Cobranca>(
      `INSERT INTO pagamentos (id_assinatura, valor, forma_pagamento, referencia_pix, pix_teste)
       VALUES ($1, $2, 'pix', $3, $4) RETURNING *`,
      [contrato.id_assinatura, contrato.valor_contratado, randomUUID(), configuracao.mp.pixTeste],
    );
    return { cobranca, email: titular.email as string };
  });
}

function exibir(cobranca: Cobranca, ordem?: OrdemPix, numeroSorte?: number) {
  const pendente = cobranca.situacao === 'pendente';
  return {
    situacao: cobranca.situacao, valor: Number(cobranca.valor), teste: cobranca.pix_teste,
    codigo: pendente ? ordem?.codigo : undefined, imagem: pendente ? ordem?.imagem : undefined,
    expiraEm: pendente ? ordem?.expiraEm : undefined, numeroSorte,
  };
}

function conferirOrdem(cobranca: Cobranca, ordem: OrdemPix) {
  if (cobranca.referencia_pix !== ordem.referencia || cobranca.valor !== ordem.valor
      || cobranca.pix_teste !== configuracao.mp.pixTeste
      || (cobranca.id_cobranca_mercado_pago && cobranca.id_cobranca_mercado_pago !== ordem.id)
      || (cobranca.id_pagamento_mercado_pago && cobranca.id_pagamento_mercado_pago !== ordem.idPagamento)
      || (ordem.situacao === 'aprovado' && (!ordem.idPagamento || ordem.valorPago !== cobranca.valor))) {
    throw new ErroPix(502, 'O Mercado Pago retornou dados divergentes. Consulte o atendimento.');
  }
}

// Notificações e consultas podem chegar simultaneamente e fora de ordem.
async function registrarOrdem(ordem: OrdemPix) {
  const resultado = await transacao(async conexao => {
    // Mesma ordem de bloqueios de reservar() para concorrência entre o webhook e o checkout.
    await conexao.query(
      `SELECT c.id_cliente FROM clientes c JOIN assinaturas a USING (id_cliente)
       JOIN pagamentos p USING (id_assinatura) WHERE p.referencia_pix = $1 FOR UPDATE OF c`, [ordem.referencia],
    );
    const { rows: [registro] } = await conexao.query<Cobranca & { contrato: string }>(
      `SELECT p.*, a.situacao AS contrato FROM pagamentos p JOIN assinaturas a USING (id_assinatura)
         WHERE p.referencia_pix = $1 FOR UPDATE OF a, p`, [ordem.referencia],
    );
    if (!registro) throw new ErroPix(404, 'Pix não encontrado.');
    conferirOrdem(registro, ordem);
    const id = Number(registro.id_assinatura);
    const anterior = registro.situacao;
    // Uma resposta antiga não pode reabrir uma cobrança ou desfazer um estorno.
    if (anterior !== 'pendente' && !(anterior === 'aprovado' && ordem.situacao === 'estornado')) {
      return { pix: exibir(registro), id, ativacao: null };
    }
    const { rows: [atual] } = await conexao.query<Cobranca>(
      `UPDATE pagamentos SET id_cobranca_mercado_pago = $2, id_pagamento_mercado_pago = $3,
         situacao = $4, pix_expira_em = COALESCE($5::timestamptz, pix_expira_em),
         data_vencimento = COALESCE(($5::timestamptz AT TIME ZONE 'America/Sao_Paulo')::date, data_vencimento),
         valor_pago = CASE WHEN $4 = 'aprovado' THEN valor ELSE valor_pago END,
         data_pagamento = COALESCE(data_pagamento, $6::timestamptz), pix_consultado_em = now()
       WHERE referencia_pix = $1 RETURNING *`,
      [ordem.referencia, ordem.id, ordem.idPagamento, ordem.situacao, ordem.expiraEm, ordem.dataPagamento],
    );
    let ativacao = null;
    if (ordem.situacao === 'aprovado' && registro.contrato === 'pendente' && !registro.pix_teste) {
      await conexao.query(
        `UPDATE assinaturas SET data_proxima_cobranca = (${hoje} + interval '1 month')::date WHERE id_assinatura = $1`, [id],
      );
      ativacao = await alterarSituacao(conexao, id, 'ativa');
    } else if (ordem.situacao !== 'pendente' && (registro.contrato === 'pendente' || ordem.situacao === 'estornado')) {
      // Uma confirmação de teste encerra a tentativa sem liberar benefícios ou disparar mensagens.
      const estado = ['recusado', 'vencido'].includes(ordem.situacao) ? 'falha' : 'cancelada';
      await alterarSituacao(conexao, id, estado);
    }
    return { pix: exibir(atual, ordem, ativacao?.numero_sorte), id, ativacao };
  });
  await avisarAtivacao(resultado.ativacao);
  return resultado;
}

async function consultarCobranca(cobranca: Cobranca) {
  if (cobranca.situacao !== 'pendente' || !cobranca.id_cobranca_mercado_pago) return exibir(cobranca);
  await conferirAmbientePix();
  const ordem = await consultarOrdemPix(cobranca.id_cobranca_mercado_pago);
  conferirOrdem(cobranca, ordem);
  return (await registrarOrdem(ordem)).pix;
}

export async function obterPix(hash: string) {
  const { rows: [titular] } = await banco.query(
    'SELECT id_cliente FROM clientes WHERE sessao_hash = $1 AND sessao_expira_em > now()', [hash],
  );
  if (!titular) throw semSessao();
  const { rows: [cobranca] } = await banco.query<Cobranca>(
    `SELECT p.* FROM pagamentos p JOIN assinaturas a USING (id_assinatura)
     WHERE a.id_cliente = $1 AND p.referencia_pix IS NOT NULL AND p.pix_teste = $2
     ORDER BY p.id_pagamento DESC LIMIT 1`, [titular.id_cliente, configuracao.mp.pixTeste],
  );
  return cobranca ? consultarCobranca(cobranca) : null;
}

export async function gerarPix(hash: string, valorAnunciado: number) {
  const autenticado = await banco.query(
    'SELECT 1 FROM clientes WHERE sessao_hash = $1 AND sessao_expira_em > now()', [hash],
  );
  if (!autenticado.rowCount) throw semSessao();
  await conferirAmbientePix();
  const { cobranca, email } = await reservar(hash, valorAnunciado);
  if (cobranca.id_cobranca_mercado_pago) return consultarCobranca(cobranca);

  try {
    const ordem = await criarOrdemPix({
      referencia: cobranca.referencia_pix, valor: cobranca.valor, email, idempotencia: cobranca.referencia_pix,
    });
    conferirOrdem(cobranca, ordem);
    return (await registrarOrdem(ordem)).pix;
  } catch (erro) {
    // Em caso de timeout, manter o UUID. Uma nova tentativa vai usar a mesma chave de idempotência.
    if (erro instanceof ErroMercadoPago && erro.definitiva) {
      await transacao(async conexao => {
        const recusada = await conexao.query(
          `UPDATE pagamentos SET situacao = 'recusado' WHERE referencia_pix = $1 AND situacao = 'pendente'
             AND id_cobranca_mercado_pago IS NULL`, [cobranca.referencia_pix],
        );
        if (recusada.rowCount) await alterarSituacao(conexao, Number(cobranca.id_assinatura), 'falha');
      });
    }
    throw erro;
  }
}

export async function notificarPix(idOrdem: string) {
  await conferirAmbientePix();
  const ordem = await consultarOrdemPix(idOrdem);
  // A mesma conta pode receber eventos de outras aplicações.
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(ordem.referencia)) return null;
  try {
    return (await registrarOrdem(ordem)).id;
  } catch (erro) {
    if (erro instanceof ErroPix && erro.status === 404) return null;
    throw erro;
  }
}

// Cada Pix compra um mês. O próximo ciclo depende de uma nova autorização do cliente.
export async function atualizarCiclosPix() {
  if (configuracao.mp.pixTeste) return;
  await transacao(async conexao => {
    const vencidas = await conexao.query(
      `SELECT a.id_assinatura FROM assinaturas a JOIN clientes c USING (id_cliente) JOIN pagamentos p USING (id_assinatura)
       WHERE a.situacao = 'ativa' AND a.data_proxima_cobranca <= ${hoje}
         AND p.referencia_pix IS NOT NULL AND NOT p.pix_teste AND p.situacao = 'aprovado'
       ORDER BY a.id_assinatura LIMIT 100 FOR UPDATE OF c, a SKIP LOCKED`,
    );
    for (const assinatura of vencidas.rows) {
      await alterarSituacao(conexao, Number(assinatura.id_assinatura), 'pausada');
    }
  });
}

let consultando = false;
export async function consultarPendenciasPix() {
  if (consultando) return;
  consultando = true;
  try {
    const { rows } = await banco.query<Cobranca>(
      `UPDATE pagamentos SET pix_consultado_em = now() WHERE id_pagamento IN (
        SELECT id_pagamento FROM pagamentos
        WHERE referencia_pix IS NOT NULL AND situacao = 'pendente' AND id_cobranca_mercado_pago IS NOT NULL
          AND pix_teste = $1 AND (pix_consultado_em IS NULL OR pix_consultado_em < now() - interval '45 seconds')
        ORDER BY pix_consultado_em NULLS FIRST LIMIT 15 FOR UPDATE SKIP LOCKED
      ) RETURNING *`, [configuracao.mp.pixTeste],
    );
    for (const cobranca of rows) {
      try {
        await consultarCobranca(cobranca);
      } catch {
        console.error('Não foi possível atualizar um Pix pendente. A consulta será repetida.');
      }
    }
  } finally {
    consultando = false;
  }
}
