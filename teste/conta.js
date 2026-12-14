'use strict';

// Protótipo local. O estado dura somente enquanto esta página está aberta.
const elemento = id => document.getElementById(id);
const login = elemento('login');
const cadastro = elemento('cadastro');
const dialogo = document.querySelector('dialog');
const formas = { cartao: 'Cartão de crédito', pix: 'Pix', boleto: 'Boleto bancário' };
const valor = (69.9).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const senhaExemplo = 'ClubeExemplo' + new Date().getFullYear();
let titular = '';
let assinaturaAtiva = false;

function preencher(seletor, texto) {
  document.querySelectorAll(seletor).forEach(campo => { campo.textContent = texto; });
}

for (const id of ['senha-login', 'senha-cadastro', 'confirmacao']) {
  elemento(id).defaultValue = senhaExemplo;
}
preencher('[data-valor]', valor);

function mostrarEtapa() {
  const etapa = titular ? (assinaturaAtiva ? 'assinatura' : 'pagamento')
    : (location.hash === '#cadastro' ? 'cadastro' : 'entrar');
  if (location.hash !== '#' + etapa) history.replaceState(null, '', '#' + etapa);
  if (dialogo.open) dialogo.close();

  const criandoConta = etapa === 'cadastro';
  login.hidden = criandoConta;
  cadastro.hidden = !criandoConta;
  elemento('acesso').hidden = Boolean(titular);
  elemento('pagamento').hidden = etapa !== 'pagamento';
  elemento('assinatura').hidden = etapa !== 'assinatura';
  elemento('titulo-acesso').innerHTML = criandoConta ? 'Crie sua <em>conta</em>' : 'Entre na sua <em>conta</em>';
  elemento('aviso').textContent = criandoConta
    ? 'Confira os dados fictícios e aceite os termos para continuar.'
    : 'Use os dados de exemplo para testar o acesso.';

  const titulo = document.querySelector('main section:not([hidden]) h1');
  document.title = titulo.textContent + ' | HealthClub';
  titulo.focus({ preventScroll: true });
  window.scrollTo({ top: 0, behavior: 'instant' });
}

function acessar(nome) {
  titular = nome;
  preencher('[data-nome]', titular);
  cadastro.reset();
  login.reset();
  atualizarForma();
  mostrarEtapa();
}

const revelar = document.querySelector('.revelar');
function exibirSenha(ativa) {
  elemento('senha-login').type = ativa ? 'text' : 'password';
  revelar.setAttribute('aria-pressed', String(ativa));
  revelar.setAttribute('aria-label', ativa ? 'Ocultar senha' : 'Mostrar senha');
}
revelar.onclick = () => exibirSenha(elemento('senha-login').type === 'password');
login.onreset = () => {
  elemento('erro').hidden = true;
  exibirSenha(false);
};

login.onsubmit = evento => {
  evento.preventDefault();
  const email = elemento('email-login');
  if (email.value.toLowerCase() !== email.defaultValue || elemento('senha-login').value !== senhaExemplo) {
    elemento('erro').hidden = false;
    return;
  }
  acessar(elemento('nome').defaultValue);
};

function cpfValido(cpf) {
  if (cpf.length !== 11 || /^(\d)\1+$/.test(cpf)) return false;
  for (let posicao = 9; posicao <= 10; posicao++) {
    let soma = 0;
    for (let i = 0; i < posicao; i++) soma += Number(cpf[i]) * (posicao + 1 - i);
    if ((soma * 10) % 11 % 10 !== Number(cpf[posicao])) return false;
  }
  return true;
}

const digitos = id => elemento(id).value.replace(/\D/g, '').slice(0, 11);
elemento('cpf').oninput = () => {
  elemento('cpf').value = digitos('cpf').replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d{1,2})$/, '$1-$2');
};
elemento('telefone').oninput = () => {
  elemento('telefone').value = digitos('telefone').replace(/^(\d{2})(\d+)/, '($1) $2')
    .replace(/(\d{4,5})(\d{4})$/, '$1-$2');
};

function validar(id, condicao, mensagem) {
  elemento(id).setCustomValidity(condicao ? '' : mensagem);
}

cadastro.noValidate = true;
cadastro.onsubmit = evento => {
  evento.preventDefault();
  const nome = elemento('nome').value.trim();
  const hoje = new Date();
  const nascimento = new Date(elemento('nascimento').value + 'T00:00:00');
  const aniversario = new Date(hoje.getFullYear(), nascimento.getMonth(), nascimento.getDate());
  const idade = hoje.getFullYear() - nascimento.getFullYear() - Number(hoje < aniversario);
  validar('nome', /\S+\s+\S+/.test(nome), 'Informe nome e sobrenome.');
  validar('cpf', cpfValido(digitos('cpf')), 'Confira o CPF de exemplo.');
  validar('nascimento', idade >= 16 && idade < 110, 'Confira a data de nascimento.');
  validar('telefone', digitos('telefone').length >= 10, 'Informe o telefone com DDD.');
  validar('senha-cadastro', elemento('senha-cadastro').value.length >= 12, 'Use pelo menos 12 caracteres.');
  validar('confirmacao', elemento('confirmacao').value === elemento('senha-cadastro').value, 'As senhas não coincidem.');
  validar('aceite', elemento('aceite').checked, 'Aceite os termos para continuar.');
  if (cadastro.reportValidity()) acessar(nome);
};

const formaEscolhida = () => document.querySelector('input[name="forma"]:checked').value;
const dataBrasil = data => data.toLocaleDateString('pt-BR');

function atualizarForma() {
  const forma = formaEscolhida();
  for (const id of Object.keys(formas)) elemento('dados-' + id).hidden = id !== forma;
  preencher('[data-forma]', formas[forma]);
  elemento('retorno').textContent = 'Código de exemplo, sem valor bancário.';
  const vencimento = new Date();
  vencimento.setDate(vencimento.getDate() + 5);
  elemento('vencimento').textContent = dataBrasil(vencimento);
}

document.querySelector('fieldset').onchange = atualizarForma;
elemento('copiar').onclick = async () => {
  const codigo = elemento('codigo-pix');
  try {
    await navigator.clipboard.writeText(codigo.value);
    elemento('retorno').textContent = 'Código de demonstração copiado.';
  } catch {
    codigo.focus();
    codigo.select();
    elemento('retorno').textContent = 'Código selecionado. Use a opção Copiar do seu dispositivo.';
  }
};

elemento('revisar').onclick = () => dialogo.showModal();
elemento('voltar').onclick = () => dialogo.close();
elemento('confirmar').onclick = () => {
  if (!dialogo.open || assinaturaAtiva) return;
  const hoje = new Date();
  const proxima = new Date(hoje.getFullYear(), hoje.getMonth() + 2, 0);
  proxima.setDate(Math.min(hoje.getDate(), proxima.getDate()));
  elemento('data').textContent = dataBrasil(hoje);
  elemento('proxima').textContent = dataBrasil(proxima);
  assinaturaAtiva = true;
  mostrarEtapa();
};

document.querySelectorAll('.sair').forEach(botao => {
  botao.onclick = () => {
    titular = '';
    assinaturaAtiva = false;
    preencher('[data-nome]', '');
    document.querySelector('input[value="cartao"]').checked = true;
    mostrarEtapa();
  };
});

window.addEventListener('hashchange', mostrarEtapa);
mostrarEtapa();
