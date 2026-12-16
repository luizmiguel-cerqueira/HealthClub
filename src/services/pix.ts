import { z } from 'zod';
import { configuracao } from '../config';

export type OrdemPix = {
  id: string;
  referencia: string;
  idPagamento: string | null;
  situacao: 'pendente' | 'aprovado' | 'vencido' | 'recusado' | 'cancelado' | 'estornado';
  valor: string;
  valorPago: string | null;
  expiraEm: string | null;
  dataPagamento: string | null;
  codigo?: string;
  imagem?: string;
};

export class ErroMercadoPago extends Error {
  constructor(readonly definitiva = false, readonly status?: number) {
    super(definitiva ? 'O Mercado Pago recusou a criação do Pix.' : 'Não foi possível confirmar a situação do Pix.');
    this.name = 'ErroMercadoPago';
  }
}

const urlOrdens = 'https://api.mercadopago.com/v1/orders';
const identificador = z.string().regex(/^[a-zA-Z0-9_-]{1,100}$/);
const data = z.iso.datetime({ offset: true }).nullish();
const moeda = { currency: z.literal('BRL').nullish(), currency_id: z.literal('BRL').nullish() };
const valorMonetario = z.string().regex(/^\d{1,12}(?:\.\d{1,2})?$/).transform(valor => {
  const [inteiro, centavos = ''] = valor.split('.');
  return String(Number(inteiro)) + '.' + centavos.padEnd(2, '0');
});

const transacao = z.object({
  ...moeda,
  id: identificador,
  status: z.string(),
  status_detail: z.string().nullish(),
  amount: valorMonetario,
  paid_amount: valorMonetario.nullish(),
  date_of_expiration: data,
  date_approved: data,
  payment_method: z.object({
    id: z.literal('pix'),
    type: z.literal('bank_transfer'),
    qr_code: z.string().max(8192).nullish(),
    qr_code_base64: z.string().max(2_000_000).nullish(),
  }),
});
const ordem = z.object({
  ...moeda,
  id: identificador,
  type: z.literal('online'),
  country_code: z.enum(['BRA', 'BR']).nullish(),
  external_reference: z.string().min(1),
  status: z.string(),
  status_detail: z.string().nullish(),
  total_amount: valorMonetario,
  total_paid_amount: valorMonetario.nullish(),
  created_date: data,
  transactions: z.object({ payments: z.array(transacao).max(1).nullish() }).nullish(),
});

export function interpretarOrdemPix(resposta: unknown): OrdemPix {
  const validacao = ordem.safeParse(resposta);
  if (!validacao.success) throw new ErroMercadoPago();
  const dados = validacao.data;
  const pagamento = dados.transactions?.payments?.[0];
  const valor = dados.total_amount;
  // No processamento assíncrono, a ordem pode existir antes da transação.
  if (!pagamento && !['processing', 'created'].includes(dados.status)) throw new ErroMercadoPago();
  if (pagamento && pagamento.amount !== valor) throw new ErroMercadoPago();

  const valorPago = pagamento?.paid_amount ?? dados.total_paid_amount ?? null;
  const expiraEm = pagamento?.date_of_expiration ??
    (dados.created_date ? new Date(Date.parse(dados.created_date) + 86_400_000).toISOString() : null);
  const resultado: OrdemPix = {
    id: dados.id, referencia: dados.external_reference, idPagamento: pagamento?.id ?? null,
    valor, valorPago, expiraEm, dataPagamento: null, situacao: 'pendente',
  };
  if (!pagamento) return resultado;

  const estados = [dados.status, pagamento.status, dados.status_detail, pagamento.status_detail];
  if (estados.some(estado => estado === 'refunded' || estado === 'partially_refunded' || estado === 'charged_back')) {
    resultado.situacao = 'estornado';
  } else if (dados.status === 'processed' && dados.status_detail === 'accredited'
      && pagamento.status === 'processed' && pagamento.status_detail === 'accredited') {
    if (valor === '0.00' || valorPago !== valor || (dados.total_paid_amount != null && dados.total_paid_amount !== valor)) {
      throw new ErroMercadoPago();
    }
    resultado.situacao = 'aprovado';
    resultado.dataPagamento = pagamento.date_approved ?? null;
  } else if (estados.includes('expired')) {
    resultado.situacao = 'vencido';
  } else if (estados.includes('canceled') || estados.includes('canceled_transaction')) {
    resultado.situacao = 'cancelado';
  } else if (estados.includes('failed') || estados.includes('rejected')) {
    resultado.situacao = 'recusado';
  } else if (dados.status === 'action_required' && pagamento.status === 'action_required'
      && pagamento.status_detail === 'waiting_transfer') {
    if (expiraEm && Date.parse(expiraEm) <= Date.now()) {
      resultado.situacao = 'vencido';
    } else {
      resultado.codigo = pagamento.payment_method.qr_code ?? undefined;
      resultado.imagem = pagamento.payment_method.qr_code_base64 ?? undefined;
    }
  }
  return resultado;
}

async function requisitar(caminho: string, criacao?: { idempotencia: string; corpo: object }): Promise<OrdemPix> {
  if (!configuracao.mp.tokenAcesso) throw new ErroMercadoPago();
  try {
    const resposta = await fetch(urlOrdens + caminho, {
      method: criacao ? 'POST' : 'GET',
      headers: {
        Accept: 'application/json',
        Authorization: 'Bearer ' + configuracao.mp.tokenAcesso,
        ...(criacao && { 'Content-Type': 'application/json', 'X-Idempotency-Key': criacao.idempotencia }),
      },
      body: criacao ? JSON.stringify(criacao.corpo) : undefined,
      redirect: 'error',
      signal: AbortSignal.timeout(12_000),
    });
    const conteudo: unknown = await resposta.json();
    if (!resposta.ok) {
      // Uma resposta ambígua, inclusive de idempotência, não autoriza criar outra cobrança.
      const recusada = !!criacao && [400, 401, 403].includes(resposta.status)
        && !!conteudo && typeof conteudo === 'object' && !('id' in conteudo)
        && !/idempotency|duplicate|already_used/i.test(JSON.stringify(conteudo));
      throw new ErroMercadoPago(recusada, resposta.status);
    }
    return interpretarOrdemPix(conteudo);
  } catch (erro) {
    if (erro instanceof ErroMercadoPago) throw erro;
    throw new ErroMercadoPago();
  }
}

export async function criarOrdemPix(parametros: {
  referencia: string; valor: string; email: string; idempotencia: string;
}): Promise<OrdemPix> {
  const { referencia, valor, email, idempotencia } = parametros;
  return requisitar('', {
    idempotencia,
    corpo: {
      type: 'online',
      processing_mode: 'automatic',
      external_reference: referencia,
      total_amount: valor,
      payer: { email },
      transactions: {
        payments: [{
          amount: valor,
          payment_method: { id: 'pix', type: 'bank_transfer' },
          expiration_time: 'P1D',
        }],
      },
    },
  });
}

export async function consultarOrdemPix(id: string): Promise<OrdemPix> {
  if (!identificador.safeParse(id).success) throw new ErroMercadoPago();
  const resultado = await requisitar('/' + encodeURIComponent(id));
  if (resultado.id !== id) throw new ErroMercadoPago();
  return resultado;
}

let verificadoAte = 0;

// Os tokens novos de teste e produção podem ter o mesmo prefixo.
export async function conferirAmbientePix() {
  if (Date.now() < verificadoAte) return;
  try {
    const resposta = await fetch('https://api.mercadopago.com/users/me', {
      headers: { Authorization: 'Bearer ' + configuracao.mp.tokenAcesso },
      redirect: 'error',
      signal: AbortSignal.timeout(6000),
    });
    if (!resposta.ok) throw new ErroMercadoPago(false, resposta.status);
    const dados = z.object({ site_id: z.literal('MLB'), tags: z.array(z.string()) }).parse(await resposta.json());
    if (dados.tags.includes('test_user') !== configuracao.mp.pixTeste) {
      throw new ErroMercadoPago(false, 403);
    }
    verificadoAte = Date.now() + 5 * 60_000;
  } catch (erro) {
    if (erro instanceof ErroMercadoPago) throw erro;
    throw new ErroMercadoPago();
  }
}
