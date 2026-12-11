export interface AssistenteIaStatus {
  disponivel: boolean;
  provedor: string;
  modelo: string;
  modo: string;
  mensagem: string;
}

export interface EstadoTextualResponse {
  disponivel: boolean;
  modelo?: string;
  estrategia?: string;
  categorias?: string[];
  mensagem?: string | null;
  assistente_ia?: AssistenteIaStatus;
}

export interface EquipamentoCatalogo {
  id: string;
  nome: string;
  nivel: string;
  descricao: string;
  selecionavel: boolean;
  registros_fmc_treino_dev?: number;
  mencoes_maintie_gold?: number;
  mencoes_maintie_silver?: number;
  mencoes_logbook?: number;
  mencoes_nhtsa_engine?: number;
  modulo_quantitativo_relacionado?: string | null;
}

export interface AreaCatalogo {
  id: string;
  nome: string;
  descricao: string;
  equipamentos: EquipamentoCatalogo[];
}

export interface VariavelMotorOpcao {
  id: string;
  nome: string;
}

export interface VariaveisMotorCatalogo {
  subsistema?: {rotulo: string; opcoes: VariavelMotorOpcao[]};
  condicao?: {rotulo: string; opcoes: VariavelMotorOpcao[]};
  indicio?: {rotulo: string; opcoes: VariavelMotorOpcao[]};
}

export interface CatalogoEquipamentosResponse {
  versao: string;
  areas: AreaCatalogo[];
  variaveis_motor: VariaveisMotorCatalogo;
  fontes?: Record<string, unknown>;
}

export interface SintomaSecundario {
  id?: string;
  nome: string;
  suportado_fmc?: boolean;
}

export interface AssistenteIaAnalise {
  usado: boolean;
  origem: 'gemini' | 'local' | string;
  modelo: string | null;
  relevante_mecanica?: boolean;
  titulo_curto?: string | null;
  interpretacao: string | null;
  hipoteses?: string[] | null;
  perguntas: string[] | null;
  nota_origem?: string | null;
  erro_fallback?: 'chave_ausente' | 'cota_excedida' | 'indisponivel' | string | null;
}

export interface ModuloRecomendado {
  aba: 'operacional' | 'vibracao' | string;
  titulo: string;
  motivo: string;
  ativo?: boolean;
}

export interface SecoesAnalise {
  A_informado?: {
    resumo_interpretacao?: string;
    area_selecionada?: string;
    equipamento_selecionado?: string;
    equipamento_efetivo?: string;
    variaveis_motor?: Record<string, string> | null;
    sintomas_afirmados?: string[];
    inconsistencia_equipamento?: string | null;
  };
  B_identificado?: {
    status?: string;
    subtitulo_status?: string;
    titulo_resultado?: string;
    categoria_principal?: string | null;
    motivo_rejeicao?: string | null;
  };
  C_incertezas?: {
    itens?: string[];
  };
  D_investigacao?: {
    perguntas?: string[];
    perguntas_prioritarias?: string[];
    hipoteses?: string[];
    modulo_recomendado?: ModuloRecomendado | null;
  };
}

export interface AnalisarRelatoPayload {
  texto: string;
  usar_ia: boolean;
  area?: string;
  equipamento?: string;
  variaveis_motor?: {
    subsistema: string;
    condicao: string;
    indicio: string;
  };
}

export interface AnalisarRelatoResponse {
  status: 'classificado' | 'rejeitado' | string;
  categoria: string | null;
  pontuacao: number | null;
  similaridade: number | null;
  termos_reconhecidos?: string[];
  explicacao: string;
  aviso?: string;
  limite_idioma?: string;
  estrategia?: string;
  interpretacao?: {
    fora_do_dominio_objetos?: string[];
  } | null;
  sintomas_secundarios?: Array<SintomaSecundario | string>;
  secoes?: SecoesAnalise;
  assistente_ia?: AssistenteIaAnalise;
}

export interface ContextoChatAtivo {
  relato: string;
  area: string | null;
  equipamento: string | null;
  variaveis_motor: Record<string, string> | null;
  status: string;
  categoria: string | null;
  interpretacao: string;
  hipoteses: string[];
  perguntas: string[];
  incertezas: string[];
  sintomas_secundarios: string[];
}

export interface TurnoChatHistorico {
  papel: 'usuario' | 'assistente';
  texto: string;
}

export interface PerguntarAssistenteResponse {
  resposta: string;
  origem: 'gemini' | 'local' | string;
  modelo: string | null;
  aviso: string;
  erro_fallback: 'chave_ausente' | 'cota_excedida' | 'indisponivel' | string | null;
}

export interface EstadoOperacionalResponse {
  disponivel: boolean;
  modelo?: string;
  tipo_arquitetura?: string;
  dataset?: string;
  sintetico?: boolean;
  classes?: string[];
  mensagem?: string | null;
}

export interface AnalisarOperacionalPayload {
  tipo: string;
  temperatura_ar_c: number;
  temperatura_processo_c: number;
  rotacao_rpm: number;
  torque_nm: number;
  desgaste_min: number;
}

export interface AnalisarOperacionalResponse {
  status: 'normal' | 'alerta' | 'incerto' | 'fora_do_dominio' | string;
  classe: string;
  categoria: string;
  pontuacao: number | null;
  risco_falha: number | null;
  modos_detectados: string[];
  distribuicao: Array<{
    classe: string;
    rotulo: string;
    probabilidade: number;
  }>;
  grandezas_fisicas: {
    potencia_w: number;
    potencia_kw: number;
    delta_temp_k: number;
    sobreesforco_nm_min: number;
    velocidade_angular_rad_s: number;
  };
  avisos_dominio?: string[];
  evidencias_modelo?: string[];
  fatores_fisicos?: string[];
  regras_gerador_sintetico?: string[];
  explicacao: string;
  dataset?: string;
  aviso: string;
}

function traduzirErroRede(erro: unknown, fallback: string): string {
  if (erro instanceof Error) {
    if (erro.name === 'TypeError' || erro.message === 'Failed to fetch') {
      return fallback;
    }
    return erro.message || fallback;
  }
  return fallback;
}

async function lerJsonSeguro(resposta: Response): Promise<Record<string, unknown>> {
  try {
    const dados: unknown = await resposta.json();
    if (dados && typeof dados === 'object') {
      return dados as Record<string, unknown>;
    }
  } catch {
    // Resposta sem corpo JSON válido
  }
  return {};
}

export async function fetchEstadoTextual(): Promise<EstadoTextualResponse> {
  try {
    const resposta = await fetch('/api/estado');
    const dados = await lerJsonSeguro(resposta);
    if (!resposta.ok) {
      throw new Error(
        typeof dados.mensagem === 'string' && dados.mensagem.trim()
          ? dados.mensagem
          : 'O serviço de análise de relatos não está disponível.',
      );
    }
    return dados as unknown as EstadoTextualResponse;
  } catch (erro) {
    throw new Error(
      traduzirErroRede(
        erro,
        'Não foi possível conectar ao servidor local. Verifique se a aplicação está aberta e tente novamente.',
      ),
    );
  }
}

export async function fetchCatalogoEquipamentos(): Promise<CatalogoEquipamentosResponse> {
  try {
    const resposta = await fetch('/api/catalogo/equipamentos');
    const dados = await lerJsonSeguro(resposta);
    if (!resposta.ok) {
      return {versao: '0.3', areas: [], variaveis_motor: {}};
    }
    return dados as unknown as CatalogoEquipamentosResponse;
  } catch {
    return {versao: '0.3', areas: [], variaveis_motor: {}};
  }
}

export async function fetchEstadoOperacional(): Promise<EstadoOperacionalResponse> {
  try {
    const resposta = await fetch('/api/operacional/estado');
    const dados = await lerJsonSeguro(resposta);
    if (!resposta.ok) {
      return {
        disponivel: false,
        mensagem:
          typeof dados.mensagem === 'string'
            ? dados.mensagem
            : 'Modelo operacional AI4I 2020 indisponível.',
      };
    }
    return dados as unknown as EstadoOperacionalResponse;
  } catch {
    return {disponivel: false, mensagem: 'Falha ao consultar o serviço operacional.'};
  }
}

export async function analisarRelato(
  payload: AnalisarRelatoPayload,
): Promise<AnalisarRelatoResponse> {
  try {
    const resposta = await fetch('/api/analisar', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(payload),
    });
    const dados = await lerJsonSeguro(resposta);
    if (!resposta.ok) {
      throw new Error(
        typeof dados.mensagem === 'string' && dados.mensagem.trim()
          ? dados.mensagem
          : 'Não foi possível concluir a análise. Revise o texto e tente novamente.',
      );
    }
    return dados as unknown as AnalisarRelatoResponse;
  } catch (erro) {
    throw new Error(
      traduzirErroRede(
        erro,
        'A conexão com o servidor local falhou. Confira se ele continua em execução e tente novamente.',
      ),
    );
  }
}

export async function perguntarAssistente(payload: {
  pergunta: string;
  contexto: ContextoChatAtivo;
  historico: TurnoChatHistorico[];
}): Promise<PerguntarAssistenteResponse> {
  try {
    const resposta = await fetch('/api/assistente/perguntar', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(payload),
    });
    const dados = await lerJsonSeguro(resposta);
    if (!resposta.ok) {
      throw new Error(
        typeof dados.mensagem === 'string' && dados.mensagem.trim()
          ? dados.mensagem
          : 'Não foi possível responder agora. Tente novamente.',
      );
    }
    return dados as unknown as PerguntarAssistenteResponse;
  } catch (erro) {
    throw new Error(
      traduzirErroRede(
        erro,
        'Não foi possível conectar ao servidor local. Confira se a aplicação continua aberta e tente novamente.',
      ),
    );
  }
}

export async function analisarOperacional(
  payload: AnalisarOperacionalPayload,
): Promise<AnalisarOperacionalResponse> {
  try {
    const resposta = await fetch('/api/operacional/analisar', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify(payload),
    });
    const dados = await lerJsonSeguro(resposta);
    if (!resposta.ok) {
      throw new Error(
        typeof dados.mensagem === 'string' && dados.mensagem.trim()
          ? dados.mensagem
          : 'Não foi possível analisar os parâmetros operacionais.',
      );
    }
    return dados as unknown as AnalisarOperacionalResponse;
  } catch (erro) {
    throw new Error(
      traduzirErroRede(erro, 'Falha de conexão com o servidor local.'),
    );
  }
}
