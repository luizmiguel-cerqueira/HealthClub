import { z } from 'zod';
import { apenasDigitos, cpfValido } from './cpf';

function nascimentoValido(data: string) {
  const hoje = new Date().toLocaleDateString('sv-SE', { timeZone: 'America/Sao_Paulo' });
  const idade = Number(hoje.slice(0, 4)) - Number(data.slice(0, 4)) - Number(hoje.slice(5) < data.slice(5));
  return idade >= 16 && idade < 110;
}

export const dadosCliente = z.object({
  nome: z.string().trim().min(5, 'Informe o nome completo.').max(100)
    .refine((valor) => valor.split(/\s+/).length >= 2, 'Informe nome e sobrenome.'),
  cpf: z.string().transform(apenasDigitos).refine(cpfValido, 'CPF inválido.'),
  dataNascimento: z.iso.date('Data de nascimento inválida.').refine(nascimentoValido, 'Confira a data de nascimento.'),
  email: z.string().trim().max(254).email('E-mail inválido.').toLowerCase(),
  telefone: z.string().transform(apenasDigitos).refine((valor) => valor.length >= 10 && valor.length <= 13, 'Telefone inválido.'),
  aceite: z.literal(true, 'É preciso aceitar os termos.'),
});
