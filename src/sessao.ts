import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { Request, Response } from 'express';
import { configuracao } from './config';
import { banco } from './db';

const duracao = 7 * 24 * 60 * 60;
const nomeCookie = 'healthclub_sessao';
const opcoes = {
  httpOnly: true, sameSite: 'lax' as const, path: '/api',
  secure: configuracao.ambiente === 'production' || configuracao.urlAplicacao.startsWith('https:'),
};

function derivarSenha(senha: string, sal: string) {
  return new Promise<Buffer>((resolver, rejeitar) => {
    scrypt(senha, sal, 64, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 },
      (erro, chave) => erro ? rejeitar(erro) : resolver(chave));
  });
}

export async function protegerSenha(senha: string) {
  const sal = randomBytes(16).toString('hex');
  const chave = await derivarSenha(senha, sal);
  return sal + ':' + chave.toString('hex');
}

export async function conferirSenha(senha: string, armazenada?: string) {
  // Mesmo custo de derivação para e-mails desconhecidos.
  const [sal, hash] = armazenada?.split(':') ?? [randomBytes(16).toString('hex'), ''];
  const chave = await derivarSenha(senha, sal);
  const esperada = Buffer.from(hash, 'hex');
  return esperada.length === chave.length && timingSafeEqual(chave, esperada);
}

const resumo = (token: string) => createHash('sha256').update(token).digest('hex');

export function lerSessao(requisicao: Request) {
  const token = requisicao.headers.cookie?.split(';').map(parte => parte.trim())
    .find(parte => parte.startsWith(nomeCookie + '='))?.slice(nomeCookie.length + 1);
  return token && /^[a-f0-9]{64}$/.test(token) ? resumo(token) : null;
}

export function novaSessao() {
  const token = randomBytes(32).toString('hex');
  return {
    hash: resumo(token),
    validade: new Date(Date.now() + duracao * 1000),
    enviar(resposta: Response) {
      resposta.cookie(nomeCookie, token, { ...opcoes, maxAge: duracao * 1000 });
    },
  };
}

export async function encerrarSessao(requisicao: Request, resposta: Response) {
  const hash = lerSessao(requisicao);
  if (hash) {
    await banco.query('UPDATE clientes SET sessao_hash = NULL, sessao_expira_em = NULL WHERE sessao_hash = $1', [hash]);
  }
  resposta.clearCookie(nomeCookie, opcoes);
}
