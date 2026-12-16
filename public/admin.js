'use strict';

const porId = id => document.getElementById(id);
const tela = porId('tela');
const janela = porId('janela');
const lateral = porId('lateral');
const moeda = valor => valor.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const esc = valor => String(valor).replaceAll('&', '&amp;').replaceAll('<', '&lt;')
  .replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const caminhos = {
  painel:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  clientes:'M12 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM1 20v-1a6 5 0 0 1 6-5h2a6 5 0 0 1 6 5v1M16 4a4 4 0 0 1 0 8m2 2q5 1 5 6',
  cartao:'M5 4h14q3 0 3 3v10q0 3-3 3H5q-3 0-3-3V7q0-3 3-3ZM2 9h20M6 15h4',
  relogio:'M12 2a10 10 0 1 0 .01 0M12 6v6l4 2',
  etiqueta:'M3 3h9l10 10-9 9L3 12z M8 8h.1',
  sair:'M11 3H4v18h7M9 12h13m-5-5 5 5-5 5',
  menu:'M3 5h18M3 12h18M3 19h18',
  buscar:'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0ZM16 16l5 5',
  atualizar:'M3 10a9 9 0 1 1 1 7M3 4v6h6',
  sino:'M5 10a7 7 0 0 1 14 0q0 5 2 7H3q2-2 2-7M10 20q2 3 4 0',
  calendario:'M5 5h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V7q0-2 2-2ZM7 3v4m10-4v4M3 10h18',
  seta:'M4 12h16m-6-6 6 6-6 6',
  direita:'m9 6 6 6-6 6',
  fechar:'M5 5l14 14M5 19 19 5',
  carteira:'M20 8V5L5 7a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h16V9H5M21 13h-5v4h5',
  alerta:'M10.4 4.1q1.6-2.7 3.2 0l8 14q1.4 2.5-1.5 2.5H3.9q-2.9 0-1.5-2.5ZM12 9v4m0 3.5v.1',
};
function icone(nome) {
  return `<svg class="icone" viewBox="0 0 24 24" aria-hidden="true"><path d="${caminhos[nome]}"/></svg>`;
}
document.querySelectorAll('[data-icone]').forEach(item => item.innerHTML = icone(item.dataset.icone));

function tabela(titulos, linhas) {
  if (!linhas.length) return '<p class="vazio">Nenhum registro encontrado.</p>';
  const colunas = titulos.split('|');
  return `<div class="lista"><table>
    <thead><tr>${colunas.map(t => `<th scope="col">${t}</th>`).join('')}</tr></thead>
    <tbody>${linhas.map(l => `<tr>${l.map((d,i) => `<td data-coluna="${colunas[i]}">${d}</td>`).join('')}</tr>`).join('')}</tbody>
  </table></div>`;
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
function desenharGrafico(valores, meses) {
  const intervalo = Math.max(1, Math.ceil(Math.max(...valores)/4));
  const pontos = valores.map((v,i) => [i*100, 160 - 40*v/intervalo]);
  const linha = curva(pontos);
  porId('grafico').innerHTML = `<div class="escala">${[4,3,2,1,0].map(n =>
    `<span>${(intervalo*n).toLocaleString('pt-BR')}</span>`).join('')}</div>
    <div class="tracado">
      <svg viewBox="0 0 500 160" preserveAspectRatio="none" aria-hidden="true">
        <defs><linearGradient id="gradiente" x2="0" y2="1"><stop stop-color="#ffb143" stop-opacity=".32"/><stop offset="1" stop-color="#ffb143" stop-opacity=".01"/></linearGradient></defs>
        <path d="M0 0H500M0 40H500M0 80H500M0 120H500M0 160H500" class="grade"/>
        <path d="${linha} V160 H0Z" fill="url(#gradiente)"/>
        <path d="${linha}" fill="none" stroke="#ffb54e" stroke-width="3" vector-effect="non-scaling-stroke"/>
      </svg>
      ${pontos.map(([x,y],i) => {
        const valor = valores[i];
        return `<svg class="ponto" viewBox="0 0 500 160" preserveAspectRatio="none" aria-hidden="true">
          <path d="M${x} ${y}h.01" vector-effect="non-scaling-stroke"/></svg>` +
          `<span class="mes" tabindex="0" aria-label="${meses[i]}, ${valor}">
            <span class="dica">${valor}</span>${meses[i]}</span>`;
      }).join('')}
    </div>`;
}
function menu(aberto) {
  lateral.classList.toggle('aberto',aberto);
  porId('fundo').hidden = !aberto;
  porId('menu').setAttribute('aria-expanded',String(aberto));
  document.querySelector('main').inert = aberto;
  if (aberto) lateral.querySelector('[aria-current]')?.focus();
}
function abrir(titulo, html) {
  janela.innerHTML = `<div class="linha"><h2 id="titulo-janela">${esc(titulo)}</h2>
    <button class="quadrado" data-acao="fechar" aria-label="Fechar">${icone('fechar')}</button></div>${html}`;
  if (!janela.open) janela.showModal();
  janela.scrollTop = 0;
}
porId('menu').onclick = () => menu(true);
porId('fundo').onclick = () => menu(false);
window.matchMedia('(max-width: 1000px)').addEventListener('change',() => menu(false));

if (location.protocol === 'file:' || location.hostname.endsWith('.github.io')) {
  porId('acesso-admin').remove();
  porId('abrir-servidor').hidden = false;
  porId('entrada').hidden = false;
} else {
  porId('chave-admin').disabled = false;
  iniciarPainel();
}

function iniciarPainel() {
  const entrada = porId('entrada');
  const acesso = porId('acesso-admin');
  const campoChave = porId('chave-admin');
  const principal = document.querySelector('main');
  const data = valor => valor ? esc(valor.split('-').reverse().join('/')) : '—';
  const dinheiro = valor => valor == null ? '—' : moeda(Number(valor));
  const nomeCodigo = cliente => `${esc(cliente.nome)}<small>HC-${esc(cliente.id_cliente)}</small>`;
  const nomes = { sem: 'Sem assinatura', abertas: 'Em aberto' };
  const rotulo = situacao => nomes[situacao] || situacao[0].toUpperCase() + situacao.slice(1);
  const estados = ['ativa', 'pendente', 'pausada', 'cancelada', 'falha'];
  const areas = {
    'visao-geral': { nome: 'Visão geral', simbolo: 'painel' },
    clientes: {
      nome: 'Clientes', simbolo: 'clientes', filtros: ['sem', ...estados],
      colunas: 'Cliente|Cadastro|Nº da sorte|Plano|Assinatura',
      linha: c => [nomeCodigo(c), data(c.cadastro), esc(c.numero ?? '—'), esc(c.plano ?? '—'), tag(c.situacao || 'sem')],
    },
    assinaturas: {
      nome: 'Assinaturas', simbolo: 'cartao', filtros: estados,
      colunas: 'Cliente|Plano|Início|Próxima cobrança|Valor|Situação',
      linha: a => [nomeCodigo(a), esc(a.plano), data(a.inicio), data(a.proxima), dinheiro(a.valor), tag(a.situacao)],
    },
    pagamentos: {
      nome: 'Pagamentos', simbolo: 'carteira',
      filtros: ['abertas', 'pendente', 'aprovado', 'vencido', 'recusado', 'estornado', 'cancelado'],
      colunas: 'Cliente|Vencimento|Pagamento|Forma|Valor|Valor pago|Situação',
      linha: p => [nomeCodigo(p), data(p.vencimento), data(p.pagamento), esc(p.forma || '—'),
        dinheiro(p.valor), dinheiro(p.valor_pago), tag(p.situacao)],
    },
    planos: {
      nome: 'Planos', simbolo: 'etiqueta', filtros: ['ativo', 'inativo'],
      colunas: 'Plano|Periodicidade|Valor|Situação',
      linha: p => [esc(p.nome), esc(p.periodicidade), dinheiro(p.valor), tag(p.ativo ? 'ativo' : 'inativo')],
    },
  };
  let chave = '';
  let consulta;
  let pendencias = '';
  let area;
  let pagina;
  let temporizador;

  function tag(situacao) {
    const cor = ['falha','recusado','vencido'].includes(situacao) ? 'vermelho'
      : ['ativa','ativo','aprovado'].includes(situacao) ? 'verde' : situacao === 'pendente' ? 'ouro' : 'cinza';
    return `<span class="tag ${cor}">${esc(rotulo(situacao))}</span>`;
  }

  function sair(mensagem = '') {
    consulta?.abort();
    clearTimeout(temporizador);
    chave = pendencias = '';
    menu(false);
    janela.close();
    janela.replaceChildren();
    tela.replaceChildren();
    principal.hidden = lateral.hidden = true;
    entrada.hidden = false;
    acesso.reset();
    porId('erro-acesso').textContent = mensagem;
    campoChave.focus();
  }

  async function consultar(caminho, signal) {
    const resposta = await fetch('/api/admin' + caminho, {
      headers: { Authorization: 'Bearer ' + chave }, signal, cache: 'no-store', redirect: 'error',
    });
    if (resposta.status === 401 || resposta.status === 429 || resposta.status === 503) {
      const dados = await resposta.json();
      sair(dados.erro);
      return;
    }
    if (!resposta.ok) throw new Error();
    return resposta.json();
  }

  function destacar(resumo) {
    const itens = [
      ['Assinaturas pendentes', resumo.pendentes, 'assinaturas', 'pendente', 'relogio', 'ouro'],
      ['Assinaturas com falha', resumo.falhas, 'assinaturas', 'falha', 'alerta', 'vermelho'],
      ['Pagamentos vencidos', resumo.vencidos, 'pagamentos', 'vencido', 'calendario', 'lilas'],
      ['Pagamentos recusados', resumo.recusados, 'pagamentos', 'recusado', 'cartao', 'azul'],
    ];
    porId('sino').classList.toggle('tem-alerta', itens.some(item => Number(item[1]) > 0));
    pendencias = itens.map(([nome, total, destino, situacao, simbolo, cor]) => `
      <a class="pendencia" href="#${destino}/${situacao}"><span class="bloco-icone ${cor}">${icone(simbolo)}</span>
      ${nome}<b>${Number(total)}</b>${icone('direita')}</a>`).join('');
  }

  function painel({ resumo, meses, abertas }) {
    const indicadores = [
      ['Clientes', Number(resumo.clientes), 'clientes', 'clientes', 'azul'],
      ['Assinaturas ativas', Number(resumo.ativas), 'assinaturas/ativa', 'cartao', 'verde'],
      ['Valor aprovado', dinheiro(resumo.aprovados), 'pagamentos/aprovado', 'carteira', 'ouro'],
      ['Em aberto', Number(resumo.abertas), 'pagamentos/abertas', 'relogio', 'lilas'],
    ];
    tela.innerHTML = `<div class="titulo"><div><h1>Visão geral</h1><p>Totais de todo o período</p></div></div>
      <div class="indicadores">${indicadores.map(([nome, valor, destino, simbolo, cor]) => `
        <a class="indicador ${cor}" href="#${destino}">
          <span class="rotulo"><span class="bloco-icone">${icone(simbolo)}</span>${nome}${icone('seta')}</span>
          <strong>${valor}</strong>
        </a>`).join('')}</div>
      <div class="analise">
        <section class="painel evolucao">
          <div class="linha"><h2>Novos clientes por mês</h2><small>Últimos 6 meses</small></div>
          <div id="grafico"></div>
        </section>
        <section class="painel alertas"><h2>Precisa de atenção</h2>${pendencias}</section>
      </div>
      <section class="painel abertas"><div class="linha">
        <h2>Cobranças em aberto <span class="contador">${Number(resumo.abertas)}</span></h2>
        <a class="link" href="#pagamentos/abertas">Ver todas ${icone('seta')}</a></div>
        ${tabela('Cliente|Vencimento|Valor|Situação', abertas.map(p => [
          nomeCodigo(p), data(p.vencimento), dinheiro(p.valor), tag(p.situacao)
        ]))}
      </section>`;
    const rotulos = meses.map(m => new Date(m.mes + '-01T12:00:00').toLocaleString('pt-BR', { month: 'short' }));
    desenharGrafico(meses.map(m => Number(m.cadastros)), rotulos);
  }

  function mostrarErro() {
    const destino = porId('resultado') || tela;
    destino.innerHTML = '<p class="vazio" role="alert">Não foi possível consultar o painel. Tente atualizar os dados.</p>';
  }

  async function listar(numero = 1) {
    clearTimeout(temporizador);
    consulta?.abort();
    consulta = new AbortController();
    const { signal } = consulta;
    const parametros = new URLSearchParams({
      pagina: numero, busca: porId('busca').value, situacao: porId('situacao').value,
    });
    try {
      const dados = await consultar('/' + area + '?' + parametros, signal);
      if (!dados || signal.aborted) return;
      pagina = numero;
      const { colunas, linha } = areas[area];
      const navegacao = pagina > 1 || dados.temMais ? `<div class="paginacao">
        <button id="anterior" ${pagina === 1 ? 'disabled' : ''}>Anterior</button>
        <span>Página ${pagina}</span>
        <button id="proxima" ${dados.temMais ? '' : 'disabled'}>Próxima</button></div>` : '';
      porId('resultado').innerHTML = tabela(colunas, dados.registros.map(linha)) + navegacao;
      if (navegacao) {
        porId('anterior').onclick = () => listar(pagina - 1);
        porId('proxima').onclick = () => listar(pagina + 1);
      }
    } catch {
      if (!signal.aborted) mostrarErro();
    }
  }

  function navegar(dadosIniciais) {
    if (!chave || !entrada.hidden) return;
    menu(false);
    janela.close();
    clearTimeout(temporizador);
    const [rota, filtro] = location.hash.slice(1).split('/');
    area = Object.hasOwn(areas, rota) ? rota : 'visao-geral';
    document.querySelectorAll('#navegacao a').forEach(link => {
      if (link.hash === '#' + area) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    });
    pagina = 1;
    const { nome, filtros } = areas[area];
    document.title = nome + ' · Administração | HealthClub';
    if (area === 'visao-geral') return dadosIniciais ? painel(dadosIniciais) : atualizar();

    const dica = area === 'planos' ? 'Nome do plano' : area === 'clientes'
      ? 'Nome, código ou número da sorte' : 'Nome ou código do cliente';
    tela.innerHTML = `<div class="titulo"><h1>${nome}</h1></div><section class="painel"><div class="filtros">
        <label class="buscar">${icone('buscar')}<input id="busca" type="search" placeholder="${dica}"
          aria-label="${dica}" maxlength="100"></label>
        <label>Situação<select id="situacao"><option value="">Todas</option>
          ${filtros.map(v => `<option value="${v}"${v === filtro ? ' selected' : ''}>${rotulo(v)}</option>`).join('')}
        </select></label>
        <button class="link" id="limpar">Limpar filtros</button>
      </div><div id="resultado" aria-live="polite"></div></section>`;
    porId('busca').oninput = () => {
      clearTimeout(temporizador);
      temporizador = setTimeout(() => listar(), 260);
    };
    porId('situacao').onchange = () => listar();
    porId('limpar').onclick = () => {
      porId('busca').value = porId('situacao').value = '';
      listar();
    };
    listar();
  }

  async function atualizar() {
    consulta?.abort();
    consulta = new AbortController();
    const { signal } = consulta;
    try {
      const dados = await consultar('', signal);
      if (!dados || signal.aborted) return;
      destacar(dados.resumo);
      if (!entrada.hidden) {
        entrada.hidden = true;
        lateral.hidden = principal.hidden = false;
        navegar(dados);
      } else if (area === 'visao-geral') {
        painel(dados);
      } else {
        listar(pagina);
      }
    } catch {
      if (signal.aborted) return;
      if (entrada.hidden) mostrarErro();
      else sair('O painel está indisponível. Verifique a conexão com o servidor.');
    }
  }

  porId('navegacao').innerHTML = '<h2>Operação</h2>' + Object.entries(areas).map(([rota, item]) =>
    `<a href="#${rota}">${icone(item.simbolo)}${item.nome}</a>`).join('');
  function pesquisar() {
    if (area !== 'clientes') history.pushState(null, '', '#clientes');
    navegar();
    porId('busca').focus();
  }
  acesso.onsubmit = async evento => {
    evento.preventDefault();
    const botao = acesso.querySelector('button');
    botao.disabled = true;
    porId('erro-acesso').textContent = '';
    chave = campoChave.value.trim();
    campoChave.value = '';
    await atualizar();
    botao.disabled = false;
  };
  porId('sair').hidden = false;
  porId('sair').onclick = () => sair();
  porId('pesquisa').onclick = pesquisar;
  porId('atualizar').onclick = atualizar;
  porId('sino').onclick = () => abrir('Precisa de atenção', pendencias);
  document.addEventListener('click', evento => {
    if (evento.target.closest('[data-acao="fechar"]')) janela.close();
    const link = evento.target.closest('a[href^="#"]');
    if (link && link.hash === location.hash) {
      evento.preventDefault();
      navegar();
    }
  });
  document.addEventListener('keydown', evento => {
    if (!entrada.hidden) return;
    if (evento.key === 'Escape' && lateral.classList.contains('aberto')) {
      menu(false);
      porId('menu').focus();
    }
    if ((evento.ctrlKey || evento.metaKey) && evento.key.toLowerCase() === 'k' && !janela.open) {
      evento.preventDefault();
      pesquisar();
    }
  });
  window.addEventListener('hashchange', () => navegar());
  window.addEventListener('pagehide', () => sair());
  sair();
}
