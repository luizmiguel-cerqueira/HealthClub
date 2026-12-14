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
