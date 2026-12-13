import { MercadoPagoConfig, PreApproval } from 'mercadopago';
import { configuracao } from '../config';

const cliente = new MercadoPagoConfig({ accessToken: configuracao.mp.tokenAcesso });
const assinaturas = new PreApproval(cliente);

export async function criarAssinatura(parametros: { idAssinatura: number; valor: number; email: string; tokenCartao: string }) {
  const retorno = await assinaturas.create({
    body: {
      reason: 'HealthClub - assinatura mensal',
      external_reference: String(parametros.idAssinatura),
      payer_email: parametros.email,
      card_token_id: parametros.tokenCartao,
      auto_recurring: {
        frequency: 1,
        frequency_type: 'months',
        transaction_amount: parametros.valor,
        currency_id: 'BRL',
      },
      back_url: configuracao.urlAplicacao,
      status: 'authorized',
    },
  });
  return { id: String(retorno.id), situacao: String(retorno.status) };
}

export async function consultarAssinatura(id: string) {
  const retorno = await assinaturas.get({ id });
  return { id: String(retorno.id), situacao: String(retorno.status), referenciaExterna: retorno.external_reference ?? null };
}

/** Pagamento de um ciclo da assinatura: descobre a qual assinatura ele pertence. */
export async function consultarPagamentoAutorizado(id: string) {
  const resposta = await fetch(`https://api.mercadopago.com/authorized_payments/${encodeURIComponent(id)}`, {
    headers: { Authorization: `Bearer ${configuracao.mp.tokenAcesso}` },
  });
  if (!resposta.ok) throw new Error(`Mercado Pago respondeu ${resposta.status} ao consultar o pagamento ${id}`);
  const dados = (await resposta.json()) as {
    preapproval_id?: string;
    transaction_amount?: number;
    debit_date?: string;
    payment?: { id?: string; status?: string; status_detail?: string };
  };
  return {
    idAssinaturaMp: dados.preapproval_id,
    idPagamento: dados.payment?.id ? String(dados.payment.id) : null,
    situacao: dados.payment?.status,
    detalhe: dados.payment?.status_detail,
    valor: dados.transaction_amount,
    vencimento: dados.debit_date?.slice(0, 10),
  };
}
