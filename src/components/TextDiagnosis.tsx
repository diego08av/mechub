import type {FormEvent, MutableRefObject} from 'react';
import {
  Activity,
  AlertTriangle,
  Cog,
  Disc,
  Droplets,
  Fan,
  Flame,
  Gauge,
  HelpCircle,
  Layers,
  Link2,
  Repeat,
  RotateCcw,
  Search,
  Send,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Wind,
  Wrench,
} from 'lucide-react';
import {Button} from '@astryxdesign/core/Button';
import {Card} from '@astryxdesign/core/Card';
import {
  ChatMessage,
  ChatMessageBubble,
  ChatMessageList,
} from '@astryxdesign/core/Chat';
import {CheckboxInput} from '@astryxdesign/core/CheckboxInput';
import {Collapsible} from '@astryxdesign/core/Collapsible';
import {Divider} from '@astryxdesign/core/Divider';
import {Grid} from '@astryxdesign/core/Grid';
import {Heading} from '@astryxdesign/core/Heading';
import {Icon} from '@astryxdesign/core/Icon';
import {HStack, StackItem, VStack} from '@astryxdesign/core/Layout';
import {List, ListItem} from '@astryxdesign/core/List';
import {Markdown} from '@astryxdesign/core/Markdown';
import {ProgressBar} from '@astryxdesign/core/ProgressBar';
import {Section} from '@astryxdesign/core/Section';
import {Selector} from '@astryxdesign/core/Selector';
import {StatusDot} from '@astryxdesign/core/StatusDot';
import {Text} from '@astryxdesign/core/Text';
import {TextArea} from '@astryxdesign/core/TextArea';
import {TextInput} from '@astryxdesign/core/TextInput';
import {ToggleButton} from '@astryxdesign/core/ToggleButton';
import {Token} from '@astryxdesign/core/Token';
import {
  analisarRelato,
  perguntarAssistente,
  type AnalisarRelatoPayload,
  type AnalisarRelatoResponse,
  type AreaCatalogo,
  type AssistenteIaStatus,
  type ContextoChatAtivo,
  type TurnoChatHistorico,
  type VariaveisMotorCatalogo,
} from '../api/mechubApi';

export interface ChatMensagemExibida {
  id: number;
  papel: 'usuario' | 'assistente';
  texto: string;
  origem?: 'gemini' | 'local';
  aviso?: string | null;
}

export interface TextDiagnosisState {
  areaId: string;
  equipId: string;
  subsistema: string;
  condicao: string;
  indicio: string;
  descricao: string;
  usarIa: boolean;
  iaEditadaPeloUsuario: boolean;
  erroCampo: string | null;
  analisando: boolean;
  usouIaNoPedido: boolean;
  resultado: AnalisarRelatoResponse | null;
  contextoAtivo: ContextoChatAtivo | null;
  chatMensagens: ChatMensagemExibida[];
  chatHistorico: TurnoChatHistorico[];
  chatPergunta: string;
  chatErro: string | null;
  chatCarregando: boolean;
}

export function createInitialTextDiagnosisState(): TextDiagnosisState {
  return {
    areaId: '',
    equipId: '',
    subsistema: 'nao_informado',
    condicao: 'nao_informado',
    indicio: 'nenhum',
    descricao: '',
    usarIa: false,
    iaEditadaPeloUsuario: false,
    erroCampo: null,
    analisando: false,
    usouIaNoPedido: false,
    resultado: null,
    contextoAtivo: null,
    chatMensagens: [],
    chatHistorico: [],
    chatPergunta: '',
    chatErro: null,
    chatCarregando: false,
  };
}

const ICONE_POR_EQUIPAMENTO: Record<string, typeof Cog> = {
  motor: Cog,
  bomba: Droplets,
  ventilador: Fan,
  compressor: Wind,
  redutor: SlidersHorizontal,
  rolamento: Disc,
  engrenagem: Cog,
  acoplamento: Link2,
  correia_polia: Repeat,
  bomba_hidraulica: Droplets,
  valvula: SlidersHorizontal,
  cilindro: Gauge,
  tubulacao: Activity,
  trocador_calor: Flame,
  nao_identificado: HelpCircle,
};

const EXEMPLOS_RAPIDOS = [
  {
    rotulo: 'Vazamento perto do eixo',
    area: 'rotativas',
    equipamento: 'bomba',
    texto: 'A bomba tá pingando óleo perto do eixo.',
  },
  {
    rotulo: 'Negação com vibração',
    area: 'rotativas',
    equipamento: 'motor',
    texto: 'O motor não está superaquecendo, mas está vibrando muito.',
  },
  {
    rotulo: 'Texto com erro de digitação',
    area: 'rotativas',
    equipamento: 'bomba',
    texto: 'A bonba ta vazano.',
  },
  {
    rotulo: 'Múltiplos sintomas',
    area: 'rotativas',
    equipamento: 'bomba',
    texto: 'A bomba está vazando e fazendo barulho.',
  },
  {
    rotulo: 'Apenas ruído (inconclusivo)',
    area: 'rotativas',
    equipamento: 'motor',
    texto: 'O motor faz barulho.',
  },
  {
    rotulo: 'Relato vago',
    area: 'geral',
    equipamento: 'nao_identificado',
    texto: 'A máquina está estranha.',
  },
] as const;

const CHIPS_CHAT = [
  {
    label: 'O que checar primeiro?',
    pergunta: 'O que checar primeiro?',
    icon: Search,
  },
  {
    label: 'Quais riscos se continuar operando?',
    pergunta: 'Quais riscos se continuar operando?',
    icon: AlertTriangle,
  },
  {
    label: 'O que medir antes de desmontar?',
    pergunta: 'O que medir antes de desmontar?',
    icon: Gauge,
  },
] as const;

interface TextDiagnosisProps {
  disponivel: boolean;
  carregandoInicial: boolean;
  categorias: string[];
  assistenteIa: AssistenteIaStatus | null;
  catalogoAreas: AreaCatalogo[];
  variaveisMotor: VariaveisMotorCatalogo | null;
  state: TextDiagnosisState;
  onStateChange: (updater: (prev: TextDiagnosisState) => TextDiagnosisState) => void;
  chatSessaoIdRef: MutableRefObject<number>;
  onNavigate: (aba: 'textual' | 'operacional' | 'vibracao') => void;
}

export function TextDiagnosis({
  disponivel,
  carregandoInicial,
  categorias,
  assistenteIa,
  catalogoAreas,
  variaveisMotor,
  state,
  onStateChange,
  chatSessaoIdRef,
  onNavigate,
}: TextDiagnosisProps) {
  const {
    areaId,
    equipId,
    subsistema,
    condicao,
    indicio,
    descricao,
    usarIa,
    erroCampo,
    analisando,
    usouIaNoPedido,
    resultado,
    contextoAtivo,
    chatMensagens,
    chatHistorico,
    chatPergunta,
    chatErro,
    chatCarregando,
  } = state;

  const iaDisponivel = Boolean(assistenteIa?.disponivel);
  const areaObj = catalogoAreas.find((a) => a.id === areaId) ?? catalogoAreas[0];
  const equipamentos = areaObj?.equipamentos ?? [];
  const equipObj = equipamentos.find((e) => e.id === equipId) ?? equipamentos[0];
  const areaEfetivaId = areaObj?.id ?? areaId;
  const equipEfetivoId = equipObj?.id ?? equipId;

  const handleTrocarArea = (novaAreaId: string, equipamentoPreferido?: string) => {
    const alvo = catalogoAreas.find((a) => a.id === novaAreaId) ?? catalogoAreas[0];
    const lista = alvo?.equipamentos ?? [];
    const proxEquip =
      equipamentoPreferido && lista.some((e) => e.id === equipamentoPreferido)
        ? equipamentoPreferido
        : lista.find((e) => e.selecionavel)?.id ?? lista[0]?.id ?? '';
    onStateChange((prev) => ({
      ...prev,
      areaId: alvo?.id ?? novaAreaId,
      equipId: proxEquip,
    }));
  };

  const handleLimpar = () => {
    chatSessaoIdRef.current += 1;
    onStateChange((prev) => ({
      ...prev,
      subsistema: 'nao_informado',
      condicao: 'nao_informado',
      indicio: 'nenhum',
      descricao: '',
      erroCampo: null,
      analisando: false,
      usouIaNoPedido: false,
      resultado: null,
      contextoAtivo: null,
      chatMensagens: [],
      chatHistorico: [],
      chatPergunta: '',
      chatErro: null,
      chatCarregando: false,
    }));
  };

  const handleSubmitAnalise = async (evento: FormEvent<HTMLFormElement>) => {
    evento.preventDefault();
    if (analisando) return;

    if (!disponivel) {
      onStateChange((prev) => ({
        ...prev,
        erroCampo: 'O serviço de análise ainda não está pronto. Tente reconectar.',
      }));
      return;
    }

    if (!descricao.trim()) {
      onStateChange((prev) => ({
        ...prev,
        erroCampo: 'Descreva o problema observado antes de analisar.',
      }));
      return;
    }

    const payload: AnalisarRelatoPayload = {
      texto: descricao,
      usar_ia: Boolean(iaDisponivel && usarIa),
    };
    if (areaEfetivaId) payload.area = areaEfetivaId;
    if (equipEfetivoId) payload.equipamento = equipEfetivoId;
    if (
      equipEfetivoId === 'motor' &&
      (subsistema !== 'nao_informado' || condicao !== 'nao_informado' || indicio !== 'nenhum')
    ) {
      payload.variaveis_motor = {subsistema, condicao, indicio};
    }

    onStateChange((prev) => ({
      ...prev,
      analisando: true,
      erroCampo: null,
    }));

    try {
      const dados = await analisarRelato(payload);
      chatSessaoIdRef.current += 1;

      const secA = dados.secoes?.A_informado ?? {};
      const secC = dados.secoes?.C_incertezas ?? {};
      const secD = dados.secoes?.D_investigacao ?? {};
      const iaRes = dados.assistente_ia;
      const iaUsada = iaRes?.usado === true;
      const interpretacaoLocal = secA.resumo_interpretacao || dados.explicacao;
      const interpretacaoIa =
        iaUsada && typeof iaRes?.interpretacao === 'string' && iaRes.interpretacao.trim()
          ? iaRes.interpretacao.trim()
          : '';
      const interpretacaoExibida = interpretacaoIa || interpretacaoLocal;

      const hipotesesLocais = secD.hipoteses ?? [];
      const hipotesesIa =
        iaUsada && Array.isArray(iaRes?.hipoteses)
          ? iaRes.hipoteses.map((h) => String(h || '').trim()).filter(Boolean)
          : [];
      const hipoteses = hipotesesLocais.length > 0 ? hipotesesLocais : hipotesesIa;

      const perguntasIa =
        iaUsada && Array.isArray(iaRes?.perguntas)
          ? iaRes.perguntas.map((p) => String(p || '').trim()).filter(Boolean)
          : [];
      const perguntasLista =
        perguntasIa.length > 0
          ? perguntasIa
          : secD.perguntas_prioritarias ?? (secD.perguntas ?? []).slice(0, 2);

      const secundarios = (dados.sintomas_secundarios ?? [])
        .map((s) => (typeof s === 'string' ? s : s.nome))
        .filter(Boolean);

      const novoContexto: ContextoChatAtivo = {
        relato: payload.texto.trim(),
        area: secA.area_selecionada || payload.area || null,
        equipamento: secA.equipamento_efetivo || payload.equipamento || null,
        variaveis_motor: secA.variaveis_motor || payload.variaveis_motor || null,
        status: dados.status,
        categoria: dados.categoria || null,
        interpretacao: interpretacaoExibida,
        hipoteses,
        perguntas: perguntasLista,
        incertezas: secC.itens ?? [],
        sintomas_secundarios: secundarios,
      };

      onStateChange((prev) => ({
        ...prev,
        analisando: false,
        erroCampo: null,
        usouIaNoPedido: payload.usar_ia,
        resultado: dados,
        contextoAtivo: novoContexto,
        chatMensagens: [],
        chatHistorico: [],
        chatPergunta: '',
        chatErro: null,
        chatCarregando: false,
      }));
    } catch (err) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'Não foi possível concluir a análise. Revise o texto e tente novamente.';
      onStateChange((prev) => ({
        ...prev,
        analisando: false,
        erroCampo: msg,
      }));
    }
  };

  const enviarPerguntaChat = async (textoBruto: string) => {
    if (chatCarregando) return;

    if (!disponivel || !contextoAtivo) {
      onStateChange((prev) => ({
        ...prev,
        chatErro: 'Realize uma análise antes de enviar uma pergunta.',
      }));
      return;
    }

    const pergunta = String(textoBruto || '').trim();
    if (pergunta.length < 2) {
      onStateChange((prev) => ({
        ...prev,
        chatErro: 'Escreva uma pergunta com pelo menos 2 caracteres.',
      }));
      return;
    }
    if (pergunta.length > 600) {
      onStateChange((prev) => ({
        ...prev,
        chatErro: 'A pergunta pode ter no máximo 600 caracteres.',
      }));
      return;
    }

    const sessaoAtual = chatSessaoIdRef.current;
    const historicoEnvio = chatHistorico.slice(-12);

    onStateChange((prev) => ({
      ...prev,
      chatPergunta: pergunta,
      chatErro: null,
      chatCarregando: true,
    }));

    try {
      const dados = await perguntarAssistente({
        pergunta,
        contexto: contextoAtivo,
        historico: historicoEnvio,
      });
      if (sessaoAtual !== chatSessaoIdRef.current) return;

      const textoResposta =
        dados.resposta && String(dados.resposta).trim()
          ? String(dados.resposta).trim()
          : 'Não foi possível montar uma resposta com as informações atuais.';
      const origem: 'gemini' | 'local' = dados.origem === 'gemini' ? 'gemini' : 'local';
      let aviso =
        dados.aviso && String(dados.aviso).trim() ? String(dados.aviso).trim() : '';
      if (!aviso && dados.erro_fallback === 'cota_excedida') {
        aviso = 'Limite gratuito do Gemini atingido; resposta gerada localmente.';
      }

      const idBase = Date.now();
      onStateChange((prev) => {
        const novoHistorico: TurnoChatHistorico[] = [
          ...prev.chatHistorico,
          {papel: 'usuario' as const, texto: pergunta},
          {papel: 'assistente' as const, texto: textoResposta},
        ].slice(-12);

        return {
          ...prev,
          chatCarregando: false,
          chatErro: null,
          chatPergunta: '',
          chatHistorico: novoHistorico,
          chatMensagens: [
            ...prev.chatMensagens,
            {id: idBase, papel: 'usuario', texto: pergunta},
            {
              id: idBase + 1,
              papel: 'assistente',
              texto: textoResposta,
              origem,
              aviso,
            },
          ],
        };
      });
    } catch (err) {
      if (sessaoAtual !== chatSessaoIdRef.current) return;
      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'Não foi possível responder agora. Tente novamente.';
      onStateChange((prev) => ({
        ...prev,
        chatCarregando: false,
        chatErro: msg,
      }));
    }
  };

  const handleChatSubmit = (evento: FormEvent<HTMLFormElement>) => {
    evento.preventDefault();
    void enviarPerguntaChat(chatPergunta);
  };

  const secA = resultado?.secoes?.A_informado ?? {};
  const secB = resultado?.secoes?.B_identificado ?? {};
  const secC = resultado?.secoes?.C_incertezas ?? {};
  const secD = resultado?.secoes?.D_investigacao ?? {};
  const iaRes = resultado?.assistente_ia;
  const iaUsada = iaRes?.usado === true;

  const aceito = resultado?.status === 'classificado';
  const temSintomaReconhecido = (secA.sintomas_afirmados?.length ?? 0) > 0;
  const ehOod = Boolean(resultado?.interpretacao?.fora_do_dominio_objetos?.length);
  const assistidaIaSemEnquadramento =
    Boolean(resultado) &&
    !aceito &&
    iaUsada &&
    iaRes?.relevante_mecanica !== false &&
    !ehOod;

  let statusEtiqueta = 'Análise inconclusiva';
  let statusDot: 'success' | 'accent' | 'warning' = 'warning';
  let statusTokenColor: 'teal' | 'cyan' | 'yellow' | 'orange' = 'orange';

  if (aceito) {
    statusEtiqueta = secB.subtitulo_status || 'Ocorrência identificada';
    statusDot = 'success';
    statusTokenColor = 'teal';
  } else if (assistidaIaSemEnquadramento) {
    statusEtiqueta = '✦ Orientação técnica';
    statusDot = 'accent';
    statusTokenColor = 'cyan';
  } else if (temSintomaReconhecido && !ehOod) {
    statusEtiqueta =
      secB.subtitulo_status || 'Sintoma reconhecido · Classificação inconclusiva';
    statusDot = 'warning';
    statusTokenColor = 'yellow';
  } else if (resultado) {
    statusEtiqueta = secB.subtitulo_status || 'Análise inconclusiva';
    statusDot = 'warning';
    statusTokenColor = 'orange';
  }

  const tituloIa =
    typeof iaRes?.titulo_curto === 'string' && iaRes.titulo_curto.trim()
      ? iaRes.titulo_curto.trim()
      : '';
  const tituloPrincipal = resultado
    ? assistidaIaSemEnquadramento
      ? tituloIa || secB.titulo_resultado || 'Orientação técnica preliminar'
      : secB.titulo_resultado ||
        (aceito ? resultado.categoria || 'Ocorrência identificada' : 'Informações insuficientes para classificar')
    : '';

  const secundariosNomes = (resultado?.sintomas_secundarios ?? [])
    .map((s) => (typeof s === 'string' ? s : s.nome).toLowerCase())
    .filter(Boolean);

  const interpretacaoLocal = secA.resumo_interpretacao || resultado?.explicacao || '';
  const interpretacaoIa =
    iaUsada && typeof iaRes?.interpretacao === 'string' && iaRes.interpretacao.trim()
      ? iaRes.interpretacao.trim()
      : '';
  const interpretacaoExibida = interpretacaoIa || interpretacaoLocal;

  let avisoFallbackTexto = '';
  if (resultado && usouIaNoPedido && !iaUsada && iaRes?.erro_fallback) {
    if (iaRes.erro_fallback === 'cota_excedida') {
      avisoFallbackTexto =
        'Limite gratuito do Gemini atingido agora. Exibindo a explicação local normalmente.';
    } else if (iaRes.erro_fallback === 'chave_ausente') {
      avisoFallbackTexto = 'Chave do Gemini não configurada. Exibindo a explicação local.';
    } else {
      avisoFallbackTexto =
        'Gemini indisponível no momento. Exibindo a explicação local normalmente.';
    }
  }

  const hipotesesLocais = secD.hipoteses ?? [];
  const hipotesesIa =
    iaUsada && Array.isArray(iaRes?.hipoteses)
      ? iaRes.hipoteses.map((h) => String(h || '').trim()).filter(Boolean)
      : [];
  const hipotesesExibidas =
    hipotesesLocais.length > 0 ? hipotesesLocais : hipotesesIa;

  const perguntasIa =
    iaUsada && Array.isArray(iaRes?.perguntas)
      ? iaRes.perguntas.map((p) => String(p || '').trim()).filter(Boolean)
      : [];
  const perguntasExibidas =
    perguntasIa.length > 0
      ? perguntasIa
      : secD.perguntas_prioritarias ?? (secD.perguntas ?? []).slice(0, 2);

  const modRec = secD.modulo_recomendado ?? null;
  const temPontuacao =
    resultado?.pontuacao !== null && resultado?.pontuacao !== undefined;
  const pontuacaoPct = temPontuacao ? Math.round((resultado?.pontuacao ?? 0) * 100) : 0;

  const notaOrigemBase =
    iaRes?.nota_origem || 'Explicação gerada localmente sem chamada a API externa.';
  const notaOrigemCompleta = assistidaIaSemEnquadramento
    ? `${notaOrigemBase} O classificador local (12 categorias) não atribuiu categoria automática fechada para este relato.`
    : notaOrigemBase;

  const areaOptions = catalogoAreas.map((a) => ({value: a.id, label: a.nome}));
  const motorSubOpcoes = (variaveisMotor?.subsistema?.opcoes ?? []).map((o) => ({
    value: o.id,
    label: o.nome,
  }));
  const motorCondOpcoes = (variaveisMotor?.condicao?.opcoes ?? []).map((o) => ({
    value: o.id,
    label: o.nome,
  }));
  const motorIndOpcoes = (variaveisMotor?.indicio?.opcoes ?? []).map((o) => ({
    value: o.id,
    label: o.nome,
  }));

  return (
    <Grid columns={{minWidth: 320, max: 2}} gap={5} align="start">
      <Card padding={5}>
        <form onSubmit={handleSubmitAnalise} noValidate>
          <VStack gap={4}>
            <VStack gap={1}>
              <HStack gap={2} vAlign="center">
                <Icon icon={Wrench} color="accent" size="sm" />
                <Heading level={2}>Descreva a ocorrência</Heading>
              </HStack>
              <Text type="supporting" color="secondary">
                Escolha a área, o equipamento e relate o que foi observado em campo
              </Text>
            </VStack>

            <Selector
              label="Área"
              width="100%"
              startIcon={Settings}
              isLoading={carregandoInicial && areaOptions.length === 0}
              placeholder="Carregando áreas..."
              options={areaOptions}
              value={areaEfetivaId || undefined}
              onChange={(novaArea) => handleTrocarArea(novaArea)}
            />

            <VStack gap={2}>
              <Text type="label" weight="semibold">
                Equipamento
              </Text>
              <HStack gap={2} wrap="wrap">
                {equipamentos.map((eq) => {
                  const EqIcon = ICONE_POR_EQUIPAMENTO[eq.id] ?? Wrench;
                  return (
                    <ToggleButton
                      key={eq.id}
                      size="sm"
                      label={eq.nome}
                      icon={<Icon icon={EqIcon} size="sm" />}
                      isDisabled={!eq.selecionavel}
                      isPressed={equipEfetivoId === eq.id}
                      onPressedChange={() =>
                        onStateChange((prev) => ({...prev, equipId: eq.id}))
                      }
                    />
                  );
                })}
              </HStack>
              {equipObj && equipObj.nivel === 'textual_limitado' && (
                <Text type="supporting" color="secondary">
                  {`Cobertura limitada para ${equipObj.nome.toLowerCase()}; a análise usará os sintomas descritos.`}
                </Text>
              )}
            </VStack>

            {equipEfetivoId === 'motor' && motorSubOpcoes.length > 0 && (
              <Collapsible trigger="Contexto do motor (opcional)" defaultIsOpen={false}>
                <Section variant="muted" padding={3}>
                  <VStack gap={3}>
                    <Selector
                      label="Subsistema afetado"
                      width="100%"
                      options={motorSubOpcoes}
                      value={subsistema}
                      onChange={(val) =>
                        onStateChange((prev) => ({...prev, subsistema: val}))
                      }
                    />
                    <Selector
                      label="Momento da ocorrência"
                      width="100%"
                      options={motorCondOpcoes}
                      value={condicao}
                      onChange={(val) =>
                        onStateChange((prev) => ({...prev, condicao: val}))
                      }
                    />
                    <Selector
                      label="Indício associado"
                      width="100%"
                      options={motorIndOpcoes}
                      value={indicio}
                      onChange={(val) =>
                        onStateChange((prev) => ({...prev, indicio: val}))
                      }
                    />
                  </VStack>
                </Section>
              </Collapsible>
            )}

            <TextArea
              label="Relato / Sintoma"
              rows={4}
              maxLength={2000}
              htmlMaxLength={2000}
              value={descricao}
              onChange={(valor) =>
                onStateChange((prev) => ({
                  ...prev,
                  descricao: valor,
                  erroCampo: prev.erroCampo ? null : prev.erroCampo,
                }))
              }
              placeholder="Ex.: A bomba está pingando óleo perto do eixo."
              description={`${descricao.length.toLocaleString('pt-BR')} / 2.000 caracteres`}
              status={erroCampo ? {type: 'error', message: erroCampo} : undefined}
              statusVariant="detached"
            />

            <CheckboxInput
              label="Usar IA (Gemini) para interpretar e responder"
              value={iaDisponivel ? usarIa : false}
              isDisabled={!iaDisponivel}
              description={
                !iaDisponivel
                  ? assistenteIa?.mensagem ||
                    'Configure GEMINI_API_KEY no arquivo .env para ativar a IA.'
                  : undefined
              }
              onChange={(checked) =>
                onStateChange((prev) => ({
                  ...prev,
                  usarIa: checked,
                  iaEditadaPeloUsuario: true,
                }))
              }
            />

            <HStack gap={3} wrap="wrap">
              <Button
                type="submit"
                label={analisando ? 'Analisando…' : 'Analisar ocorrência'}
                variant="primary"
                icon={<Icon icon={Sparkles} size="sm" />}
                isLoading={analisando}
                isDisabled={!disponivel || analisando}
              />
              <Button
                type="button"
                label="Limpar"
                variant="secondary"
                icon={<Icon icon={RotateCcw} size="sm" />}
                onClick={handleLimpar}
              />
            </HStack>

            <Collapsible trigger="Testar com exemplos" defaultIsOpen={false}>
              <HStack gap={2} wrap="wrap" paddingBlockStart={2}>
                {EXEMPLOS_RAPIDOS.map((ex) => (
                  <Button
                    key={ex.rotulo}
                    type="button"
                    size="sm"
                    variant="secondary"
                    label={ex.rotulo}
                    onClick={() => {
                      const areaAlvo = catalogoAreas.find((a) => a.id === ex.area);
                      onStateChange((prev) => ({
                        ...prev,
                        areaId: areaAlvo ? areaAlvo.id : prev.areaId,
                        equipId:
                          areaAlvo?.equipamentos.some((e) => e.id === ex.equipamento)
                            ? ex.equipamento
                            : prev.equipId,
                        descricao: ex.texto,
                        erroCampo: null,
                      }));
                    }}
                  />
                ))}
              </HStack>
            </Collapsible>
          </VStack>
        </form>
      </Card>

      <Card padding={5}>
        <VStack gap={5}>
          <HStack hAlign="between" vAlign="center" wrap="wrap" gap={2}>
            <HStack gap={2} vAlign="center">
              <Icon icon={Layers} color="accent" size="sm" />
              <Heading level={2}>Resultado da análise</Heading>
            </HStack>
            {resultado && (
              <Token
                label={iaUsada ? 'Triagem + IA' : 'Triagem local'}
                color={iaUsada ? 'teal' : 'default'}
                size="sm"
              />
            )}
          </HStack>

          {!resultado ? (
            <Section variant="muted" padding={5}>
              <VStack gap={2} hAlign="center">
                <Heading level={3} justify="center">
                  Nenhuma análise realizada ainda
                </Heading>
                <Text type="supporting" color="secondary" justify="center">
                  Selecione o equipamento, descreva o problema ao lado e clique em Analisar
                  ocorrência.
                </Text>
              </VStack>
            </Section>
          ) : (
            <>
              <VStack gap={2}>
                <HStack gap={2} vAlign="center" wrap="wrap">
                  <StatusDot variant={statusDot} label={statusEtiqueta} />
                  <Token label={statusEtiqueta} color={statusTokenColor} size="sm" />
                </HStack>
                <HStack gap={2} vAlign="center">
                  <Icon icon={Activity} color="accent" size="md" />
                  <Heading level={3}>{tituloPrincipal}</Heading>
                </HStack>
                {aceito && secundariosNomes.length > 0 && (
                  <Text type="supporting" color="secondary">
                    {`Também citado no relato: ${secundariosNomes.join(', ')}.`}
                  </Text>
                )}
                {secA.inconsistencia_equipamento && (
                  <Section variant="muted" padding={3}>
                    <HStack gap={2} vAlign="center">
                      <StatusDot variant="warning" label="Inconsistência de equipamento" />
                      <Text type="supporting">{secA.inconsistencia_equipamento}</Text>
                    </HStack>
                  </Section>
                )}
              </VStack>

              <VStack gap={2}>
                <HStack hAlign="between" vAlign="center" wrap="wrap" gap={2}>
                  <HStack gap={2} vAlign="center">
                    <Icon icon="info" color="accent" size="sm" />
                    <Heading level={4}>Interpretação</Heading>
                  </HStack>
                  {iaUsada && interpretacaoIa && (
                    <Token label="Gemini" color="cyan" size="sm" />
                  )}
                </HStack>
                <Markdown>{interpretacaoExibida}</Markdown>
                {avisoFallbackTexto && (
                  <Section variant="muted" padding={3}>
                    <HStack gap={2} vAlign="center">
                      <StatusDot variant="warning" label="Fallback local" />
                      <Text type="supporting" color="secondary">
                        {avisoFallbackTexto}
                      </Text>
                    </HStack>
                  </Section>
                )}
              </VStack>

              {hipotesesExibidas.length > 0 && (
                <VStack gap={2}>
                  <HStack gap={2} vAlign="center">
                    <Icon icon="wrench" color="accent" size="sm" />
                    <Heading level={4}>Hipóteses para verificar na inspeção</Heading>
                  </HStack>
                  <Text type="supporting" color="secondary">
                    Possibilidades para orientar a verificação em campo — não comprovam a causa.
                  </Text>
                  <List density="compact" hasDividers>
                    {hipotesesExibidas.map((hip, idx) => (
                      <ListItem
                        key={`${idx}-${hip}`}
                        label={
                          <Text display="block">
                            <Markdown display="inline" density="compact">
                              {hip}
                            </Markdown>
                          </Text>
                        }
                      />
                    ))}
                  </List>
                </VStack>
              )}

              <VStack gap={2}>
                <HStack gap={2} vAlign="center">
                  <Icon icon={HelpCircle} color="accent" size="sm" />
                  <Heading level={4}>O que precisamos saber</Heading>
                </HStack>
                <List density="compact" hasDividers>
                  {perguntasExibidas.map((perg, idx) => (
                    <ListItem
                      key={`${idx}-${perg}`}
                      label={
                        <Text display="block">
                          <Markdown display="inline" density="compact">
                            {perg}
                          </Markdown>
                        </Text>
                      }
                    />
                  ))}
                </List>
                {modRec && (
                  <Section variant="muted" padding={3}>
                    <VStack gap={2}>
                      <Text type="supporting">{modRec.motivo}</Text>
                      <HStack>
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          label={
                            modRec.aba === 'vibracao'
                              ? 'Ver Vibração'
                              : 'Abrir Usinagem (AI4I)'
                          }
                          onClick={() =>
                            onNavigate(
                              modRec.aba === 'vibracao' ? 'vibracao' : 'operacional',
                            )
                          }
                        />
                      </HStack>
                    </VStack>
                  </Section>
                )}
              </VStack>

              <Divider />

              <VStack gap={3}>
                <VStack gap={1}>
                  <Heading level={4}>Tire dúvidas sobre esta ocorrência</Heading>
                  <Text type="supporting" color="secondary">
                    Pergunte sobre causas prováveis, verificações em campo ou medições.
                  </Text>
                </VStack>

                <HStack gap={2} wrap="wrap">
                  {CHIPS_CHAT.map((chip) => (
                    <Button
                      key={chip.pergunta}
                      type="button"
                      size="sm"
                      variant="secondary"
                      icon={<Icon icon={chip.icon} size="sm" />}
                      label={chip.label}
                      isDisabled={chatCarregando}
                      onClick={() => {
                        if (!chatCarregando) {
                          void enviarPerguntaChat(chip.pergunta);
                        }
                      }}
                    />
                  ))}
                </HStack>

                {chatMensagens.length > 0 && (
                  <ChatMessageList align="top" density="compact">
                    {chatMensagens.map((msg) => (
                      <ChatMessage
                        key={msg.id}
                        sender={msg.papel === 'usuario' ? 'user' : 'assistant'}
                        name={
                          msg.papel === 'usuario'
                            ? 'Você'
                            : msg.origem === 'gemini'
                              ? 'Assistente · Gemini'
                              : 'Assistente · Local'
                        }
                      >
                        <ChatMessageBubble>
                          {msg.papel === 'usuario' ? (
                            <Text>{msg.texto}</Text>
                          ) : (
                            <VStack gap={1}>
                              <Markdown>{msg.texto}</Markdown>
                              {msg.origem === 'local' && msg.aviso ? (
                                <Text type="supporting" color="secondary">
                                  {msg.aviso}
                                </Text>
                              ) : null}
                            </VStack>
                          )}
                        </ChatMessageBubble>
                      </ChatMessage>
                    ))}
                  </ChatMessageList>
                )}

                <form onSubmit={handleChatSubmit} noValidate>
                  <HStack gap={2} vAlign="end">
                    <StackItem size="fill">
                      <TextInput
                        label="Sua pergunta"
                        isLabelHidden
                        width="100%"
                        autoComplete="off"
                        placeholder="Faça uma pergunta sobre esta análise..."
                        isDisabled={chatCarregando}
                        value={chatPergunta}
                        onChange={(valor) =>
                          onStateChange((prev) => ({
                            ...prev,
                            chatPergunta: valor,
                            chatErro: prev.chatErro ? null : prev.chatErro,
                          }))
                        }
                        status={
                          chatErro ? {type: 'error', message: chatErro} : undefined
                        }
                        statusVariant="detached"
                      />
                    </StackItem>
                    <StackItem size="static">
                      <Button
                        type="submit"
                        label={chatCarregando ? 'Respondendo...' : 'Perguntar'}
                        variant="primary"
                        icon={<Icon icon={Send} size="sm" />}
                        isLoading={chatCarregando}
                        isDisabled={chatCarregando}
                      />
                    </StackItem>
                  </HStack>
                </form>
                <Text type="supporting" color="secondary">
                  Orientação auxiliar — não substitui inspeção física em campo.
                </Text>
              </VStack>

              <Divider />

              <Collapsible trigger="Sobre esta análise" defaultIsOpen={false}>
                <VStack gap={4} paddingBlockStart={2}>
                  {temPontuacao && (
                    <VStack gap={2}>
                      <ProgressBar
                        label="Pontuação do modelo local (mínimo 40%)"
                        value={pontuacaoPct}
                        max={100}
                        hasValueLabel
                      />
                      <Text type="supporting" color="secondary">
                        {resultado.explicacao}
                      </Text>
                    </VStack>
                  )}

                  {(resultado.termos_reconhecidos?.length ?? 0) > 0 && (
                    <VStack gap={2}>
                      <Text type="label" weight="semibold">
                        Termos reconhecidos
                      </Text>
                      <HStack gap={2} wrap="wrap">
                        {(resultado.termos_reconhecidos ?? []).map((termo) => (
                          <Token key={termo} label={termo} size="sm" />
                        ))}
                      </HStack>
                    </VStack>
                  )}

                  {(secC.itens?.length ?? 0) > 0 && (
                    <VStack gap={2}>
                      <Text type="label" weight="semibold">
                        Limites e incertezas
                      </Text>
                      <List density="compact" hasDividers>
                        {(secC.itens ?? []).map((item) => (
                          <ListItem
                            key={item}
                            label={<Text display="block">{item}</Text>}
                          />
                        ))}
                      </List>
                    </VStack>
                  )}

                  <VStack gap={1}>
                    <Text type="label" weight="semibold">
                      Origem da explicação
                    </Text>
                    <Text type="supporting" color="secondary">
                      {notaOrigemCompleta}
                    </Text>
                  </VStack>

                  <VStack gap={2}>
                    <Text type="label" weight="semibold">
                      Metodologia e categorias suportadas
                    </Text>
                    {resultado.limite_idioma && (
                      <Text type="supporting" color="secondary">
                        {resultado.limite_idioma}
                      </Text>
                    )}
                    <Text type="supporting" color="secondary">
                      A classificação de categoria e os critérios de rejeição são 100% locais,
                      baseados no modelo congelado treinado em descrições curtas (FMC-MWO2KG, 12
                      categorias) e no catálogo técnico derivado de MaintIE, MaintNorm, registros de
                      manutenção (Annotated Logbook) e reclamações reais de motores (NHTSA ODI
                      Engine), sem mistura de esquemas incompatíveis. A camada de explicação e
                      conversa com Gemini é opcional e conta com fallback automático offline.
                    </Text>
                    {categorias.length > 0 && (
                      <HStack gap={1.5} wrap="wrap">
                        {categorias.map((cat) => (
                          <Token key={cat} label={cat} size="sm" />
                        ))}
                      </HStack>
                    )}
                  </VStack>
                </VStack>
              </Collapsible>
            </>
          )}
        </VStack>
      </Card>
    </Grid>
  );
}
