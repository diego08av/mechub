const abas = Array.from(document.querySelectorAll('[role="tab"]'));
const paineis = Array.from(document.querySelectorAll('[role="tabpanel"]'));

const form = document.querySelector('#formulario');
const botoesArea = document.querySelector('#botoes-area');
const botoesEquip = document.querySelector('#botoes-equipamento');
const areaSelect = document.querySelector('#area-equipamento');
const equipSelect = document.querySelector('#equipamento');
const blocoMotor = document.querySelector('#bloco-variaveis-motor');
const motorSubsistema = document.querySelector('#motor-subsistema');
const motorCondicao = document.querySelector('#motor-condicao');
const motorIndicio = document.querySelector('#motor-indicio');
const notaSuporte = document.querySelector('#nota-suporte-equipamento');
const campo = document.querySelector('#descricao');
const contador = document.querySelector('#contador');
const erroCampo = document.querySelector('#erro-campo');
const usarIaInput = document.querySelector('#usar-ia');
const notaIaStatus = document.querySelector('#nota-ia-status');
const botao = document.querySelector('#analisar');
const botaoLimpar = document.querySelector('#limpar');
const botaoReconectar = document.querySelector('#tentar-novamente');
const barraEstado = document.querySelector('#barra-estado');
const estado = document.querySelector('#estado');
const blocoVazio = document.querySelector('#vazio');
const blocoResultado = document.querySelector('#resultado');
const seloOrigemIa = document.querySelector('#selo-origem-ia');
const avisoFallbackIa = document.querySelector('#aviso-fallback-ia');
const notaOrigemIa = document.querySelector('#nota-origem-ia');
const chatMensagens = document.querySelector('#chat-mensagens');
const formChatIa = document.querySelector('#form-chat-ia');
const chatPergunta = document.querySelector('#chat-pergunta');
const chatEnviar = document.querySelector('#chat-enviar');
const chatErro = document.querySelector('#chat-erro');
const chatChips = Array.from(document.querySelectorAll('[data-chat-sugestao]'));
const btnIrOperacional = document.querySelector('#ir-operacional');
const btnIrVibracao = document.querySelector('#ir-vibracao');

const formOp = document.querySelector('#form-operacional');
const opTipo = document.querySelector('#op-tipo');
const opBotoesTipo = Array.from(document.querySelectorAll('[data-op-tipo-btn]'));
const opTempAr = document.querySelector('#op-temp-ar');
const opTempProc = document.querySelector('#op-temp-proc');
const opRpm = document.querySelector('#op-rpm');
const opTorque = document.querySelector('#op-torque');
const opDesgaste = document.querySelector('#op-desgaste');
const opErro = document.querySelector('#op-erro');
const opAnalisar = document.querySelector('#op-analisar');
const opLimpar = document.querySelector('#op-limpar');
const opVazio = document.querySelector('#op-vazio');
const opResultado = document.querySelector('#op-resultado');

let disponivel = false;
let opDisponivel = false;
let iaDisponivel = false;
let catalogoAreas = [];
let contextoAtivo = null;
let chatHistorico = [];
let chatCarregando = false;
let chatSessaoId = 0;

function ativarAba(abaAlvo) {
  abas.forEach((aba) => {
    const selecionada = aba === abaAlvo;
    aba.classList.toggle('ativa', selecionada);
    aba.setAttribute('aria-selected', selecionada ? 'true' : 'false');
    aba.tabIndex = selecionada ? 0 : -1;
  });
  paineis.forEach((painel) => {
    painel.hidden = painel.id !== abaAlvo.getAttribute('aria-controls');
  });
}

abas.forEach((aba, indice) => {
  aba.addEventListener('click', () => ativarAba(aba));
  aba.addEventListener('keydown', (evento) => {
    if (evento.key === 'ArrowRight') {
      const prox = abas[(indice + 1) % abas.length];
      ativarAba(prox);
      prox.focus();
    } else if (evento.key === 'ArrowLeft') {
      const ant = abas[(indice - 1 + abas.length) % abas.length];
      ativarAba(ant);
      ant.focus();
    }
  });
});

if (btnIrOperacional) {
  btnIrOperacional.addEventListener('click', () => {
    const abaOp = document.querySelector('#tab-operacional');
    ativarAba(abaOp);
    abaOp.focus();
  });
}

if (btnIrVibracao) {
  btnIrVibracao.addEventListener('click', () => {
    const abaVib = document.querySelector('#tab-vibracao');
    ativarAba(abaVib);
    abaVib.focus();
  });
}

function mostrarErroGlobal(mensagem) {
  barraEstado.dataset.estado = 'erro';
  estado.textContent = mensagem;
  barraEstado.hidden = false;
}

function ocultarErroGlobal() {
  barraEstado.hidden = true;
}

function atualizarContador() {
  contador.textContent = `${campo.value.length.toLocaleString('pt-BR')} / 2.000`;
}

function mostrarErro(mensagem) {
  erroCampo.textContent = `⚠ ${mensagem}`;
  erroCampo.hidden = false;
  campo.setAttribute('aria-invalid', 'true');
}

function limparErro() {
  erroCampo.textContent = '';
  erroCampo.hidden = true;
  campo.removeAttribute('aria-invalid');
}

function mostrarErroOp(mensagem) {
  opErro.textContent = `⚠ ${mensagem}`;
  opErro.hidden = false;
}

function limparErroOp() {
  opErro.textContent = '';
  opErro.hidden = true;
}

function atualizarEstadoIa(assistenteIa) {
  iaDisponivel = Boolean(assistenteIa && assistenteIa.disponivel === true);
  if (!usarIaInput) return;

  if (iaDisponivel) {
    usarIaInput.disabled = false;
    usarIaInput.checked = true;
    if (notaIaStatus) {
      notaIaStatus.textContent = '';
      notaIaStatus.hidden = true;
    }
  } else {
    usarIaInput.checked = false;
    usarIaInput.disabled = true;
    if (notaIaStatus) {
      notaIaStatus.textContent = (assistenteIa && assistenteIa.mensagem)
        ? assistenteIa.mensagem
        : 'Configure GEMINI_API_KEY no arquivo .env para ativar a IA.';
      notaIaStatus.hidden = false;
    }
  }
}

function mostrarErroChat(mensagem) {
  if (!chatErro) return;
  chatErro.textContent = `⚠ ${mensagem}`;
  chatErro.hidden = false;
  if (chatPergunta) chatPergunta.setAttribute('aria-invalid', 'true');
}

function limparErroChat() {
  if (!chatErro) return;
  chatErro.textContent = '';
  chatErro.hidden = true;
  if (chatPergunta) chatPergunta.removeAttribute('aria-invalid');
}

function definirEstadoCarregandoChat(carregando) {
  chatCarregando = carregando;
  if (chatEnviar) {
    chatEnviar.disabled = carregando;
    chatEnviar.textContent = carregando ? 'Respondendo...' : 'Perguntar';
  }
  if (chatPergunta) {
    chatPergunta.disabled = carregando;
  }
  chatChips.forEach((chip) => {
    chip.disabled = carregando;
  });
}

function resetarChat() {
  chatSessaoId += 1;
  contextoAtivo = null;
  chatHistorico = [];
  definirEstadoCarregandoChat(false);
  limparErroChat();
  if (chatMensagens) chatMensagens.replaceChildren();
  if (chatPergunta) chatPergunta.value = '';
}

function anexarInlineFormatado(elemento, texto) {
  const bruto = String(texto || '');
  const padrao = /(\*\*([^*\n]+)\*\*|`([^`\n]+)`|\*([^*\n]+)\*)/g;
  let ultimo = 0;
  let match;

  while ((match = padrao.exec(bruto)) !== null) {
    if (match.index > ultimo) {
      elemento.append(document.createTextNode(bruto.slice(ultimo, match.index)));
    }
    if (match[2] !== undefined) {
      const strong = document.createElement('strong');
      strong.textContent = match[2];
      elemento.append(strong);
    } else if (match[3] !== undefined) {
      const code = document.createElement('code');
      code.textContent = match[3];
      elemento.append(code);
    } else if (match[4] !== undefined) {
      const em = document.createElement('em');
      em.textContent = match[4];
      elemento.append(em);
    }
    ultimo = padrao.lastIndex;
  }

  if (ultimo < bruto.length) {
    elemento.append(document.createTextNode(bruto.slice(ultimo)));
  }
}

function renderizarTextoFormatado(container, texto) {
  container.replaceChildren();
  const linhas = String(texto || '').replace(/\r\n?/g, '\n').split('\n');
  let paragrafo = [];
  let listaAtual = null;
  let tipoLista = null;

  const descarregarParagrafo = () => {
    if (!paragrafo.length) return;
    const p = document.createElement('p');
    anexarInlineFormatado(p, paragrafo.join(' '));
    container.append(p);
    paragrafo = [];
  };

  const descarregarLista = () => {
    if (!listaAtual) return;
    container.append(listaAtual);
    listaAtual = null;
    tipoLista = null;
  };

  linhas.forEach((linhaBruta) => {
    const linha = linhaBruta.trim();
    if (!linha) {
      descarregarParagrafo();
      descarregarLista();
      return;
    }

    const mTitulo = linha.match(/^#{1,4}\s+(.+)$/);
    if (mTitulo) {
      descarregarParagrafo();
      descarregarLista();
      const pTitulo = document.createElement('p');
      pTitulo.className = 'texto-subtitulo';
      const strong = document.createElement('strong');
      anexarInlineFormatado(strong, mTitulo[1]);
      pTitulo.append(strong);
      container.append(pTitulo);
      return;
    }

    const mBullet = linha.match(/^[-*•]\s+(.+)$/);
    if (mBullet) {
      descarregarParagrafo();
      if (tipoLista !== 'ul') {
        descarregarLista();
        listaAtual = document.createElement('ul');
        tipoLista = 'ul';
      }
      const li = document.createElement('li');
      anexarInlineFormatado(li, mBullet[1]);
      listaAtual.append(li);
      return;
    }

    const mNum = linha.match(/^\d+[.)]\s+(.+)$/);
    if (mNum) {
      descarregarParagrafo();
      if (tipoLista !== 'ol') {
        descarregarLista();
        listaAtual = document.createElement('ol');
        tipoLista = 'ol';
      }
      const li = document.createElement('li');
      anexarInlineFormatado(li, mNum[1]);
      listaAtual.append(li);
      return;
    }

    descarregarLista();
    paragrafo.push(linha);
  });

  descarregarParagrafo();
  descarregarLista();
}

function adicionarMensagemChat({ papel, texto, origem = null, aviso = null }) {
  if (!chatMensagens) return;
  const bolha = document.createElement('div');
  bolha.className = papel === 'usuario' ? 'chat-msg chat-usuario' : 'chat-msg chat-assistente';

  const topo = document.createElement('div');
  topo.className = 'chat-msg-topo';

  const rotulo = document.createElement('span');
  rotulo.className = 'chat-papel';
  rotulo.textContent = papel === 'usuario' ? 'Você' : 'Assistente';
  topo.append(rotulo);

  if (papel === 'assistente' && origem) {
    const badge = document.createElement('span');
    const ehGemini = origem === 'gemini';
    badge.className = ehGemini ? 'chat-origem gemini' : 'chat-origem local';
    badge.textContent = ehGemini ? 'Gemini' : 'Local';
    topo.append(badge);
  }

  let corpo;
  if (papel === 'assistente') {
    corpo = document.createElement('div');
    corpo.className = 'chat-texto texto-formatado';
    renderizarTextoFormatado(corpo, texto);
  } else {
    corpo = document.createElement('p');
    corpo.className = 'chat-texto';
    corpo.textContent = texto;
  }

  bolha.append(topo, corpo);

  if (papel === 'assistente' && origem === 'local' && aviso) {
    const nota = document.createElement('p');
    nota.className = 'chat-aviso';
    nota.textContent = aviso;
    bolha.append(nota);
  }

  chatMensagens.append(bolha);
  chatMensagens.scrollTop = chatMensagens.scrollHeight;
}

async function enviarPerguntaChat(textoBruto) {
  if (chatCarregando) return;
  limparErroChat();

  if (!disponivel || !contextoAtivo) {
    mostrarErroChat('Realize uma análise antes de enviar uma pergunta.');
    return;
  }

  const pergunta = String(textoBruto || '').trim();
  if (pergunta.length < 2) {
    mostrarErroChat('Escreva uma pergunta com pelo menos 2 caracteres.');
    if (chatPergunta) chatPergunta.focus();
    return;
  }
  if (pergunta.length > 600) {
    mostrarErroChat('A pergunta pode ter no máximo 600 caracteres.');
    if (chatPergunta) chatPergunta.focus();
    return;
  }

  if (chatPergunta) chatPergunta.value = pergunta;
  const sessaoAtual = chatSessaoId;
  const historicoEnvio = chatHistorico.slice(-12);
  let respondeuComSucesso = false;
  definirEstadoCarregandoChat(true);

  try {
    const resposta = await fetch('/api/assistente/perguntar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        pergunta,
        contexto: contextoAtivo,
        historico: historicoEnvio,
      }),
    });
    let dados = {};
    try {
      dados = await resposta.json();
    } catch (_) {
      dados = {};
    }
    if (sessaoAtual !== chatSessaoId) return;

    if (!resposta.ok) {
      throw new Error(dados.mensagem || 'Não foi possível responder agora. Tente novamente.');
    }

    const textoResposta = (dados.resposta && String(dados.resposta).trim())
      ? String(dados.resposta).trim()
      : 'Não foi possível montar uma resposta com as informações atuais.';
    const origem = dados.origem === 'gemini' ? 'gemini' : 'local';
    let aviso = (dados.aviso && String(dados.aviso).trim()) ? String(dados.aviso).trim() : '';
    if (!aviso && dados.erro_fallback === 'cota_excedida') {
      aviso = 'Limite gratuito do Gemini atingido; resposta gerada localmente.';
    }

    adicionarMensagemChat({ papel: 'usuario', texto: pergunta });
    adicionarMensagemChat({ papel: 'assistente', texto: textoResposta, origem, aviso });

    chatHistorico.push({ papel: 'usuario', texto: pergunta });
    chatHistorico.push({ papel: 'assistente', texto: textoResposta });
    if (chatHistorico.length > 12) {
      chatHistorico = chatHistorico.slice(-12);
    }

    if (chatPergunta) {
      chatPergunta.value = '';
    }
    respondeuComSucesso = true;
  } catch (erro) {
    if (sessaoAtual !== chatSessaoId) return;
    const msg = erro.message === 'Failed to fetch'
      ? 'Não foi possível conectar ao servidor local. Confira se a aplicação continua aberta e tente novamente.'
      : erro.message;
    mostrarErroChat(msg);
  } finally {
    if (sessaoAtual === chatSessaoId) {
      definirEstadoCarregandoChat(false);
      if (chatPergunta && respondeuComSucesso) {
        chatPergunta.focus({ preventScroll: true });
      }
    }
  }
}

function atualizarNotaSuporte() {
  const areaObj = catalogoAreas.find((a) => a.id === areaSelect.value);
  const eqObj = areaObj ? areaObj.equipamentos.find((e) => e.id === equipSelect.value) : null;
  if (eqObj && eqObj.nivel === 'textual_limitado') {
    notaSuporte.textContent = `Cobertura limitada para ${eqObj.nome.toLowerCase()}; a análise usará os sintomas descritos.`;
    notaSuporte.hidden = false;
  } else {
    notaSuporte.textContent = '';
    notaSuporte.hidden = true;
  }
}

function selecionarEquipamento(equipId) {
  equipSelect.value = equipId;
  Array.from(botoesEquip.querySelectorAll('.opcao-btn')).forEach((btn) => {
    const ativo = btn.dataset.id === equipId;
    btn.classList.toggle('ativo', ativo);
    btn.setAttribute('aria-pressed', ativo ? 'true' : 'false');
  });
  if (blocoMotor) {
    blocoMotor.hidden = equipId !== 'motor';
  }
  atualizarNotaSuporte();
}

function popularVariaveisMotor(variaveisMotor) {
  if (!variaveisMotor || !motorSubsistema || !motorCondicao || !motorIndicio) return;
  const preencher = (sel, lista) => {
    sel.replaceChildren();
    (lista || []).forEach((op) => {
      const opt = document.createElement('option');
      opt.value = op.id;
      opt.textContent = op.nome;
      sel.append(opt);
    });
  };
  preencher(motorSubsistema, variaveisMotor.subsistema && variaveisMotor.subsistema.opcoes);
  preencher(motorCondicao, variaveisMotor.condicao && variaveisMotor.condicao.opcoes);
  preencher(motorIndicio, variaveisMotor.indicio && variaveisMotor.indicio.opcoes);
}

function resetarVariaveisMotor() {
  if (motorSubsistema) motorSubsistema.value = 'nao_informado';
  if (motorCondicao) motorCondicao.value = 'nao_informado';
  if (motorIndicio) motorIndicio.value = 'nenhum';
}

function popularEquipamentosParaArea(areaId, equipamentoPreferido = null) {
  const areaObj = catalogoAreas.find((a) => a.id === areaId) || catalogoAreas[0];
  equipSelect.replaceChildren();
  botoesEquip.replaceChildren();
  if (!areaObj || !areaObj.equipamentos.length) return;

  areaObj.equipamentos.forEach((eq) => {
    const opt = document.createElement('option');
    opt.value = eq.id;
    opt.textContent = eq.nome;
    opt.disabled = !eq.selecionavel;
    equipSelect.append(opt);

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'opcao-btn';
    btn.dataset.id = eq.id;
    btn.textContent = eq.nome;
    btn.disabled = !eq.selecionavel;
    btn.setAttribute('aria-pressed', 'false');
    btn.addEventListener('click', () => selecionarEquipamento(eq.id));
    botoesEquip.append(btn);
  });

  const inicial = (equipamentoPreferido && areaObj.equipamentos.some((e) => e.id === equipamentoPreferido))
    ? equipamentoPreferido
    : areaObj.equipamentos[0].id;
  selecionarEquipamento(inicial);
}

function selecionarArea(areaId, equipamentoPreferido = null) {
  areaSelect.value = areaId;
  Array.from(botoesArea.querySelectorAll('.opcao-btn')).forEach((btn) => {
    const ativo = btn.dataset.id === areaId;
    btn.classList.toggle('ativo', ativo);
    btn.setAttribute('aria-pressed', ativo ? 'true' : 'false');
  });
  popularEquipamentosParaArea(areaId, equipamentoPreferido);
}

function popularCatalogoAreas(areas) {
  catalogoAreas = areas || [];
  areaSelect.replaceChildren();
  botoesArea.replaceChildren();
  if (!catalogoAreas.length) return;

  catalogoAreas.forEach((a) => {
    const opt = document.createElement('option');
    opt.value = a.id;
    opt.textContent = a.nome;
    areaSelect.append(opt);

    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'opcao-btn';
    btn.dataset.id = a.id;
    btn.textContent = a.nome;
    btn.setAttribute('aria-pressed', 'false');
    btn.addEventListener('click', () => selecionarArea(a.id));
    botoesArea.append(btn);
  });

  selecionarArea(catalogoAreas[0].id);
}

function definirTipoOperacional(tipo) {
  opTipo.value = tipo;
  opBotoesTipo.forEach((btn) => {
    const ativo = btn.dataset.opTipoBtn === tipo;
    btn.classList.toggle('ativo', ativo);
    btn.setAttribute('aria-pressed', ativo ? 'true' : 'false');
  });
}

opBotoesTipo.forEach((btn) => {
  btn.addEventListener('click', () => definirTipoOperacional(btn.dataset.opTipoBtn));
});

campo.addEventListener('input', () => {
  atualizarContador();
  if (!erroCampo.hidden) limparErro();
});

document.querySelectorAll('[data-exemplo]').forEach((el) => {
  el.addEventListener('click', () => {
    const areaEx = el.dataset.area;
    const eqEx = el.dataset.equipamento;
    if (areaEx && catalogoAreas.some((a) => a.id === areaEx)) {
      selecionarArea(areaEx, eqEx);
    }
    campo.value = el.dataset.exemplo;
    atualizarContador();
    limparErro();
    campo.focus();
  });
});

botaoLimpar.addEventListener('click', () => {
  campo.value = '';
  atualizarContador();
  limparErro();
  resetarVariaveisMotor();
  resetarChat();
  if (seloOrigemIa) {
    seloOrigemIa.textContent = '';
    seloOrigemIa.hidden = true;
  }
  if (avisoFallbackIa) {
    avisoFallbackIa.textContent = '';
    avisoFallbackIa.hidden = true;
  }
  if (notaOrigemIa) {
    notaOrigemIa.textContent = '';
  }
  blocoResultado.hidden = true;
  blocoVazio.hidden = false;
  campo.focus();
});

if (chatPergunta) {
  chatPergunta.addEventListener('input', () => {
    if (chatErro && !chatErro.hidden) limparErroChat();
  });
}

if (formChatIa) {
  formChatIa.addEventListener('submit', (evento) => {
    evento.preventDefault();
    enviarPerguntaChat(chatPergunta ? chatPergunta.value : '');
  });
}

chatChips.forEach((chip) => {
  chip.addEventListener('click', () => {
    enviarPerguntaChat(chip.dataset.chatSugestao || chip.textContent);
  });
});

botaoReconectar.addEventListener('click', () => {
  carregar();
});

async function carregar() {
  ocultarErroGlobal();
  botao.disabled = true;
  opAnalisar.disabled = true;
  if (usarIaInput) usarIaInput.disabled = true;

  try {
    const [respTexto, respCatalogo, respOp] = await Promise.all([
      fetch('/api/estado'),
      fetch('/api/catalogo/equipamentos'),
      fetch('/api/operacional/estado'),
    ]);
    const dadosTexto = await respTexto.json();
    const dadosCatalogo = respCatalogo.ok ? await respCatalogo.json() : { areas: [] };
    const dadosOp = await respOp.json();

    if (!respTexto.ok) {
      throw new Error(dadosTexto.mensagem || 'O serviço de análise de relatos não está disponível.');
    }
    disponivel = true;
    botao.disabled = false;
    atualizarEstadoIa(dadosTexto.assistente_ia);

    popularVariaveisMotor(dadosCatalogo.variaveis_motor);
    popularCatalogoAreas(dadosCatalogo.areas || []);

    const lista = document.querySelector('#categorias');
    lista.replaceChildren();
    dadosTexto.categorias.forEach((categoria) => {
      const li = document.createElement('li');
      li.textContent = categoria;
      lista.append(li);
    });

    if (respOp.ok && dadosOp.disponivel) {
      opDisponivel = true;
      opAnalisar.disabled = false;
    } else {
      opDisponivel = false;
    }
  } catch (erro) {
    disponivel = false;
    opDisponivel = false;
    iaDisponivel = false;
    botao.disabled = true;
    opAnalisar.disabled = true;
    if (usarIaInput) {
      usarIaInput.checked = false;
      usarIaInput.disabled = true;
    }
    if (notaIaStatus) {
      notaIaStatus.textContent = '';
      notaIaStatus.hidden = true;
    }
    const msg = erro.message === 'Failed to fetch'
      ? 'Não foi possível conectar ao servidor local. Verifique se a aplicação está aberta e tente novamente.'
      : erro.message;
    mostrarErroGlobal(msg);
  }
}

form.addEventListener('submit', async (evento) => {
  evento.preventDefault();
  limparErro();

  if (!disponivel) {
    mostrarErro('O serviço de análise ainda não está pronto. Tente reconectar.');
    return;
  }

  if (!campo.value.trim()) {
    mostrarErro('Descreva o problema observado antes de analisar.');
    campo.focus();
    return;
  }

  botao.disabled = true;
  botao.textContent = 'Analisando…';

  try {
    const payload = {
      texto: campo.value,
      usar_ia: Boolean(usarIaInput && usarIaInput.checked),
    };
    if (areaSelect.value) payload.area = areaSelect.value;
    if (equipSelect.value) payload.equipamento = equipSelect.value;
    if (equipSelect.value === 'motor' && motorSubsistema && motorCondicao && motorIndicio) {
      const sub = motorSubsistema.value;
      const cond = motorCondicao.value;
      const ind = motorIndicio.value;
      if (sub !== 'nao_informado' || cond !== 'nao_informado' || ind !== 'nenhum') {
        payload.variaveis_motor = { subsistema: sub, condicao: cond, indicio: ind };
      }
    }

    const resposta = await fetch('/api/analisar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const dados = await resposta.json();
    if (!resposta.ok) {
      throw new Error(dados.mensagem || 'Não foi possível concluir a análise. Revise o texto e tente novamente.');
    }

    ocultarErroGlobal();
    resetarChat();
    blocoVazio.hidden = true;
    blocoResultado.hidden = false;

    const secoes = dados.secoes || {};
    const secA = secoes.A_informado || {};
    const secB = secoes.B_identificado || {};
    const secC = secoes.C_incertezas || {};
    const secD = secoes.D_investigacao || {};
    const iaRes = dados.assistente_ia || {};
    const iaUsada = iaRes.usado === true;

    const aceito = dados.status === 'classificado';
    const temSintomaReconhecido = (secA.sintomas_afirmados && secA.sintomas_afirmados.length > 0);
    const ehOod = Boolean(
      dados.interpretacao
      && dados.interpretacao.fora_do_dominio_objetos
      && dados.interpretacao.fora_do_dominio_objetos.length
    );
    const assistidaIaSemEnquadramento = !aceito
      && iaUsada
      && iaRes.relevante_mecanica !== false
      && !ehOod;

    const tipo = document.querySelector('#tipo');
    if (aceito) {
      tipo.textContent = `✓ ${secB.subtitulo_status || 'Ocorrência identificada'}`;
      tipo.className = 'etiqueta sucesso';
    } else if (assistidaIaSemEnquadramento) {
      tipo.textContent = '✦ Orientação técnica';
      tipo.className = 'etiqueta ia';
    } else if (temSintomaReconhecido && !ehOod) {
      tipo.textContent = `◎ ${secB.subtitulo_status || 'Sintoma reconhecido · Classificação inconclusiva'}`;
      tipo.className = 'etiqueta rejeitado';
    } else {
      tipo.textContent = `⚠ ${secB.subtitulo_status || 'Análise inconclusiva'}`;
      tipo.className = 'etiqueta rejeitado';
    }

    const tituloIa = (typeof iaRes.titulo_curto === 'string' && iaRes.titulo_curto.trim())
      ? iaRes.titulo_curto.trim()
      : '';
    document.querySelector('#categoria').textContent = assistidaIaSemEnquadramento
      ? (tituloIa || secB.titulo_resultado || 'Orientação técnica preliminar')
      : (secB.titulo_resultado || (aceito ? dados.categoria : 'Informações insuficientes para classificar'));

    const secundarios = dados.sintomas_secundarios || [];
    const extrasEl = document.querySelector('#sintomas-extras');
    if (aceito && secundarios.length > 0) {
      extrasEl.textContent = `Também citado no relato: ${secundarios.map((s) => s.nome.toLowerCase()).join(', ')}.`;
      extrasEl.hidden = false;
    } else {
      extrasEl.textContent = '';
      extrasEl.hidden = true;
    }

    const inconsEl = document.querySelector('#secao-a-inconsistencia');
    if (secA.inconsistencia_equipamento) {
      inconsEl.textContent = `⚠ ${secA.inconsistencia_equipamento}`;
      inconsEl.hidden = false;
    } else {
      inconsEl.textContent = '';
      inconsEl.hidden = true;
    }

    const interpretacaoLocal = secA.resumo_interpretacao || dados.explicacao;
    const interpretacaoIa = (iaUsada && typeof iaRes.interpretacao === 'string' && iaRes.interpretacao.trim())
      ? iaRes.interpretacao.trim()
      : '';
    const interpretacaoExibida = interpretacaoIa || interpretacaoLocal;
    renderizarTextoFormatado(document.querySelector('#resumo-interpretacao'), interpretacaoExibida);

    if (seloOrigemIa) {
      if (iaUsada && interpretacaoIa) {
        seloOrigemIa.textContent = 'Gemini';
        seloOrigemIa.hidden = false;
      } else {
        seloOrigemIa.textContent = '';
        seloOrigemIa.hidden = true;
      }
    }

    if (avisoFallbackIa) {
      if (payload.usar_ia && !iaUsada) {
        if (iaRes.erro_fallback === 'cota_excedida') {
          avisoFallbackIa.textContent = '⚠ Limite gratuito do Gemini atingido agora. Exibindo a explicação local normalmente.';
          avisoFallbackIa.hidden = false;
        } else if (iaRes.erro_fallback === 'indisponivel') {
          avisoFallbackIa.textContent = '⚠ Gemini indisponível no momento. Exibindo a explicação local normalmente.';
          avisoFallbackIa.hidden = false;
        } else if (iaRes.erro_fallback === 'chave_ausente') {
          avisoFallbackIa.textContent = '⚠ Chave do Gemini não configurada. Exibindo a explicação local.';
          avisoFallbackIa.hidden = false;
        } else if (iaRes.erro_fallback) {
          avisoFallbackIa.textContent = '⚠ Gemini indisponível no momento. Exibindo a explicação local normalmente.';
          avisoFallbackIa.hidden = false;
        } else {
          avisoFallbackIa.textContent = '';
          avisoFallbackIa.hidden = true;
        }
      } else {
        avisoFallbackIa.textContent = '';
        avisoFallbackIa.hidden = true;
      }
    }

    const hipotesesLocais = secD.hipoteses || [];
    const hipotesesIa = (iaUsada && Array.isArray(iaRes.hipoteses))
      ? iaRes.hipoteses.map((h) => String(h || '').trim()).filter(Boolean)
      : [];
    const hipoteses = hipotesesLocais.length > 0 ? hipotesesLocais : hipotesesIa;
    const blocoHipoteses = document.querySelector('#bloco-hipoteses');
    const listaHipoteses = document.querySelector('#lista-hipoteses');
    listaHipoteses.replaceChildren();
    hipoteses.forEach((h) => {
      const li = document.createElement('li');
      anexarInlineFormatado(li, h);
      listaHipoteses.append(li);
    });
    blocoHipoteses.hidden = hipoteses.length === 0;

    const secDPerg = document.querySelector('#secao-d-perguntas');
    secDPerg.replaceChildren();
    const perguntasIa = (iaUsada && Array.isArray(iaRes.perguntas))
      ? iaRes.perguntas.map((p) => String(p || '').trim()).filter(Boolean)
      : [];
    const perguntasLista = perguntasIa.length > 0
      ? perguntasIa
      : (secD.perguntas_prioritarias || (secD.perguntas || []).slice(0, 2));
    perguntasLista.forEach((p) => {
      const li = document.createElement('li');
      anexarInlineFormatado(li, p);
      secDPerg.append(li);
    });

    const atalhoBloco = document.querySelector('#atalho-modulo-bloco');
    const modRec = secD.modulo_recomendado;
    const modTxt = document.querySelector('#modulo-recomendado-texto');
    if (modRec && modRec.aba === 'vibracao') {
      modTxt.textContent = modRec.motivo;
      btnIrOperacional.hidden = true;
      btnIrVibracao.hidden = false;
      atalhoBloco.hidden = false;
    } else if (modRec && modRec.aba === 'operacional') {
      modTxt.textContent = modRec.motivo;
      btnIrOperacional.hidden = false;
      btnIrVibracao.hidden = true;
      atalhoBloco.hidden = false;
    } else {
      atalhoBloco.hidden = true;
    }

    contextoAtivo = {
      relato: payload.texto.trim(),
      area: secA.area_selecionada || payload.area || null,
      equipamento: secA.equipamento_efetivo || payload.equipamento || null,
      variaveis_motor: secA.variaveis_motor || payload.variaveis_motor || null,
      status: dados.status,
      categoria: dados.categoria || null,
      interpretacao: interpretacaoExibida,
      hipoteses,
      perguntas: perguntasLista,
      incertezas: secC.itens || [],
      sintomas_secundarios: secundarios
        .map((s) => (typeof s === 'string' ? s : s.nome))
        .filter(Boolean),
    };

    // Detalhes recolhíveis em "Sobre esta análise"
    const medidor = document.querySelector('#medidor');
    const temPontuacao = dados.pontuacao !== null && dados.pontuacao !== undefined;
    medidor.hidden = !temPontuacao;
    if (temPontuacao) {
      const valor = Math.round(dados.pontuacao * 100);
      document.querySelector('#pontuacao').textContent = `${valor}%`;
      document.querySelector('#barra').style.width = `${valor}%`;
      document.querySelector('#explicacao').textContent = dados.explicacao;
    }

    const termos = document.querySelector('#termos');
    termos.replaceChildren();
    (dados.termos_reconhecidos || []).forEach((termo) => {
      const item = document.createElement('span');
      item.textContent = termo;
      termos.append(item);
    });
    document.querySelector('#termos-bloco').hidden = !(dados.termos_reconhecidos || []).length;

    const secCLista = document.querySelector('#secao-c-lista');
    secCLista.replaceChildren();
    (secC.itens || []).forEach((item) => {
      const li = document.createElement('li');
      li.textContent = item;
      secCLista.append(li);
    });

    if (notaOrigemIa) {
      const notaBase = iaRes.nota_origem
        || 'Explicação gerada localmente sem chamada a API externa.';
      notaOrigemIa.textContent = assistidaIaSemEnquadramento
        ? `${notaBase} O classificador local (12 categorias) não atribuiu categoria automática fechada para este relato.`
        : notaBase;
    }

    document.querySelector('#limite').textContent = dados.limite_idioma;
  } catch (erro) {
    if (erro.message === 'Failed to fetch') {
      const msg = 'A conexão com o servidor local falhou. Confira se ele continua em execução e tente novamente.';
      mostrarErro(msg);
      mostrarErroGlobal(msg);
    } else {
      mostrarErro(erro.message);
    }
  } finally {
    botao.disabled = !disponivel;
    botao.textContent = 'Analisar ocorrência';
  }
});

document.querySelectorAll('[data-op-tipo]').forEach((el) => {
  el.addEventListener('click', () => {
    definirTipoOperacional(el.dataset.opTipo);
    opTempAr.value = el.dataset.opAr;
    opTempProc.value = el.dataset.opProc;
    opRpm.value = el.dataset.opRpm;
    opTorque.value = el.dataset.opTorque;
    opDesgaste.value = el.dataset.opDesgaste;
    limparErroOp();
    opAnalisar.focus();
  });
});

opLimpar.addEventListener('click', () => {
  definirTipoOperacional('M');
  opTempAr.value = '25.0';
  opTempProc.value = '35.5';
  opRpm.value = '1550';
  opTorque.value = '42.0';
  opDesgaste.value = '30';
  limparErroOp();
  opResultado.hidden = true;
  opVazio.hidden = false;
  opTempAr.focus();
});

formOp.addEventListener('submit', async (evento) => {
  evento.preventDefault();
  limparErroOp();

  if (!opDisponivel) {
    mostrarErroOp('O serviço de análise operacional não está carregado. Tente reconectar.');
    return;
  }

  const payload = {
    tipo: opTipo.value,
    temperatura_ar_c: Number(opTempAr.value),
    temperatura_processo_c: Number(opTempProc.value),
    rotacao_rpm: Number(opRpm.value),
    torque_nm: Number(opTorque.value),
    desgaste_min: Number(opDesgaste.value),
  };

  if (Object.values(payload).some((v) => typeof v === 'number' && !Number.isFinite(v))) {
    mostrarErroOp('Preencha todos os campos numéricos com valores válidos.');
    return;
  }

  opAnalisar.disabled = true;
  opAnalisar.textContent = 'Analisando…';

  try {
    const resposta = await fetch('/api/operacional/analisar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const dados = await resposta.json();
    if (!resposta.ok) {
      throw new Error(dados.mensagem || 'Não foi possível analisar os parâmetros operacionais.');
    }

    ocultarErroGlobal();
    opVazio.hidden = true;
    opResultado.hidden = false;

    const badge = document.querySelector('#op-tipo-badge');
    const mapasEstado = {
      normal: ['✓ Operação dentro do padrão', 'etiqueta sucesso'],
      alerta: ['⚠ Condição de risco identificada', 'etiqueta perigo'],
      incerto: ['◎ Zona incerta — Inspeção recomendada', 'etiqueta incerto'],
      fora_do_dominio: ['⛔ Parâmetros fora da faixa esperada', 'etiqueta perigo'],
    };
    const [textoBadge, classeBadge] = mapasEstado[dados.status] || ['ℹ Resultado operacional', 'etiqueta'];
    badge.textContent = textoBadge;
    badge.className = classeBadge;

    document.querySelector('#op-categoria').textContent = dados.categoria;
    document.querySelector('#op-explicacao').textContent = dados.explicacao;

    const riscoBloco = document.querySelector('#op-risco-bloco');
    const temRisco = dados.risco_falha !== null && dados.risco_falha !== undefined;
    riscoBloco.hidden = !temRisco;
    if (temRisco) {
      document.querySelector('#op-risco').textContent = `${Math.round(dados.risco_falha * 100)}%`;
    }

    const avisosBloco = document.querySelector('#op-avisos-bloco');
    const listaAvisos = document.querySelector('#op-avisos-dominio');
    listaAvisos.replaceChildren();
    const avisosDom = dados.avisos_dominio || [];
    avisosDom.forEach((av) => {
      const li = document.createElement('li');
      li.textContent = av;
      listaAvisos.append(li);
    });
    avisosBloco.hidden = avisosDom.length === 0;

    const gf = dados.grandezas_fisicas;
    const dl = document.querySelector('#op-grandezas');
    dl.replaceChildren();
    [
      ['Potência mecânica (P = τ·ω)', `${gf.potencia_w.toLocaleString('pt-BR')} W (${gf.potencia_kw.toLocaleString('pt-BR')} kW)`],
      ['Gradiente térmico (ΔT)', `${gf.delta_temp_k.toLocaleString('pt-BR')} K`],
      ['Esforço acumulado (τ·desgaste)', `${gf.sobreesforco_nm_min.toLocaleString('pt-BR')} Nm·min`],
      ['Velocidade angular (ω)', `${gf.velocidade_angular_rad_s.toLocaleString('pt-BR')} rad/s`],
    ].forEach(([titulo, valor]) => {
      const div = document.createElement('div');
      div.className = 'fisica-item';
      const dt = document.createElement('dt');
      dt.textContent = titulo;
      const dd = document.createElement('dd');
      dd.textContent = valor;
      div.append(dt, dd);
      dl.append(div);
    });

    const distBloco = document.querySelector('#op-distribuicao-bloco');
    const listaProbs = document.querySelector('#op-distribuicao');
    listaProbs.replaceChildren();
    const dist = dados.distribuicao || [];
    distBloco.hidden = dist.length === 0;
    dist.forEach((item) => {
      const pct = Math.round(item.probabilidade * 100);
      const linha = document.createElement('div');
      linha.className = 'prob-item';
      const cab = document.createElement('div');
      cab.className = 'prob-cabecalho';
      const nome = document.createElement('span');
      nome.textContent = item.rotulo;
      const val = document.createElement('strong');
      val.textContent = `${pct}%`;
      cab.append(nome, val);

      const trilho = document.createElement('div');
      trilho.className = 'trilho';
      const barra = document.createElement('div');
      barra.className = 'prob-barra';
      barra.style.width = `${pct}%`;
      trilho.append(barra);

      linha.append(cab, trilho);
      listaProbs.append(linha);
    });

    const listaFatores = document.querySelector('#op-fatores');
    listaFatores.replaceChildren();
    (dados.evidencias_modelo || dados.fatores_fisicos || []).forEach((fator) => {
      const li = document.createElement('li');
      li.textContent = fator;
      listaFatores.append(li);
    });

    const listaRegras = document.querySelector('#op-regras-sinteticas');
    listaRegras.replaceChildren();
    (dados.regras_gerador_sintetico || []).forEach((regra) => {
      const li = document.createElement('li');
      li.textContent = regra;
      listaRegras.append(li);
    });

    document.querySelector('#op-aviso').textContent = dados.aviso;
  } catch (erro) {
    mostrarErroOp(erro.message === 'Failed to fetch' ? 'Falha de conexão com o servidor local.' : erro.message);
  } finally {
    opAnalisar.disabled = !opDisponivel;
    opAnalisar.textContent = 'Analisar grandezas';
  }
});

atualizarContador();
carregar();
