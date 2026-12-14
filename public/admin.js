'use strict';

const porId = id => document.getElementById(id);
const tela = porId('tela');
const janela = porId('janela');
const lateral = porId('lateral');
const moeda = valor => valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const esc = valor => String(valor).replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const normalizar = texto => texto.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
const soma = lista => lista.reduce((total, cliente) => total + cliente.valor, 0);
const numeroSorte = cliente => String(401 + cliente.i).padStart(6, '0');
const codigo = cliente => 'HC-' + (101 + cliente.i);

// Os números das áreas preservam a navegação do protótipo anterior.
// Financeiro, conciliação e TotalPass são filtros da área de assinaturas.
const areas = {
  0: ['Visão geral', 'visao-geral', 'painel', 'Dezembro de 2026'],
  1: ['Clientes', 'clientes', 'clientes', 'Consulte o cadastro e o histórico de cada associado.'],
  2: ['Assinaturas', 'assinaturas', 'cartao', 'Pagamentos, conciliação e acesso ao TotalPass em dezembro de 2026.'],
  6: ['Comunicação', 'comunicacao', 'mensagem', 'Histórico e modelos de mensagens por WhatsApp e e-mail.'],
  7: ['Régua de cobrança', 'regua', 'regua', 'Prazos de cobrança e suspensão em relação ao vencimento.'],
  8: ['Rotinas automáticas', 'rotinas', 'relogio', 'Agendamentos simulados no horário de Brasília.'],
  9: ['Número da sorte', 'sorte', 'sorte', 'Consulte o titular e o pagamento do mês do sorteio.'],
  10: ['Planos', 'planos', 'etiqueta', 'Novos valores entram em vigor no próximo ciclo.'],
  11: ['Equipe e acessos', 'equipe', 'escudo', 'Os perfis são ilustrativos. Você continua com acesso de administrador.']
};
const caminhos = {
  painel:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  clientes:'M12 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM1 20v-1a6 5 0 0 1 6-5h2a6 5 0 0 1 6 5v1M16 4a4 4 0 0 1 0 8m2 2q5 1 5 6',
  cartao:'M5 4h14q3 0 3 3v10q0 3-3 3H5q-3 0-3-3V7q0-3 3-3ZM2 9h20M6 15h4',
  mensagem:'M5 4h14q3 0 3 3v10q0 3-3 3H5q-3 0-3-3V7q0-3 3-3ZM3 6l9 7 9-7',
  regua:'M3 6h4m4 0h10M3 17h10m4 0h4M7 3h4v6H7zM13 14h4v6h-4z',
  relogio:'M12 2a10 10 0 1 0 .01 0M12 6v6l4 2',
  sorte:'M9 3 6 21M18 3l-3 18M4 9h17M3 15h17',
  etiqueta:'M3 3h9l10 10-9 9L3 12z M8 8h.1',
  escudo:'M12 2l9 4v6q0 6-9 10-9-4-9-10V6z M8 12l3 3 5-6',
  sair:'M11 3H4v18h7M9 12h13m-5-5 5 5-5 5',
  menu:'M3 5h18M3 12h18M3 19h18',
  buscar:'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0ZM16 16l5 5',
  reiniciar:'M3 10a9 9 0 1 1 1 7M3 4v6h6',
  sino:'M5 10a7 7 0 0 1 14 0q0 5 2 7H3q2-2 2-7M10 20q2 3 4 0',
  calendario:'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2ZM7 3v4m10-4v4M3 10h18',
  baixar:'M12 2v13m-5-5 5 5 5-5M3 15v4q0 2 2 2h14q2 0 2-2v-4',
  seta:'M4 12h16m-6-6 6 6-6 6',
  direita:'m9 6 6 6-6 6',
  fechar:'M5 5l14 14M5 19 19 5',
  mais:'M12 4v16M4 12h16',
  carteira:'M20 8V5L5 7a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h16V9H5M21 13h-5v4h5',
  alerta:'M10.4 4.1q1.6-2.7 3.2 0l8 14q1.4 2.5-1.5 2.5H3.9q-2.9 0-1.5-2.5ZM12 9v4m0 3.5v.1',
  conciliar:'M3 7h17l-4-4M21 17H4l4 4',
  pix:'m10 2-8 8q-2 2 0 4l8 8q2 2 4 0l8-8q2-2 0-4l-8-8q-2-2-4 0ZM4 8h3l5 5 5-5h3M4 16h3l5-5 5 5h3',
  boleto:'M2 4v16M6 4v16M9 4v16M14 4v16M16 4v16M21 4v16',
  editar:'m3 16 13-13q1-1 2 0l3 3q1 1 0 2L8 21H3ZM14 5l5 5',
  visto:'m4 12 5 5L20 6'
};
function icone(nome) {
  return `<svg class="icone" viewBox="0 0 24 24" aria-hidden="true"><path d="${caminhos[nome]}"/></svg>`;
}
document.querySelectorAll('[data-icone]').forEach(item => item.innerHTML = icone(item.dataset.icone));

// Dados da demonstração de dezembro. Tudo é reiniciado ao recarregar a página.
const ciclos = ['Dezembro de 2026', 'Novembro de 2026', 'Outubro de 2026'];
const planos = [{ nome: 'HealthClub Mensal', valor: 69.9 }];
const equipe = [['Marina Lopes','Administrador'], ['Pedro Lima','Financeiro'], ['Rita Melo','Atendimento']];
const nomes = ['Ana Ribeiro','João Moura','Carla Freitas','Paulo Vieira','Bruna Dias','Helena Cruz',
  'Diego Leal','André Souza','Isabela Melo','Marcos Lima','Renata Alves','Laura Martins',
  'Guilherme Reis','Nina Lopes','José Brito','Camila Rocha','Lucas Nunes','Fábio Costa',
  'Lara Soares','Raquel Dias','Luís Gomes','Patrícia Matos','Sônia França','Pedro Maia'];
const clientes = nomes.map((nome, i) => ({
  i, nome, email: 'socio' + (101 + i) + '@example.com', forma: ['Pix','Cartão','Boleto'][i % 3],
  dia: [5,10,12,15,18][i] || 1 + i % 12,
  pag: i < 3 ? 'Em atraso' : i < 5 ? 'Pendente' : 'Pago',
  sit: i === 0 ? 'Suspensa' : i === 23 ? 'Cancelada' : 'Ativa',
  tp: i === 0 || i === 23 ? 'Inativo' : i === 7 ? 'Falha' : 'Ativo',
  div: i === 6, plano: 0, valor: planos[0].valor
}));
const mensagens = [
  ['João Moura','WhatsApp','Lembrete de atraso','Falha'],
  ['Carla Freitas','E-mail','Pagamento em aberto','Enviado'],
  ['Helena Cruz','E-mail','Pagamento confirmado','Enviado']
];
const modelos = [
  'Olá, {nome}! Sua mensalidade de {valor} vence em {data}. Consulte a área do assinante.',
  'Olá, {nome}. Identificamos uma parcela em aberto. Acesse sua conta para regularizar.',
  'Pagamento recebido, {nome}! Seus benefícios estão disponíveis.',
  'Olá, {nome}. Seus benefícios foram suspensos. Consulte sua assinatura.',
  'Boas-vindas ao HealthClub, {nome}!'
];
const regras = [
  [-5,'Gerar cobrança','Sistema'],[0,'Avisar vencimento','WhatsApp e e-mail'],
  [5,'Avisar sobre atraso e suspensão prevista','WhatsApp e e-mail'],
  [7,'Suspender benefícios','Sistema'],[30,'Cancelar assinatura','Sistema']
];
const rotinas = [
  ['Gerar Pix e boletos','06:00'],['Avisar vencimentos','08:00'],['Verificar pagamentos','15 min'],
  ['Conciliar Mercado Pago','02:00'],['Identificar atrasos','07:00'],['Suspender benefícios','08:00'],
  ['Reativar após pagamento','15 min'],['Sincronizar TotalPass','10 min'],['Enviar mensagens','5 min'],
  ['Reprocessar falhas','30 min'],['Resumo financeiro','09:00']
].map(([nome, hora], i) => [nome, hora, [7,8].includes(i) ? 'Falha' : 'Concluído', hora.endsWith('min') ? '10:00' : hora]);

let atual = 0;
let busca = '';
let filtros = {};
let metrica = 1;
let temporizador;

function botao(texto, acao, indice = '', classe = '') {
  return `<button type="button" class="${classe}" data-acao="${acao}" data-indice="${indice}">${texto}</button>`;
}
function atalho(texto, area, filtro = '', classe = 'link') {
  return `<button class="${classe}" data-area="${area}" data-filtro="${filtro}">${texto}</button>`;
}
function tag(texto) {
  const cor = ['Falha','Em atraso','Suspensa','Divergente'].includes(texto) ? 'vermelho'
    : ['Pendente','A renovar','Em fila','Agendado'].includes(texto) ? 'ouro'
    : ['Cancelada','Pausado','Inativo','Desativado'].includes(texto) ? 'cinza' : 'verde';
  return `<span class="tag ${cor}">${esc(texto)}</span>`;
}
function pessoa(c) {
  const partes = c.nome.trim().split(/\s+/);
  const sigla = partes[0][0] + (partes.length > 1 ? partes.at(-1)[0] : '');
  const cor = ['azul','lilas','verde','ouro','vermelho'][c.i % 5];
  return botao(`<span class="avatar ${cor}">${esc(sigla.toUpperCase())}</span>
    <span>${esc(c.nome)}<small>${codigo(c)}</small></span>`, 'ficha', c.i, 'pessoa');
}
function tabela(titulos, linhas, classe = '') {
  if (!linhas.length) return '<p class="vazio">Nenhum registro encontrado.</p>';
  const colunas = titulos.split('|');
  return `<div class="lista ${classe}"><table>
    <thead><tr>${colunas.map(t => `<th scope="col">${t}</th>`).join('')}</tr></thead>
    <tbody>${linhas.map(l => `<tr>${l.map((d,i) => `<td data-coluna="${colunas[i]}">${d}</td>`).join('')}</tr>`).join('')}</tbody>
  </table></div>`;
}
function opcoes(lista, valor) {
  return lista.map(o => `<option${o === valor ? ' selected' : ''}>${esc(o)}</option>`).join('');
}
function situacoes(c) {
  return { 1:c.pag, 2:c.sit, 3:c.pag, 4:c.div ? 'Divergente' : 'Conciliado', 5:c.tp };
}
function corresponde(c, termo) {
  return normalizar([c.nome,c.email,c.forma,codigo(c),numeroSorte(c)].join(' ')).includes(normalizar(termo));
}
function selecao() {
  return clientes.filter(c => corresponde(c,busca) && Object.entries(filtros).every(([k,v]) =>
    !v || (v === 'Em aberto' ? c.pag !== 'Pago' : situacoes(c)[k] === v)));
}
function pendencias() {
  return [
    ['Divergências financeiras', clientes.filter(c => c.div).length, 4, 'Divergente', 'conciliar','ouro'],
    ['Falhas no TotalPass', clientes.filter(c => c.tp === 'Falha').length, 5, 'Falha', 'escudo','vermelho'],
    ['Mensagens com falha', mensagens.filter(m => m[3] === 'Falha').length, 6, 'Falha', 'mensagem','azul'],
    ['Rotinas com falha', rotinas.filter(r => r[2] === 'Falha').length, 8, 'Falha', 'relogio','lilas']
  ];
}
function listaPendencias() {
  return pendencias().map(([nome,n,area,filtro,simbolo,cor]) => atalho(
    `<span class="bloco-icone ${cor}">${icone(simbolo)}</span>${nome}<b>${n}</b>${icone('direita')}`,
    area, filtro, 'pendencia')).join('');
}


// Os cinco primeiros meses são históricos. O mês atual reflete as ações no painel.
function series() {
  const por = estado => clientes.filter(c => c.pag === estado);
  const pagos = por('Pago'), pendentes = por('Pendente'), atrasos = por('Em atraso');
  return [
    { nome:'Assinaturas ativas', simbolo:'clientes', cor:'azul', area:2, filtro:'Ativa',
      nota:`de ${clientes.length} clientes`, valores:[10,13,16,17,20,clientes.filter(c => c.sit === 'Ativa').length] },
    { nome:'Recebimentos', titulo:'Recebido', simbolo:'carteira', cor:'verde', area:3, filtro:'Pago',
      nota:`${pagos.length} pagamentos`, valores:[629,769,909,839,1188,soma(pagos)] },
    { nome:'A vencer', simbolo:'relogio', cor:'ouro', area:3, filtro:'Pendente',
      nota:`${pendentes.length} pendentes`, valores:[209.7,139.8,279.6,139.8,209.7,soma(pendentes)] },
    { nome:'Em atraso', simbolo:'alerta', cor:'vermelho', area:3, filtro:'Em atraso',
      nota:`${atrasos.length} cobranças`, valores:[69.9,139.8,69.9,209.7,139.8,soma(atrasos)] },
    { nome:'Inadimplentes', valores:[1,2,1,3,2,atrasos.length] }
  ];
}
function curva(pontos) {
  let linha = `M${pontos[0].join(' ')}`;
  for (let i = 1; i < pontos.length; i++) {
    const [x,y] = pontos[i], [anterior,altura] = pontos[i-1];
    const meio = (anterior+x)/2;
    linha += ` C${meio} ${altura},${meio} ${y},${x} ${y}`;
  }
  return linha;
}
function indicador(serie) {
  const { nome,titulo,simbolo,cor,area,filtro,nota,valores } = serie;
  const max = Math.max(...valores), min = Math.min(...valores);
  const pontos = valores.map((v,i) => [18*i, 31-(v-min)*26/(max-min || 1)]);
  const linha = curva(pontos);
  return atalho(`<span class="rotulo"><span class="bloco-icone">${icone(simbolo)}</span>${titulo || nome}${icone('seta')}</span>
    <strong>${area === 2 ? valores.at(-1) : moeda(valores.at(-1))}</strong><small>${nota}</small>
    <svg class="mini" viewBox="0 0 90 38" aria-hidden="true">
      <defs><linearGradient id="${cor}" x2="0" y2="1"><stop stop-color="currentColor" stop-opacity=".3"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs>
      <path d="${linha} V38H0Z" fill="url(#${cor})"/><path d="${linha}" stroke="currentColor" stroke-width="2" fill="none"/>
    </svg>`, area, filtro, 'indicador '+cor);
}
function grafico() {
  const serie = series()[metrica];
  const { valores } = serie;
  const dinheiro = [1,2,3].includes(metrica);
  const passo = dinheiro ? (Math.max(...valores) > 550 ? 100 : 25) : 1;
  const intervalo = Math.ceil(Math.max(...valores)/4/passo)*passo;
  const meses = ['Jul','Ago','Set','Out','Nov','Dez'];
  const pontos = valores.map((v,i) => [i*100, 160 - 40*v/intervalo]);
  const linha = curva(pontos);
  porId('grafico').innerHTML = `<div class="escala">${[4,3,2,1,0].map(n =>
    `<span>${dinheiro ? 'R$ ' : ''}${(intervalo*n).toLocaleString('pt-BR')}</span>`).join('')}</div>
    <div class="tracado">
      <svg viewBox="0 0 500 160" preserveAspectRatio="none" aria-hidden="true">
        <defs><linearGradient id="gradiente" x2="0" y2="1"><stop stop-color="#ffb143" stop-opacity=".32"/><stop offset="1" stop-color="#ffb143" stop-opacity=".01"/></linearGradient></defs>
        <path d="M0 0H500M0 40H500M0 80H500M0 120H500M0 160H500" class="grade"/>
        <path d="${linha} V160 H0Z" fill="url(#gradiente)"/>
        <path d="${linha}" fill="none" stroke="#ffb54e" stroke-width="3" vector-effect="non-scaling-stroke"/>
      </svg>
      ${pontos.map(([x,y],i) => {
        const valor = dinheiro ? moeda(valores[i]) : valores[i];
        return `<svg class="ponto" viewBox="0 0 500 160" preserveAspectRatio="none" aria-hidden="true">
          <path d="M${x} ${y}h.01" vector-effect="non-scaling-stroke"/></svg>` +
          `<span class="mes" tabindex="0" aria-label="${meses[i]}, ${valor}">
            <span class="dica">${valor}</span>${meses[i]}</span>`;
      }).join('')}
    </div>`;
}
function painel() {
  const dados = series();
  const abertas = clientes.filter(c => c.pag !== 'Pago');
  return `<div class="indicadores">${dados.slice(0,4).map(indicador).join('')}</div>
    <div class="analise">
      <section class="painel evolucao">
        <div class="linha"><h2>Evolução mensal</h2>
          <select aria-label="Indicador mensal" id="metrica">${[1,0,2,3,4].map(i => `<option value="${i}"${i === metrica ? ' selected' : ''}>${dados[i].nome}</option>`).join('')}</select>
        </div>
        <div id="grafico" aria-label="Julho a dezembro de 2026"></div>
      </section>
      <section class="painel alertas"><h2>Precisa de atenção</h2>${listaPendencias()}</section>
    </div>
    <section class="painel abertas"><div class="linha">
      <h2>Cobranças em aberto <span class="contador">${abertas.length}</span></h2>
      ${atalho('Ver assinaturas '+icone('seta'),3,'Em aberto')}</div>
      ${tabela('Cliente|Vencimento|Forma|Valor|Situação|Ações', abertas.map(c => [
        pessoa(c), vencimento(c), `<span class="forma">${icone(normalizar(c.forma))}${c.forma}</span>`, moeda(c.valor), tag(c.pag),
        botao('Cobrar','enviar',c.i) + botao('Detalhes','ficha',c.i,'link')
      ]))}
    </section>`;
}

function vencimento(c) { return String(c.dia).padStart(2,'0') + '/12/2026'; }
function camposBusca() {
  const labels = atual === 1 ? {1:'Pagamento'} : {2:'Assinatura',3:'Pagamento',4:'Conciliação',5:'TotalPass'};
  return `<section class="painel">
    <div class="filtros">
      <label class="buscar">${icone('buscar')}<input id="busca" type="search" placeholder="Nome, e-mail ou código" aria-label="Pesquisar cliente" value="${esc(busca)}"></label>
      ${Object.entries(labels).map(([i,t]) => {
        const estados = [...new Set(clientes.map(c => situacoes(c)[i]).concat(filtros[i] || []))];
        if (i === '3' && !estados.includes('Em aberto')) estados.unshift('Em aberto');
        return `<label>${t}<select data-campo="${i}"><option value="">Todos</option>${opcoes(estados,filtros[i])}</select></label>`;
      }).join('')}
      ${atalho('Limpar filtros',atual)}
    </div><div id="resultado">${consolidado()}</div></section>`;
}
function consolidado() {
  const lista = selecao();
  const total = moeda(soma(lista.filter(c => c.pag !== 'Pago')));
  const legenda = `<p class="contagem" role="status">${lista.length} de ${clientes.length} ${atual === 1 ? 'clientes' : 'assinaturas · Em aberto '+total}</p>`;
  if (atual === 1) return legenda + tabela('Cliente|Nº da sorte|E-mail|Assinatura|Pagamento|Ações', lista.map(c => [
    pessoa(c), numeroSorte(c), esc(c.email), tag(c.sit), tag(c.pag), botao('Detalhes','ficha',c.i,'link')
  ]));
  return legenda + tabela('Cliente|Assinatura|Pagamento|Conciliação|TotalPass|Ações',lista.map(c => [
    pessoa(c), tag(c.sit)+`<small>${esc(planos[c.plano].nome)}</small>`,
    tag(c.pag)+`<small>${moeda(c.valor)} · ${c.forma} · ${vencimento(c).slice(0,5)}</small>`,
    tag(situacoes(c)[4]), tag(c.tp), botao('Detalhes','ficha',c.i,'link') +
    (c.div ? botao('Comparar','comparar',c.i) : '') +
    (c.tp === 'Falha' ? botao('Reenviar','sincronizar',c.i) : '') +
    (c.pag !== 'Pago' ? botao('Cobrar','enviar',c.i) : '')
  ]),'gestao');
}

function exportar() {
  const dados = [['Cliente','Assinatura','Pagamento','Valor','Forma','TotalPass','Plano seguinte','Conciliação'],
    ...selecao().map(c => [c.nome,c.sit,c.pag,c.valor.toFixed(2).replace('.',','),c.forma,c.tp,planos[c.plano].nome,situacoes(c)[4]])];
  const csv = dados.map(l => l.map(x => '"' + String(x).replace(/^[=+@-]/,"'$&").replaceAll('"','""') + '"').join(';')).join('\r\n');
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob(['\uFEFF'+csv],{type:'text/csv;charset=utf-8'}));
  link.download = 'HealthClub-dezembro.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1500);
}


function abrir(titulo, html) {
  janela.innerHTML = `<div class="linha"><h2 id="titulo-janela">${esc(titulo)}</h2>
    <button class="quadrado" data-acao="fechar" aria-label="Fechar">${icone('fechar')}</button></div>${html}`;
  if (!janela.open) janela.showModal();
  janela.scrollTop = 0;
}
function registrar(texto) {
  janela.close();
  mostrar();
  const aviso = porId('aviso');
  aviso.textContent = texto;
  aviso.hidden = false;
  clearTimeout(temporizador);
  temporizador = setTimeout(() => aviso.hidden = true, 3500);
}
function confirmar(titulo, texto, acao, executarAcao) {
  abrir(titulo, `<p>${esc(texto)}</p><div class="acoes">
    ${botao('Voltar','fechar')}<button id="confirmar" class="primario">${acao}</button></div>`);
  porId('confirmar').onclick = executarAcao;
}
function formulario(titulo, campos, salvar, acao = 'Salvar') {
  const html = campos.map(([rotulo,valor,tipo = 'text']) => {
    let campo;
    if (Array.isArray(tipo)) campo = `<select>${opcoes(tipo,valor)}</select>`;
    else if (tipo === 'texto') campo = `<textarea required>${esc(valor)}</textarea>`;
    else campo = `<input required maxlength="80" type="${tipo}" value="${esc(valor)}"${tipo === 'number' ? ' step="any"' : ''}>`;
    return `<label>${rotulo}${campo}</label>`;
  }).join('');
  abrir(titulo, `<form>${html}<p role="alert" id="erro"></p><div class="acoes">
    ${botao('Voltar','fechar')}<button class="primario">${acao}</button></div></form>`);
  janela.querySelector('form').onsubmit = evento => {
    evento.preventDefault();
    const valores = [...evento.target.querySelectorAll('input,select,textarea')].map(campo => campo.value.trim());
    if (valores.includes('')) { porId('erro').textContent = 'Preencha os campos.'; return; }
    const erro = salvar(valores);
    if (erro) porId('erro').textContent = erro;
  };
}
function ficha(i) {
  const c = clientes[i];
  const envios = mensagens.filter(m => m[0] === c.nome);
  abrir(c.nome, `<p>${codigo(c)} · ${esc(c.email)}</p>
    <div class="estados">${tag(c.sit)} TotalPass ${tag(c.tp)} ${tag(situacoes(c)[4])}
      ${c.div ? botao('Comparar','comparar',i) : ''}${c.tp === 'Falha' ? botao('Reenviar ao TotalPass','sincronizar',i) : ''}
    </div>
    <h3>${esc(planos[c.plano].nome)} · ${moeda(c.valor)}</h3>
    <p>Adesão em ${c.dia}/10/2026 · ${c.forma} · Nº da sorte ${numeroSorte(c)}</p>
    ${tabela('Ciclo|Valor|Pagamento',ciclos.map((mes,k) => [mes,moeda(c.valor),tag(pagamentoCiclo(c,k))]))}
    <h3>Comunicações</h3>
    ${envios.map(m => `<p>${esc(m.slice(1).join(' · '))}</p>`).join('') || '<p>Sem envios</p>'}
    <div class="acoes">${botao('Editar cadastro e plano','editar',i)}
      ${botao(c.sit === 'Cancelada' ? 'Reativar' : 'Cancelar assinatura','alterar',i)}
      ${c.pag !== 'Pago' ? botao('Reenviar cobrança','enviar',i)+botao('Simular pagamento','pagar',i,'primario') : ''}
    </div>`);
}
function pagar(i) {
  const c = clientes[i];
  c.pag = 'Pago';
  if (c.sit !== 'Cancelada') {
    c.sit = 'Ativa';
    c.tp = 'Ativo';
    mensagens.unshift([c.nome,'E-mail','Pagamento confirmado','Enviado']);
  }
  registrar('Pagamento confirmado · '+c.nome);
}
function alterar(i) {
  const c = clientes[i], reativar = c.sit === 'Cancelada';
  if (reativar && c.pag !== 'Pago') {
    abrir('Pagamento em aberto', '<p>Regularize o pagamento antes de reativar a assinatura.</p>'+botao('Ver ficha','ficha',i));
    return;
  }
  const titulo = reativar ? 'Reativar assinatura' : 'Cancelar assinatura';
  confirmar(titulo, titulo+' de '+c.nome+' ao fim do ciclo?', 'Confirmar', () => {
    c.sit = reativar ? 'Ativa' : 'Cancelada';
    c.tp = reativar ? 'Ativo' : 'Inativo';
    registrar(c.nome+' · '+c.sit+' no ciclo seguinte');
  });
}
function comparar(i) {
  const c = clientes[i];
  confirmar('Comparar pagamento', c.nome+' · MP-'+(900+i)+'. O HealthClub registra pagamento aprovado. O Mercado Pago ainda não devolveu a referência de liquidação.', 'Consultar novamente', () => {
    c.div = false;
    registrar('Referência localizada e conciliada');
  });
}
function sincronizar(i) {
  const c = clientes[i];
  c.tp = c.sit === 'Ativa' ? 'Ativo' : 'Inativo';
  registrar('TotalPass atualizado · '+c.nome);
}
function editar(i) {
  const c = clientes[i];
  formulario('Editar cadastro', [['Nome',c.nome],['E-mail',c.email,'email'],
    ['Plano para o próximo ciclo',planos[c.plano].nome,planos.map(p => p.nome)]], ([nome,email,novoPlano]) => {
    mensagens.forEach(m => { if (m[0] === c.nome) m[0] = nome; });
    c.nome = nome;
    c.email = email;
    c.plano = planos.findIndex(p => p.nome === novoPlano);
    registrar('Cadastro atualizado · '+nome);
  });
}
function enviar(i) {
  const c = clientes[i];
  const texto = modelos[c.pag === 'Pendente' ? 0 : 1]
    .replaceAll('{nome}',() => c.nome).replaceAll('{valor}',moeda(c.valor)).replaceAll('{data}',vencimento(c));
  formulario('Cobrança · '+c.nome, [['Canal','WhatsApp',['WhatsApp','E-mail']],['Mensagem',texto,'texto']], ([canal,mensagem]) => {
    mensagens.unshift([c.nome,canal,mensagem,'Enviado']);
    registrar('Cobrança demonstrativa via '+canal+' · '+c.nome);
  }, 'Enviar no protótipo');
}
function plano(i) {
  const p = planos[i] || {nome:'',valor:69.9};
  formulario('Plano mensal',[['Nome',p.nome],['Mensalidade em reais',p.valor,'number']], ([nome,valor]) => {
    if (+valor <= 0 || planos.some((p,j) => j !== i && normalizar(p.nome) === normalizar(nome))) return 'Informe nome único e preço positivo.';
    planos[i] = { nome, valor: Number(valor) };
    registrar('Plano salvo · '+nome);
  });
}
const permissoes = {Administrador:'Acesso completo',Financeiro:'Pagamentos e conciliação',Atendimento:'Clientes e mensagens',Inativo:'Sem acesso'};
function usuario(i) {
  const [nome,perfil] = equipe[i] || ['','Atendimento'];
  formulario('Acesso administrativo', [['Nome',nome],['Perfil',perfil,Object.keys(permissoes)]], valores => {
    equipe[i] = valores;
    registrar('Perfil atualizado · '+valores.join(' / '));
  });
}
function regra(i) {
  const r = regras[i];
  const canais = r[2] === 'Sistema' ? ['Sistema'] : ['WhatsApp','E-mail','WhatsApp e e-mail','Desativado'];
  formulario(r[1],[['Dias em relação ao vencimento',r[0],'number'],['Canal',r[2],canais]], ([dias,canal]) => {
    if (!Number.isInteger(+dias)) return 'Informe dias inteiros.';
    r[0] = +dias;
    r[2] = canal;
    regras.sort((a,b) => a[0]-b[0]);
    registrar('Régua atualizada · '+r[1]);
  });
}
function modelo(i) {
  formulario('Editar modelo',[['Texto',modelos[i],'texto']], ([texto]) => {
    modelos[i] = texto;
    registrar('Modelo atualizado');
  });
}
function executar(i) {
  const rotina = rotinas[i];
  rotina[2] = 'Concluído';
  rotina[3] = new Date().toLocaleTimeString('pt-BR',{timeZone:'America/Sao_Paulo'});
  if (i === 7 || i === 9) clientes.filter(c => c.tp === 'Falha').forEach(c => c.tp = c.sit === 'Ativa' ? 'Ativo' : 'Inativo');
  if (i === 8 || i === 9) mensagens.forEach(m => m[3] = 'Enviado');
  if (i === 5) {
    const prazo = regras.find(r => r[1] === 'Suspender benefícios')[0];
    clientes.filter(c => c.sit === 'Ativa' && c.pag === 'Em atraso' && 14-c.dia >= prazo)
      .forEach(c => { c.sit = 'Suspensa'; c.tp = 'Inativo'; });
  }
  registrar('Execução demonstrativa · '+rotina[0]);
}
function pausar(i) {
  const rotina = rotinas[i];
  rotina[2] = rotina[2] === 'Pausado' ? 'Agendado' : 'Pausado';
  registrar(rotina[0]+' · '+rotina[2]);
}

function pagamentoCiclo(c,k) { return k === 0 ? c.pag : 'Pago'; }
function podeComunicarPremio(c,k) {
  return Boolean(c && Number.isInteger(k) && ciclos[k] && pagamentoCiclo(c,k) === 'Pago');
}
function comunicarPremio(i,k) {
  const c = clientes[i];
  if (!podeComunicarPremio(c,k)) return;
  const texto = `Parabéns, ${c.nome}! Seu número da sorte ${numeroSorte(c)} foi premiado no sorteio do HealthClub de ${ciclos[k].toLowerCase()}. Entre em contato com nossa equipe para receber seu prêmio.`;
  formulario('Comunicar premiação',[['Canal','WhatsApp',['WhatsApp','E-mail']],['Mensagem',texto,'texto']], ([canal,mensagem]) => {
    if (!podeComunicarPremio(c,k)) return 'O pagamento do mês selecionado precisa estar confirmado.';
    mensagens.unshift([c.nome,canal,mensagem,'Enviado']);
    registrar('Premiação comunicada no protótipo · '+c.nome+' · '+ciclos[k]);
  }, 'Enviar no protótipo');
}
function consultarSorte(valor,k) {
  const saida = porId('titular');
  if (!/^\d{1,6}$/.test(valor.trim())) { saida.textContent = 'Digite de um a seis algarismos.'; return; }
  const c = clientes.find(c => numeroSorte(c) === valor.trim().padStart(6,'0'));
  if (!c) { saida.textContent = 'Nenhum cliente encontrado para esse número.'; return; }
  saida.innerHTML = `<p>${ciclos[k]} · Número ${numeroSorte(c)}</p>
    <h2>${esc(c.nome)}</h2><p>${codigo(c)} · ${esc(c.email)}</p>
    <div class="estados">Assinatura ${tag(c.sit)} Pagamento ${tag(pagamentoCiclo(c,k))}</div>
    <p>Confira as regras da campanha e a situação na data do sorteio antes de confirmar o ganhador.</p>
    ${podeComunicarPremio(c,k) ? botao('Comunicar premiação','premio',c.i,'primario') : ''}`;
}


function conteudo() {
  const editarItem = (acao,i) => botao(icone('editar')+'Editar',acao,i);
  const falhas = filtros[atual] === 'Falha';
  const limpar = falhas ? atalho('Mostrar todos',atual) : '';
  switch (atual) {
    case 0: return painel();
    case 1: case 2: return camposBusca();
    case 6: return `<section class="painel"><div class="linha"><h2>Histórico de envios</h2>${limpar}</div>
      ${tabela('Cliente|Canal|Conteúdo|Situação|Ação',mensagens.flatMap(([n,c,t,s],i) =>
        falhas && s !== 'Falha' ? [] : [[esc(n),c,esc(t),tag(s),s === 'Falha' ? botao('Reenviar','reenviar',i) : '—']]))}</section>
      <section class="painel"><div class="linha"><h2>Modelos de mensagens</h2></div>
        ${modelos.map((m,i) => `<div class="modelo"><span>${esc(m)}</span>${editarItem('modelo',i)}</div>`).join('')}
      </section>`;
    case 7: return `<section class="painel">${tabela('Dia relativo|Ação|Canal|Configuração',regras.map(([d,t,c],i) =>
      [d === 0 ? 'Vencimento' : Math.abs(d)+' d '+(d < 0 ? 'antes' : 'depois'), t, c, editarItem('regra',i)]))}
      <p class="nota">Após a confirmação do pagamento, os avisos param e os benefícios suspensos voltam a ficar ativos.</p></section>`;
    case 8: return `<section class="painel">${falhas ? '<div class="linha"><h2>Falhas</h2>'+limpar+'</div>' : ''}
      ${tabela('Rotina|Agenda|Última execução|Resultado|Controles',rotinas.flatMap(([n,h,s,u],i) =>
        falhas && s !== 'Falha' ? [] : [[n,h.includes('min') ? 'A cada '+h : 'Diária · '+h,u,tag(s),
          (s === 'Pausado' ? '' : botao('Executar','executar',i,'link'))+botao(s === 'Pausado' ? 'Retomar' : 'Pausar','pausar',i)]]))}
      <p class="nota">A execução manual só altera os dados desta demonstração.</p></section>`;
    case 9: return `<section class="painel sorte">
      <form id="consulta"><label>Mês do sorteio<select id="mes">${opcoes(ciclos,ciclos[0])}</select></label>
        <label>Número sorteado<input id="numero" inputmode="numeric" autocomplete="off" placeholder="Ex. 000406" required maxlength="6"></label>
        <button class="primario">${icone('buscar')}Identificar titular</button>
      </form><div id="titular" aria-live="polite"></div></section>`;
    case 10: return `<section class="painel">${tabela('Plano|Mensalidade|Ações',planos.map((p,i) =>
      [esc(p.nome),moeda(p.valor),editarItem('plano',i)]))}</section>`;
    case 11: return `<section class="painel">${tabela('Nome|Perfil|Permissões previstas|Ações',equipe.map(([n,p],i) =>
      [esc(n),p,permissoes[p],editarItem('usuario',i)]))}</section>`;
  }
}

function mostrar() {
  document.querySelectorAll('#navegacao a').forEach(link => {
    if (link.hash === '#'+areas[atual][1]) link.setAttribute('aria-current','page');
    else link.removeAttribute('aria-current');
  });
  const quantidade = pendencias().reduce((s,item) => s+item[1],0);
  porId('sino').classList.toggle('tem-alerta',quantidade > 0);
  porId('sino').setAttribute('aria-label',`Ver pendências (${quantidade})`);
  const [nome,,,descricao] = areas[atual];
  document.title = nome+' · Administração | HealthClub';
  let acao = '';
  if (atual <= 2) acao = botao(icone('baixar')+'Exportar CSV','exportar','','primario');
  if (atual === 10) acao = botao(icone('mais')+'Novo plano','plano',planos.length,'primario');
  if (atual === 11) acao = botao(icone('mais')+'Adicionar usuário','usuario',equipe.length,'primario');
  tela.innerHTML = `<div class="titulo"><div><h1>${nome}</h1>
    <p>${atual === 0 ? icone('calendario') : ''}${descricao}</p></div>${acao}</div>${conteudo()}`;
  if (atual === 0) {
    grafico();
    porId('metrica').onchange = evento => { metrica = Number(evento.target.value); grafico(); };
  }
  if (atual === 1 || atual === 2) {
    porId('busca').oninput = evento => { busca = evento.target.value; porId('resultado').innerHTML = consolidado(); };
    tela.querySelectorAll('[data-campo]').forEach(campo => {
      campo.onchange = () => { filtros[campo.dataset.campo] = campo.value; porId('resultado').innerHTML = consolidado(); };
    });
  }
  if (atual === 9) {
    porId('consulta').onsubmit = evento => {
      evento.preventDefault();
      consultarSorte(porId('numero').value,porId('mes').selectedIndex);
    };
    porId('consulta').oninput = () => porId('titular').replaceChildren();
  }
}
function menu(aberto) {
  lateral.classList.toggle('aberto',aberto);
  porId('fundo').hidden = !aberto;
  porId('menu').setAttribute('aria-expanded',String(aberto));
  document.querySelector('main').inert = aberto;
  if (aberto) lateral.querySelector('[aria-current]').focus();
}
function ir(i,filtro = '',navegar = true) {
  janela.close();
  menu(false);
  atual = i >= 3 && i <= 5 ? 2 : i;
  filtros = filtro ? {[i]:filtro} : {};
  busca = '';
  const hash = '#'+areas[atual][1];
  if (navegar && location.hash !== hash) history.pushState(null,'',hash);
  mostrar();
  window.scrollTo(0,0);
}
function lerEndereco() {
  const indice = Object.keys(areas).find(i => '#'+areas[i][1] === location.hash);
  ir(Number(indice || 0),'',false);
}

function pesquisar() {
  abrir('Buscar cliente', `<label class="buscar">${icone('buscar')}
    <input id="termo" type="search" aria-label="Buscar cliente" placeholder="Nome, código, e-mail ou número da sorte" autofocus>
    </label><div id="achados"></div>`);
  const campo = porId('termo');
  campo.oninput = () => {
    const lista = clientes.filter(c => corresponde(c,campo.value));
    porId('achados').innerHTML = lista.map(pessoa).join('') || '<p>Nenhum cliente encontrado.</p>';
  };
  campo.onkeydown = evento => { if (evento.key === 'Enter') porId('achados').querySelector('button')?.click(); };
  campo.oninput();
  campo.focus();
}

const acoes = {
  ficha,editar,alterar,pagar,comparar,enviar,sincronizar,exportar,plano,usuario,regra,modelo,executar,pausar,
  premio: i => comunicarPremio(i,porId('mes').selectedIndex),
  fechar: () => janela.close(),
  reenviar: i => { mensagens[i][3] = 'Enviado'; registrar('Mensagem reenviada no protótipo'); }
};
document.addEventListener('click', evento => {
  const botao = evento.target.closest('[data-area],[data-acao]');
  if (!botao) return;
  const { area,filtro,acao,indice } = botao.dataset;
  if (area !== undefined) ir(Number(area),filtro);
  else acoes[acao](Number(indice));
});
porId('navegacao').innerHTML = Object.entries(areas).map(([i,[nome,rota,simbolo]]) => {
  const grupo = {0:'Operação',6:'Automação',9:'Gestão'}[i];
  return (grupo ? `<h2>${grupo}</h2>` : '')+`<a href="#${rota}">${icone(simbolo)}${nome}</a>`;
}).join('');
lateral.onclick = evento => {
  const link = evento.target.closest('a');
  if (link && link.hash === location.hash) { evento.preventDefault(); lerEndereco(); }
  else if (link) menu(false);
};
porId('menu').onclick = () => menu(true);
porId('fundo').onclick = () => menu(false);
porId('sino').onclick = () => abrir('Precisa de atenção',listaPendencias());
porId('pesquisa').onclick = pesquisar;
porId('reiniciar').onclick = () => confirmar('Reiniciar demonstração','As mudanças desta sessão serão descartadas.','Reiniciar',() => {
  history.replaceState(null,'','#visao-geral');
  location.reload();
});
document.addEventListener('keydown',evento => {
  if (evento.key === 'Escape' && lateral.classList.contains('aberto')) { menu(false); porId('menu').focus(); }
  if ((evento.ctrlKey || evento.metaKey) && evento.key.toLowerCase() === 'k' && !janela.open) {
    evento.preventDefault();
    menu(false);
    pesquisar();
  }
});
window.matchMedia('(max-width: 1000px)').addEventListener('change',() => menu(false));
window.addEventListener('hashchange',lerEndereco);
lerEndereco();