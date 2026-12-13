import nodemailer from 'nodemailer';
import { configuracao } from '../config';

const transporte = configuracao.smtp.servidor
  ? nodemailer.createTransport({
      host: configuracao.smtp.servidor,
      port: configuracao.smtp.porta,
      auth: configuracao.smtp.usuario ? { user: configuracao.smtp.usuario, pass: configuracao.smtp.senha } : undefined,
    })
  : null;

async function enviarEmail(destinatario: string, assunto: string, texto: string) {
  if (!transporte) {
    console.log(`[e-mail simulado] para=${destinatario} assunto="${assunto}"`);
    return;
  }
  await transporte.sendMail({ from: configuracao.smtp.remetente, to: destinatario, subject: assunto, text: texto });
}

export interface DadosBoasVindas {
  nome: string;
  email: string;
  telefone: string;
  numero_sorte: number | null;
}

export async function enviarBoasVindas(assinante: DadosBoasVindas): Promise<void> {
  const primeiroNome = assinante.nome.split(' ')[0];
  const sorte = assinante.numero_sorte ? String(assinante.numero_sorte).padStart(6, '0') : '-';
  const grupo = configuracao.urlGrupoWhatsapp || '(link do grupo em breve)';
  const texto =
    `Olá, ${primeiroNome}! Bem-vindo(a) ao HealthClub.\n\n` +
    `Seu número da sorte: ${sorte}\n` +
    `Comunidade no WhatsApp: ${grupo}\n\n` +
    `Seu acesso à TotalPass será liberado em até 24 horas úteis.`;

  await enviarEmail(assinante.email, 'Bem-vindo(a) ao HealthClub', texto);

  if (configuracao.whatsapp.urlApi) {
    // Ajuste o corpo da requisição ao provedor de WhatsApp contratado.
    await fetch(configuracao.whatsapp.urlApi, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${configuracao.whatsapp.token}` },
      body: JSON.stringify({ to: `55${assinante.telefone}`, message: texto }),
    });
  } else {
    console.log('[WhatsApp simulado] boas-vindas não enviadas (WHATSAPP_URL_API vazio).');
  }
}

export async function avisarOperacao(assunto: string, texto: string): Promise<void> {
  if (configuracao.smtp.emailOperacao) await enviarEmail(configuracao.smtp.emailOperacao, assunto, texto);
  else console.log(`[alerta operacional] ${assunto}: ${texto}`);
}
