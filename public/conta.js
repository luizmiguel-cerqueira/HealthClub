'use strict';

const elemento = id => document.getElementById(id);
const login = elemento('login');
const cadastro = elemento('cadastro');
const moeda = valor => valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const dataBrasil = data => data ? data.split('-').reverse().join('/') : 'A definir';

function exibirEtapa(etapa) {
  if (location.hash !== '#' + etapa) history.replaceState(null, '', '#' + etapa);
  const acesso = etapa === 'cadastro' || etapa === 'entrar';
  for (const secao of document.querySelectorAll('main > section')) {
    secao.hidden = secao.id !== (acesso ? 'acesso' : etapa);
  }
  elemento('carregando').hidden = true;
  if (acesso) {
    const criando = etapa === 'cadastro';
    login.hidden = criando;
    cadastro.hidden = !criando;
    elemento('acao-acesso').textContent = criando ? 'Crie sua' : 'Entre na sua';
    elemento('aviso').textContent = criando ? 'Preencha seus dados para começar.' : 'Informe seu e-mail e sua senha.';
    elemento('erro').textContent = '';
    elemento('erro-cadastro').textContent = '';
  }
  const titulo = document.querySelector('main > section:not([hidden]) h1');
  document.title = titulo.textContent + ' | HealthClub';
  titulo.focus({ preventScroll: true });
  window.scrollTo({ top: 0, behavior: 'instant' });
}

const mostrarAcesso = () => exibirEtapa(location.hash === '#cadastro' ? 'cadastro' : 'entrar');
window.addEventListener('hashchange', () => {
  if (elemento('acesso')?.hidden === false) mostrarAcesso();
});

const revelar = document.querySelector('.revelar');
function exibirSenha(ativa) {
  elemento('senha-login').type = ativa ? 'text' : 'password';
  revelar.setAttribute('aria-pressed', String(ativa));
  revelar.setAttribute('aria-label', ativa ? 'Ocultar senha' : 'Mostrar senha');
}
revelar.onclick = () => exibirSenha(elemento('senha-login').type === 'password');
login.onreset = () => {
  elemento('erro').textContent = '';
  exibirSenha(false);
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
  validar('cpf', cpfValido(digitos('cpf')), 'Confira o CPF.');
  validar('nascimento', idade >= 16 && idade < 110, 'Confira a data de nascimento.');
  validar('telefone', digitos('telefone').length >= 10, 'Informe o telefone com DDD.');
  validar('senha-cadastro', elemento('senha-cadastro').value.length >= 12, 'Use pelo menos 12 caracteres.');
  validar('confirmacao', elemento('confirmacao').value === elemento('senha-cadastro').value, 'As senhas não coincidem.');
  validar('aceite', elemento('aceite').checked, 'Aceite os termos para continuar.');
  if (cadastro.reportValidity()) enviar(cadastro, 'cadastro', {
    nome,
    cpf: digitos('cpf'),
    dataNascimento: elemento('nascimento').value,
    email: elemento('email-cadastro').value.trim(),
    telefone: digitos('telefone'),
    senha: elemento('senha-cadastro').value,
    aceite: elemento('aceite').checked,
  });
};

login.onsubmit = evento => {
  evento.preventDefault();
  enviar(login, 'entrar', {
    email: elemento('email-login').value.trim(),
    senha: elemento('senha-login').value,
  });
};

async function consultar(caminho, dados) {
  let resposta;
  let resultado;
  try {
    resposta = await fetch('/api/' + caminho, {
      method: dados ? 'POST' : 'GET',
      headers: dados ? { 'Content-Type': 'application/json' } : {},
      body: JSON.stringify(dados),
      cache: 'no-store',
      signal: AbortSignal.timeout(15000),
    });
    if (resposta.status === 204) return;
    resultado = await resposta.json();
  } catch {
    throw new Error('Não foi possível acessar o servidor. Tente novamente em instantes.');
  }
  if (!resposta.ok) throw new Error(resultado.erro || 'Não foi possível concluir o pedido.');
  return resultado;
}

async function enviar(formulario, acao, dados) {
  const erro = elemento(formulario === login ? 'erro' : 'erro-cadastro');
  erro.textContent = '';
  const botao = formulario.querySelector('[type="submit"]');
  if (botao.disabled) return;
  botao.disabled = true;
  try {
    const sessao = await consultar('conta/' + acao, dados);
    mostrarConta(sessao);
  } catch (falha) {
    erro.textContent = falha.message;
    erro.scrollIntoView({ block: 'nearest' });
  } finally {
    botao.disabled = false;
  }
}

async function mostrarOferta(assinatura) {
  const botao = elemento('assinar');
  const aviso = elemento('aviso-oferta');
  elemento('oferta').hidden = false;
  if (assinatura?.pix && assinatura.situacao === 'pendente') {
    elemento('acao-assinar').textContent = assinatura.teste ? 'Consultar Pix de teste' : 'Retomar pagamento Pix';
    botao.hidden = false;
    aviso.textContent = assinatura.teste
      ? 'Ambiente de teste do Mercado Pago. Não faça uma transferência real.'
      : 'Consulte o QR Code ou confira se o pagamento já foi confirmado.';
    return;
  }

  aviso.textContent = 'Consultando o plano…';
  try {
    const { plano, chavePublicaMp, pixHabilitado, pixTeste } = await consultar('config');
    const renovar = assinatura?.podeRenovar;
    if (plano) {
      elemento('nome-oferta').textContent = renovar ? 'Renovação do plano ' + plano.nome : plano.nome;
      elemento('preco-oferta').textContent = moeda(plano.valor);
      elemento('preco').hidden = false;
    }
    botao.hidden = !plano || !(pixHabilitado || (chavePublicaMp && !renovar));
    if (botao.hidden) {
      aviso.textContent = 'Pagamento temporariamente indisponível. Tente novamente em instantes.';
    } else if (pixHabilitado && pixTeste) {
      aviso.textContent = 'Pix no ambiente de teste do Mercado Pago. Não faça uma transferência real.';
    } else if (renovar) {
      elemento('acao-assinar').textContent = 'Renovar com Pix';
      aviso.textContent = 'Confirme o pagamento de mais um mês pelo aplicativo do seu banco.';
    } else {
      const meios = pixHabilitado && chavePublicaMp ? 'Pix ou cartão de crédito' : pixHabilitado ? 'Pix' : 'cartão de crédito';
      aviso.textContent = 'Pagamento com ' + meios + ' pelo Mercado Pago.';
    }
  } catch (falha) {
    aviso.textContent = falha.message;
  }
}

function mostrarPagamentos(pagamentos) {
  const historico = elemento('historico');
  historico.replaceChildren();
  elemento('sem-pagamentos').hidden = pagamentos.length > 0;
  for (const pagamento of pagamentos) {
    const item = document.createElement('li');
    const valor = document.createElement('strong');
    const situacao = document.createElement('span');
    const detalhe = document.createElement('small');
    valor.textContent = moeda(pagamento.valor);
    situacao.textContent = pagamento.situacao;
    const data = pagamento.dataPagamento ? dataBrasil(pagamento.dataPagamento)
      : pagamento.dataVencimento ? 'Vencimento em ' + dataBrasil(pagamento.dataVencimento) : null;
    const forma = pagamento.formaPagamento === 'pix' ? 'Pix' : pagamento.formaPagamento;
    detalhe.textContent = [data, forma, pagamento.teste ? 'teste' : null].filter(Boolean).join(' · ');
    item.append(valor, situacao, detalhe);
    historico.append(item);
  }
}

function mostrarConta({ cliente, assinatura, pagamentos }) {
  login.reset();
  cadastro.reset();
  elemento('titular').textContent = cliente.nome + ' · ' + cliente.email;
  elemento('situacao').textContent = assinatura
    ? (assinatura.situacao === 'falha' ? 'Falha ao criar a assinatura' : 'Assinatura ' + assinatura.situacao)
    : 'Você ainda não tem uma assinatura.';
  elemento('contrato').hidden = !assinatura;
  if (assinatura) {
    if (assinatura.teste) {
      elemento('situacao').textContent = assinatura.situacao === 'pendente' ? 'Pix de teste pendente' : 'Teste Pix encerrado';
    }
    elemento('plano').textContent = assinatura.plano;
    elemento('valor').textContent = moeda(assinatura.valor);
    elemento('inicio').textContent = dataBrasil(assinatura.dataInicio);
    if (assinatura.pix) {
      elemento('rotulo-proxima').textContent = 'Renovação via Pix';
      elemento('aviso-pix').hidden = assinatura.situacao !== 'ativa' || assinatura.podeRenovar;
    }
    elemento('proxima-cobranca').textContent = dataBrasil(assinatura.dataProximaCobranca);
    elemento('proxima-cobranca').parentElement.hidden = !assinatura.dataProximaCobranca;
  }
  elemento('sorte').hidden = !cliente.numeroSorte;
  elemento('numero-sorte').textContent = cliente.numeroSorte ?? '';
  const pendentePix = assinatura?.pix && assinatura.situacao === 'pendente';
  if (pendentePix || assinatura?.podeRenovar || !['ativa', 'pendente'].includes(assinatura?.situacao)) {
    mostrarOferta(assinatura);
  }
  mostrarPagamentos(pagamentos);
  exibirEtapa('conta');
}

elemento('sair').onclick = async () => {
  elemento('sair').disabled = true;
  try {
    await consultar('conta/sair', {});
    elemento('conta').hidden = true;
    history.replaceState(null, '', '#entrar');
    location.reload();
  } catch (falha) {
    elemento('erro-sair').textContent = falha.message;
    elemento('sair').disabled = false;
  }
};

async function iniciarConta() {
  try {
    const sessao = await consultar('conta/sessao');
    if (sessao.cliente) mostrarConta(sessao);
    else mostrarAcesso();
  } catch (falha) {
    elemento('carregando').textContent = falha.message + ' ';
    const tentar = document.createElement('button');
    tentar.type = 'button';
    tentar.className = 'atalho';
    tentar.textContent = 'Tentar novamente';
    tentar.onclick = () => location.reload();
    elemento('carregando').append(tentar);
  }
}

if (location.protocol === 'file:' || location.hostname.endsWith('.github.io')) {
  elemento('acesso').remove();
  elemento('conta').remove();
  elemento('servidor-local').hidden = false;
  elemento('abrir-servidor').hash = location.hash === '#cadastro' ? 'cadastro' : 'entrar';
} else {
  elemento('servidor-local').remove();
  elemento('carregando').hidden = false;
  window.addEventListener('pageshow', evento => {
    if (evento.persisted) location.reload();
  });
  iniciarConta();
}
