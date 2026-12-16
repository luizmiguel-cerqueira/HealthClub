const botaoMenu = document.querySelector('.alternar-menu');
const menu = document.querySelector('#menu');

function mostrarMenu(aberto) {
  botaoMenu.setAttribute('aria-expanded', String(aberto));
}

botaoMenu.addEventListener('click', () => mostrarMenu(botaoMenu.getAttribute('aria-expanded') !== 'true'));
document.addEventListener('click', evento => {
  if (!botaoMenu.contains(evento.target)) mostrarMenu(false);
});
document.addEventListener('keydown', evento => {
  if (evento.key === 'Escape' && botaoMenu.getAttribute('aria-expanded') === 'true') {
    mostrarMenu(false);
    botaoMenu.focus();
  }
});
function atualizarNavegacao() {
  // Preserva os atalhos da página anterior.
  if (['#assinar', '#como', '#faq'].includes(location.hash)) {
    location.replace('assinar.html' + location.hash);
    return;
  }
  if (location.hash === '#pilares') location.replace('#beneficios');
  for (const link of menu.querySelectorAll('a')) {
    if (link.hash === (location.hash || '#inicio')) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  }
}
window.addEventListener('hashchange', atualizarNavegacao);
atualizarNavegacao();

async function carregarPlano() {
  const oferta = document.querySelector('#planos');
  const preco = oferta.querySelector('strong');
  const [antes, depois] = oferta.querySelectorAll('span');
  try {
    const resposta = await fetch('/api/config', { cache: 'no-store', signal: AbortSignal.timeout(10000) });
    if (!resposta.ok) throw new Error();
    const { plano } = await resposta.json();
    if (!plano) throw new Error();
    const valor = plano.valor.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    antes.textContent = 'por apenas';
    const simbolo = document.createElement('small');
    simbolo.textContent = 'R$';
    preco.replaceChildren(simbolo, ' ' + valor);
    depois.textContent = 'por mês';
    oferta.setAttribute('aria-label', 'Associar por R$ ' + valor + ' por mês');
  } catch {
    antes.textContent = 'Plano mensal';
    preco.textContent = '—';
    depois.textContent = 'Indisponível';
    oferta.setAttribute('aria-label', 'Plano indisponível. Acessar minha conta');
  }
}

if (location.protocol !== 'file:' && !location.hostname.endsWith('.github.io')) {
  carregarPlano();
}
