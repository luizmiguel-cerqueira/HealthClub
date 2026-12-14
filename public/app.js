
(function(){
  var $=function(id){return document.getElementById(id)};
  var apenasDigitos=function(texto){return texto.replace(/\D/g,'')};
  var formaPagamento='cartao';

  if (location.protocol === 'file:') {
    for (const campo of $('formulario').elements) campo.disabled = true;
    $('erroGeral').textContent = 'Abra o site pelo servidor do HealthClub para usar o Mercado Pago.';
    return;
  }

  function cpfValido(valor){
    var numeros=apenasDigitos(valor); if(numeros.length!==11||/^(\d)\1+$/.test(numeros))return false;
    for(var posicao=9;posicao<11;posicao++){var soma=0;for(var i=0;i<posicao;i++)soma+=numeros[i]*(posicao+1-i);var verificador=(soma*10)%11%10;if(verificador!=numeros[posicao])return false}
    return true;
  }
  function mascararCpf(valor){var digitos=apenasDigitos(valor).slice(0,11);return digitos.replace(/(\d{3})(\d)/,'$1.$2').replace(/(\d{3})(\d)/,'$1.$2').replace(/(\d{3})(\d{1,2})$/,'$1-$2')}
  function mascararTelefone(valor){var digitos=apenasDigitos(valor).slice(0,11);if(digitos.length>6)return digitos.replace(/(\d{2})(\d{4,5})(\d{4})$/,'($1) $2-$3');if(digitos.length>2)return digitos.replace(/(\d{2})(\d+)/,'($1) $2');return digitos}
  function mascararCartao(valor){return apenasDigitos(valor).slice(0,16).replace(/(\d{4})(?=\d)/g,'$1 ')}
  function mascararValidade(valor){var digitos=apenasDigitos(valor).slice(0,4);return digitos.length>2?digitos.slice(0,2)+'/'+digitos.slice(2):digitos}

  $('cpf').addEventListener('input',function(evento){evento.target.value=mascararCpf(evento.target.value)});
  $('telefone').addEventListener('input',function(evento){evento.target.value=mascararTelefone(evento.target.value)});
  $('numeroCartao').addEventListener('input',function(evento){evento.target.value=mascararCartao(evento.target.value)});
  $('validadeCartao').addEventListener('input',function(evento){evento.target.value=mascararValidade(evento.target.value)});
  $('codigoSeguranca').addEventListener('input',function(evento){evento.target.value=apenasDigitos(evento.target.value).slice(0,4)});


  function exibirErro(id,mensagem){
    var elemento=document.querySelector('[data-for="'+id+'"]');if(elemento)elemento.textContent=mensagem||'';
    var campo=$(id);if(campo&&campo.type!=='checkbox')campo.classList.toggle('invalido',!!mensagem);
    return !mensagem;
  }
  function validar(){
    var ok=true,primeiroErro=null;
    function verificar(id,condicao,mensagem){var valido=exibirErro(id,condicao?'':mensagem);if(!valido){ok=false;if(!primeiroErro)primeiroErro=id}}
    verificar('nome',$('nome').value.trim().split(/\s+/).length>=2,'Informe nome e sobrenome.');
    verificar('cpf',cpfValido($('cpf').value),'CPF inválido. Confira os números.');
    var nascimento=$('dataNascimento').value, idade=nascimento?(Date.now()-new Date(nascimento))/31557600000:0;
    verificar('dataNascimento',nascimento&&idade>=16&&idade<110,'Informe uma data de nascimento válida.');
    verificar('email',/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test($('email').value),'Informe um e-mail válido.');
    var telefone=apenasDigitos($('telefone').value);
    verificar('telefone',telefone.length>=10,'Informe o DDD e o número.');
    verificar('aceite',$('aceite').checked,'Aceite os termos para continuar.');
    if(formaPagamento==='cartao'){
      verificar('numeroCartao',apenasDigitos($('numeroCartao').value).length>=13,'Número de cartão incompleto.');
      verificar('nomeCartao',$('nomeCartao').value.trim().length>2,'Informe o nome como está no cartão.');
      var valor=$('validadeCartao').value.split('/'),mes=+valor[0],ano=+valor[1]+2000,agora=new Date();
      verificar('validadeCartao',valor.length===2&&mes>=1&&mes<=12&&(ano>agora.getFullYear()||(ano===agora.getFullYear()&&mes>=agora.getMonth()+1)),'Validade inválida.');
      verificar('codigoSeguranca',apenasDigitos($('codigoSeguranca').value).length>=3,'Código incompleto.');
    }
    if(primeiroErro&&$(primeiroErro).focus)$(primeiroErro).focus();
    return ok;
  }

  $('formulario').addEventListener('submit',async function(evento){
    evento.preventDefault();$('erroGeral').textContent='';
    if(!validar())return;
    var botao=$('pagar');botao.disabled=true;botao.textContent='Processando pagamento…';
    try{
      var configuracao=await (await fetch('/api/config')).json();
      var mp=new MercadoPago(configuracao.chavePublicaMp,{locale:'pt-BR'});
      var valor=$('validadeCartao').value.split('/');
      var token=await mp.createCardToken({cardNumber:apenasDigitos($('numeroCartao').value),cardholderName:$('nomeCartao').value.trim(),cardExpirationMonth:valor[0],cardExpirationYear:'20'+valor[1],securityCode:$('codigoSeguranca').value,identificationType:'CPF',identificationNumber:apenasDigitos($('cpf').value)});
      var resposta=await fetch('/api/subscribe',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({nome:$('nome').value.trim(),cpf:apenasDigitos($('cpf').value),dataNascimento:$('dataNascimento').value,email:$('email').value.trim(),telefone:apenasDigitos($('telefone').value),aceite:$('aceite').checked,tokenCartao:token.id})});
      var dados=await resposta.json();
      if(!resposta.ok)throw new Error(dados.erro||'Não foi possível concluir a assinatura.');
      $('primeiroNome').textContent=$('nome').value.trim().split(/\s+/)[0];
      if(dados.situacao==='ativa'&&dados.numeroSorte){$('numeroSorte').textContent=String(dados.numeroSorte).padStart(6,'0')}
      else{document.querySelector('.agradecimento .numeroSorte').style.display='none';document.querySelector('.agradecimento>p').textContent='Recebemos sua assinatura. Assim que o Mercado Pago confirmar o pagamento, você recebe a confirmação por e-mail.'}
      if(dados.urlWhatsapp){$('grupoWhatsapp').href=dados.urlWhatsapp}else{$('grupoWhatsapp').style.display='none'}
      $('areaAssinatura').style.display='none';
      $('agradecimento').style.display='block';
      $('agradecimento').focus();
    }catch(erro){
      var mensagem=erro&&erro.message;
      if(!mensagem&&erro&&erro.cause&&erro.cause[0])mensagem=erro.cause[0].description;
      $('erroGeral').textContent=mensagem||'Falha ao processar o pagamento. Tente novamente.';
      botao.disabled=false;botao.textContent='Assinar por R$ 69,90/mês';
    }
  });

  $('pagar').disabled = false;
})();
