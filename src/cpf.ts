export const apenasDigitos = (valor: string): string => valor.replace(/\D/g, '');

export function cpfValido(valor: string): boolean {
  const digitos = apenasDigitos(valor);
  if (digitos.length !== 11 || /^(\d)\1+$/.test(digitos)) return false;
  for (let posicao = 9; posicao < 11; posicao++) {
    let soma = 0;
    for (let i = 0; i < posicao; i++) soma += Number(digitos[i]) * (posicao + 1 - i);
    if (((soma * 10) % 11) % 10 !== Number(digitos[posicao])) return false;
  }
  return true;
}
