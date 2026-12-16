import 'dotenv/config';

const obrigatoria = (chave: string): string => {
  const valor = process.env[chave];
  if (!valor) throw new Error(`Variável ${chave} ausente no arquivo .env`);
  return valor;
};

export const configuracao = {
  ambiente: process.env.NODE_ENV ?? 'development',
  porta: Number(process.env.PORT ?? 3000),
  urlAplicacao: obrigatoria('URL_APLICACAO'),
  chaveAdmin: process.env.CHAVE_ADMIN?.trim() ?? '',
  urlBanco: obrigatoria('URL_BANCO'),

  urlGrupoWhatsapp: process.env.URL_GRUPO_WHATSAPP ?? '',
  versaoTermos: process.env.VERSAO_TERMOS ?? '2026-12-09',
  mp: {
    tokenAcesso: process.env.MP_TOKEN_ACESSO?.trim() ?? '',
    chavePublica: process.env.MP_CHAVE_PUBLICA?.trim() ?? '',
    segredoWebhook: process.env.MP_SEGREDO_WEBHOOK?.trim() ?? '',
    pixTeste: process.env.NODE_ENV !== 'production',
  },
  totalpass: {
    modo: (process.env.TOTALPASS_MODO ?? 'csv') as 'csv' | 'api',
    caminhoCsv: process.env.TOTALPASS_CAMINHO_CSV ?? './exports/totalpass-elegiveis.csv',
    urlApi: process.env.TOTALPASS_URL_API ?? '',
    chaveApi: process.env.TOTALPASS_CHAVE_API ?? '',
  },
  smtp: {
    servidor: process.env.SMTP_SERVIDOR ?? '',
    porta: Number(process.env.SMTP_PORTA ?? 587),
    usuario: process.env.SMTP_USUARIO ?? '',
    senha: process.env.SMTP_SENHA ?? '',
    remetente: process.env.EMAIL_REMETENTE ?? 'HealthClub <nao-responda@localhost>',
    emailOperacao: process.env.EMAIL_OPERACAO ?? '',
  },
  whatsapp: {
    urlApi: process.env.WHATSAPP_URL_API ?? '',
    token: process.env.WHATSAPP_TOKEN_API ?? '',
  },
};
