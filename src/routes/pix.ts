import QRCode from 'qrcode';
import { Router, Request, Response, NextFunction } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { ErroPix, gerarPix, obterPix } from '../cobrancasPix';
import { ErroMercadoPago } from '../services/pix';
import { lerSessao } from '../sessao';

export const rotasPix = Router();

const entrada = z.object({
  aceite: z.literal(true),
  valorAnunciado: z.number().positive(),
});

export async function apresentarPix(pix: Awaited<ReturnType<typeof obterPix>>) {
  if (pix?.codigo && !pix.imagem) {
    // Nunca enviar o código de pagamento a um gerador de QR externo.
    try {
      const png = await QRCode.toBuffer(pix.codigo, { type: 'png', width: 512, margin: 4 });
      return { ...pix, imagem: png.toString('base64') };
    } catch {
      // O cliente ainda pode usar o Pix Copia e Cola.
      return pix;
    }
  }
  return pix;
}

rotasPix.use(rateLimit({
  windowMs: 60_000, limit: 60, message: { erro: 'Aguarde um minuto para consultar o Pix novamente.' },
}));
rotasPix.get('/', async (requisicao, resposta) => {
  const hash = lerSessao(requisicao);
  if (!hash) return resposta.status(401).json({ erro: 'Entre na sua conta para consultar o Pix.' });
  resposta.json({ pix: await apresentarPix(await obterPix(hash)) });
});
rotasPix.post('/', rateLimit({
  windowMs: 15 * 60_000, limit: 15, message: { erro: 'Muitas tentativas de pagamento. Tente novamente mais tarde.' },
}), async (requisicao, resposta) => {
  const hash = lerSessao(requisicao);
  if (!hash) return resposta.status(401).json({ erro: 'Entre na sua conta para gerar o Pix.' });
  const dados = entrada.safeParse(requisicao.body);
  if (!dados.success) return resposta.status(400).json({ erro: 'Confira o valor e aceite os termos.' });
  resposta.json({ pix: await apresentarPix(await gerarPix(hash, dados.data.valorAnunciado)) });
});

rotasPix.use((erro: Error, _req: Request, resposta: Response, proximo: NextFunction) => {
  if (erro instanceof ErroPix) return resposta.status(erro.status).json({ erro: erro.message });
  if (erro instanceof ErroMercadoPago) {
    const mensagem = erro.status === 401 || erro.status === 403
      ? 'Pix indisponível. Verifique as credenciais e o ambiente do Mercado Pago.'
      : erro.message + ' Consulte sua conta antes de tentar novamente.';
    return resposta.status(502).json({ erro: mensagem });
  }
  proximo(erro);
});
