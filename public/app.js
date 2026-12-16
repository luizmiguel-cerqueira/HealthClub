'use strict';

const elemento = id => document.getElementById(id);
const digitos = valor => valor.replace(/\D/g, '');
const moeda = valor => valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const pagar = elemento('pagar');
const formulario = elemento('formulario');
const orientacao = elemento('orientacao');
const painelPix = elemento('pagamentoPix');
const botaoConsulta = elemento('consultarPix');
const erroGeral = elemento('erroGeral');
let plano, cliente, assinatura, chavePublicaMp, pixHabilitado, pixTeste;
let sdkCartao;
let proximaConsulta;
let validade;

function exibirAviso(mensagem) {
  clearTimeout(proximaConsulta);
  clearTimeout(validade);
  painelPix.hidden = formulario.hidden = true;
  elemento('areaAssinatura').hidden = false;
  orientacao.hidden = false;
  orientacao.textContent = mensagem;
  elemento('acessarConta').hidden = false;
}

async function consultar(caminho, dados) {
  const resposta = await fetch('/api/' + caminho, {
    method: dados ? 'POST' : 'GET',
    headers: dados ? { 'Content-Type': 'application/json' } : {},
    body: JSON.stringify(dados),
    cache: 'no-store',
    signal: AbortSignal.timeout(20000),
  });
  const resultado = await resposta.json();
  if (!resposta.ok) {
    const erro = new Error();
    erro.mensagem = resultado.erro;
    erro.status = resposta.status;
    throw erro;
  }
  return resultado;
}

async function iniciar() {
  if (location.protocol === 'file:' || location.hostname.endsWith('.github.io')) {
    exibirAviso('A assinatura precisa do servidor do HealthClub. Abra o aplicativo local.');
    elemento('acessarConta').href = 'http://localhost:3000/conta.html';
    return;
  }
  try {
    [{ plano, chavePublicaMp, pixHabilitado, pixTeste }, { cliente, assinatura }] = await Promise.all([
      consultar('config'), consultar('conta/sessao'),
    ]);
    if (assinatura?.pix && assinatura.situacao === 'pendente') {
      orientacao.textContent = 'Consultando seu Pix…';
      await consultarPix();
      return;
    }
    if (['ativa', 'pendente'].includes(assinatura?.situacao) && !assinatura.podeRenovar) {
      return exibirAviso('Sua assinatura já está ' + assinatura.situacao + '. Veja os detalhes na sua conta.');
    }
    mostrarFormulario(assinatura?.podeRenovar);
  } catch (erro) {
    exibirAviso(erro.mensagem || 'Não foi possível consultar o plano. Tente novamente em instantes.');
  }
}

function mostrarFormulario(apenasPix = false) {
  clearTimeout(proximaConsulta);
  clearTimeout(validade);
  if (!plano) return exibirAviso('O plano mensal está indisponível.');
  const valor = moeda(plano.valor);
  const aceitaCartao = chavePublicaMp && !apenasPix;
  if (!pixHabilitado && !aceitaCartao) {
    return exibirAviso(plano.nome + ' · ' + valor + ' por mês. Pagamento temporariamente indisponível.');
  }
  if (!cliente) return exibirAviso('Entre na sua conta ou faça o cadastro para assinar por ' + valor + ' ao mês.');

  painelPix.hidden = orientacao.hidden = true;
  elemento('areaAssinatura').hidden = formulario.hidden = false;
  elemento('titular').textContent = cliente.nome;
  elemento('email').textContent = cliente.email;
  elemento('plano').textContent = plano.nome;
  elemento('mensalidade').textContent = valor;
  elemento('opcaoPix').hidden = elemento('pix').disabled = !pixHabilitado;
  elemento('opcaoCartao').hidden = elemento('cartao').disabled = !aceitaCartao;
  elemento(pixHabilitado ? 'pix' : 'cartao').checked = true;
  elemento('aceite').checked = false;
  selecionarMeio();
}

function carregarCartao() {
  if (!sdkCartao) {
    sdkCartao = new Promise((resolver, rejeitar) => {
      const script = document.createElement('script');
      script.src = 'https://sdk.mercadopago.com/js/v2';
      script.onerror = rejeitar;
      script.onload = () => {
        try { resolver(new MercadoPago(chavePublicaMp, { locale: 'pt-BR' })); }
        catch (erro) { rejeitar(erro); }
      };
      document.head.append(script);
    });
  }
  return sdkCartao;
}

async function selecionarMeio() {
  const pix = elemento('pix').checked;
  elemento('dadosCartao').hidden = pix;
  elemento('testePix').hidden = !(pix && pixTeste);
  erroGeral.textContent = '';
  elemento('erro-aceite').textContent = '';
  elemento('aceite').checked = false;
  if (pix) {
    elemento('codigoSeguranca').value = '';
    elemento('instrucoes').textContent = 'Pague uma mensalidade pelo QR Code ou Pix Copia e Cola. A renovação é manual.';
    pagar.textContent = 'Gerar Pix de ' + moeda(plano.valor);
    pagar.disabled = false;
    return;
  }
  elemento('instrucoes').textContent = 'A cobrança será feita todo mês no seu cartão.';
  pagar.textContent = 'Conectando ao Mercado Pago…';
  pagar.disabled = true;
  try {
    await carregarCartao();
    if (!elemento('cartao').checked) return;
    pagar.textContent = 'Assinar por ' + moeda(plano.valor) + '/mês';
    pagar.disabled = false;
  } catch {
    sdkCartao = undefined;
    if (!elemento('cartao').checked) return;
    pagar.textContent = 'Cartão indisponível';
    erroGeral.textContent = 'Não foi possível conectar ao Mercado Pago. Recarregue a página para tentar novamente.';
  }
}

elemento('meios').onchange = selecionarMeio;

function ocultarCodigo() {
  elemento('dadosPix').hidden = true;
  elemento('codigoPix').value = '';
  elemento('qrPix').removeAttribute('src');
  elemento('retornoCopia').textContent = '';
}

function apresentarCodigo(pix) {
  const codigo = elemento('codigoPix');
  const imagem = elemento('qrPix');
  const imagemPix = pix.imagem ? 'data:image/png;base64,' + pix.imagem : '';
  imagem.hidden = !imagemPix;
  if (imagemPix && imagem.getAttribute('src') !== imagemPix) imagem.src = imagemPix;
  elemento('copiaCola').hidden = !pix.codigo;
  if (codigo.value !== pix.codigo) {
    codigo.value = pix.codigo || '';
    elemento('retornoCopia').textContent = '';
  }
  elemento('dadosPix').hidden = false;
}

function mostrarPix(pix) {
  clearTimeout(proximaConsulta);
  clearTimeout(validade);
  if (!pix) return exibirAviso('Não encontramos um Pix em aberto. Verifique sua assinatura em Minha conta.');
  if (pix.situacao === 'aprovado') {
    ocultarCodigo();
    const teste = pix.teste ?? pixTeste;
    const mensagem = teste
      ? 'Pagamento de teste confirmado pelo Mercado Pago. O teste não libera benefícios reais.'
      : 'Pix confirmado. Consulte sua assinatura em Minha conta.';
    if (teste) document.querySelector('.agradecimento h2').textContent = 'Teste Pix encerrado';
    agradecer(mensagem, teste ? null : pix.numeroSorte);
    return;
  }
  const primeiraVez = painelPix.hidden;
  const estado = elemento('estadoPix');
  const repetir = elemento('repetirPix');
  formulario.hidden = elemento('areaAssinatura').hidden = true;
  painelPix.hidden = false;
  elemento('nomePlanoPix').textContent = assinatura?.plano || plano?.nome;
  elemento('valorPix').textContent = moeda(pix.valor);
  elemento('testeCobranca').hidden = !(pix.teste ?? pixTeste);
  elemento('retornoPix').textContent = '';
  elemento('validadePix').textContent = '';
  repetir.hidden = true;
  botaoConsulta.hidden = pix.situacao !== 'pendente';
  if (primeiraVez) elemento('tituloPix').focus();

  if (pix.situacao !== 'pendente') {
    ocultarCodigo();
    const mensagens = {
      vencido: 'O prazo deste Pix terminou.',
      recusado: 'O Mercado Pago recusou o Pix.',
      cancelado: 'Este Pix foi cancelado.',
      estornado: 'Este Pix foi estornado. Confira sua conta antes de tentar novamente.',
    };
    estado.textContent = mensagens[pix.situacao] || 'Verifique a situação do Pix em Minha conta.';
    repetir.hidden = !plano || !pixHabilitado || !['vencido', 'cancelado', 'recusado'].includes(pix.situacao);
    return;
  }

  const expira = Date.parse(pix.expiraEm);
  const ocultarVencido = () => {
    ocultarCodigo();
    repetir.hidden = true;
    estado.textContent = 'O prazo para pagar terminou. Aguardando a confirmação do Mercado Pago.';
  };
  if (Number.isFinite(expira)) {
    const prazo = new Date(expira).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Sao_Paulo' });
    elemento('validadePix').textContent = 'Vencimento em ' + prazo + ' (horário de Brasília).';
  }
  if (expira <= Date.now()) {
    ocultarVencido();
  } else if (pix.codigo || pix.imagem) {
    apresentarCodigo(pix);
    estado.textContent = pix.codigo && pix.imagem
      ? 'No app do banco, leia o QR Code ou use a opção Pix Copia e Cola.'
      : pix.codigo ? 'Use o Pix Copia e Cola no app do banco.' : 'Leia o QR Code no app do banco.';
  } else {
    ocultarCodigo();
    estado.textContent = 'O Mercado Pago ainda está preparando o Pix. Acompanhe aqui ou tente gerar o código novamente.';
    repetir.hidden = !plano || !pixHabilitado;
  }
  const restante = expira - Date.now();
  if (restante > 0 && restante <= 2147483647) validade = setTimeout(ocultarVencido, restante);
  elemento('retornoPix').textContent = 'Aguardando confirmação. A consulta é automática.';
  agendarConsulta();
}

function agendarConsulta() {
  clearTimeout(proximaConsulta);
  if (!document.hidden && !painelPix.hidden && !botaoConsulta.hidden) {
    proximaConsulta = setTimeout(consultarPix, 10000);
  }
}

async function consultarPix() {
  if (botaoConsulta.disabled) return;
  clearTimeout(proximaConsulta);
  botaoConsulta.disabled = elemento('repetirPix').disabled = true;
  botaoConsulta.textContent = 'Consultando…';
  try {
    const { pix } = await consultar('pix');
    mostrarPix(pix);
  } catch (erro) {
    if (erro.status === 401 || erro.status === 403) {
      ocultarCodigo();
      return exibirAviso('Entre novamente para consultar seu pagamento.');
    }
    if (painelPix.hidden) {
      exibirAviso(erro.mensagem || 'Não foi possível consultar o Pix. Retome o pagamento pela sua conta.');
      return;
    }
    elemento('retornoPix').textContent = erro.mensagem || 'Não foi possível consultar o pagamento. Vamos tentar novamente.';
    agendarConsulta();
  } finally {
    botaoConsulta.disabled = elemento('repetirPix').disabled = false;
    botaoConsulta.textContent = 'Verificar pagamento';
  }
}

botaoConsulta.onclick = consultarPix;
elemento('repetirPix').onclick = () => {
  mostrarFormulario(true);
  elemento('assinar').focus();
};
elemento('copiarPix').onclick = async () => {
  const codigo = elemento('codigoPix');
  if (!codigo.value) return;
  try {
    await navigator.clipboard.writeText(codigo.value);
    elemento('retornoCopia').textContent = 'Código Pix copiado.';
  } catch {
    codigo.select();
    elemento('retornoCopia').textContent = 'Selecione e copie o código acima.';
  }
};

document.addEventListener('visibilitychange', () => {
  if (document.hidden) clearTimeout(proximaConsulta);
  else if (!painelPix.hidden && !botaoConsulta.hidden) consultarPix();
});

elemento('numeroCartao').oninput = ({ target }) => {
  target.value = digitos(target.value).slice(0, 16).replace(/(\d{4})(?=\d)/g, '$1 ');
};
elemento('validadeCartao').oninput = ({ target }) => {
  target.value = digitos(target.value).slice(0, 4).replace(/(\d{2})(\d)/, '$1/$2');
};
elemento('codigoSeguranca').oninput = ({ target }) => { target.value = digitos(target.value).slice(0, 4); };

function validar() {
  let primeiro;
  function verificar(id, valido, mensagem) {
    const campo = elemento(id);
    elemento('erro-' + id).textContent = valido ? '' : mensagem;
    campo.classList.toggle('invalido', !valido);
    if (!valido && !primeiro) primeiro = campo;
  }
  if (elemento('cartao').checked) {
    verificar('numeroCartao', digitos(elemento('numeroCartao').value).length >= 13, 'Número de cartão incompleto.');
    verificar('nomeCartao', elemento('nomeCartao').value.trim().length > 2, 'Informe o nome como está no cartão.');
    const [mes, ano] = elemento('validadeCartao').value.split('/');
    const agora = new Date();
    verificar('validadeCartao', ano?.length === 2 && +mes >= 1 && +mes <= 12
      && new Date(2000 + Number(ano), Number(mes), 1) > agora, 'Validade inválida.');
    verificar('codigoSeguranca', elemento('codigoSeguranca').value.length >= 3, 'Código incompleto.');
  }
  verificar('aceite', elemento('aceite').checked, 'Aceite os termos para continuar.');
  primeiro?.focus();
  return !primeiro;
}

function agradecer(mensagem, numero, urlWhatsapp) {
  formulario.reset();
  painelPix.hidden = elemento('areaAssinatura').hidden = true;
  if (elemento('primeiroNome')) elemento('primeiroNome').textContent = cliente.nome.split(/\s+/)[0];
  document.querySelector('.agradecimento .apoio').textContent = mensagem;
  document.querySelector('.agradecimento .numeroSorte').hidden = !numero;
  if (numero) elemento('numeroSorte').textContent = String(numero).padStart(6, '0');
  if (urlWhatsapp?.startsWith('https://')) {
    elemento('grupoWhatsapp').href = urlWhatsapp;
    elemento('grupoWhatsapp').hidden = false;
  }
  elemento('agradecimento').style.display = 'block';
  elemento('agradecimento').focus();
}

async function assinarCartao() {
  const mp = await sdkCartao;
  const [mes, ano] = elemento('validadeCartao').value.split('/');
  const token = await mp.createCardToken({
    cardNumber: digitos(elemento('numeroCartao').value),
    cardholderName: elemento('nomeCartao').value.trim(),
    cardExpirationMonth: mes,
    cardExpirationYear: '20' + ano,
    securityCode: elemento('codigoSeguranca').value,
    identificationType: 'CPF',
    identificationNumber: cliente.cpf,
  });
  if (!token.id) throw new Error();
  const { nome, cpf, email, telefone, dataNascimento } = cliente;
  const dados = await consultar('subscribe', {
    nome, cpf, email, telefone, dataNascimento, aceite: true, tokenCartao: token.id, valorAnunciado: plano.valor,
  });
  if (dados.situacao === 'ativa') {
    agradecer('Sua assinatura está ativa.', dados.numeroSorte, dados.urlWhatsapp);
  } else {
    agradecer('Assinatura ' + dados.situacao + '. Acompanhe pela sua conta.');
  }
}

formulario.onsubmit = async evento => {
  evento.preventDefault();
  if (formulario.hidden || pagar.disabled || evento.submitter !== pagar || !validar()) return;
  erroGeral.textContent = '';
  const rotulo = pagar.textContent;
  const pix = elemento('pix').checked;
  pagar.disabled = elemento('meios').disabled = elemento('aceite').disabled = true;
  pagar.textContent = pix ? 'Gerando Pix…' : 'Processando pagamento…';
  try {
    if (pix) {
      const dados = await consultar('pix', { aceite: true, valorAnunciado: plano.valor });
      mostrarPix(dados.pix);
    } else {
      await assinarCartao();
    }
  } catch (erro) {
    if (erro.status === 401) {
      exibirAviso('Entre novamente para continuar o pagamento.');
    } else {
      erroGeral.textContent = erro.mensagem || 'Consulte sua conta antes de tentar novamente. Não foi possível confirmar o pedido.';
    }
  } finally {
    elemento('codigoSeguranca').value = '';
    pagar.textContent = rotulo;
    pagar.disabled = elemento('meios').disabled = elemento('aceite').disabled = false;
  }
};

window.addEventListener('pageshow', evento => { if (evento.persisted) location.reload(); });
iniciar();
