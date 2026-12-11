export interface ClasseVibracao {
  id: string;
  nome: string;
}

export interface EstadoVibracaoResponse {
  disponivel: boolean;
  mensagem: string;
  modelo: string | null;
  meta_validacao_atingida?: boolean;
  aviso_validacao?: string | null;
  classes: ClasseVibracao[];
  classes_nao_suportadas?: string[];
  formatos: string[];
  fs_suportadas: number[];
  limites: string[];
}

export interface ExemploVibracao {
  id: number;
  nome: string;
  rotacao_rpm: number;
  fs_hz: number;
  canal: string;
  origem: string;
  particao: string;
}

export interface PontuacaoClasseVibracao {
  classe: string;
  nome: string;
  pontuacao: number;
}

export interface GrandezasVibracao {
  unidade: string;
  unidade_confirmada: boolean;
  rms_g: number;
  pico_g: number;
  fator_crista?: number;
  curtose: number;
  rotacao_rpm: number;
  fs_original_hz: number;
  fs_analise_hz: number;
  duracao_s: number;
  janelas: number;
  amostras: number;
}

export interface FrequenciaCaracteristica {
  nome: string;
  ordem: number;
  hz: number;
}

export interface SerieGraficoVibracao {
  x: number[];
  y: number[];
}

export interface GraficosVibracao {
  tempo: SerieGraficoVibracao;
  espectro: SerieGraficoVibracao;
  envoltoria: SerieGraficoVibracao;
}

export interface SobreVibracao {
  modelo: string;
  limiar: number;
  fracao_atributos_fora: number;
  banda_envoltoria_hz: number[];
  meta_validacao_atingida?: boolean;
  nota_graficos?: string;
  hipotese_experimental?: string;
  politica_conclusao?: string;
  aviso_escores: string;
}

export interface OrigemVibracao {
  tipo: 'exemplo_benchmark' | 'upload' | string;
  arquivo: string;
  particao?: string;
  canal?: string;
  rpm_origem?: string;
  aviso?: string;
}

export type StatusVibracao =
  | 'normal'
  | 'alerta'
  | 'inconclusivo'
  | 'fora_do_dominio';

export interface AnalisarVibracaoResponse {
  status: StatusVibracao | string;
  aceito: boolean;
  aceito_experimental?: boolean;
  categoria: string | null;
  titulo: string;
  interpretacao: string;
  pontuacao: number;
  concordancia: number;
  probabilidades: PontuacaoClasseVibracao[];
  grandezas: GrandezasVibracao;
  frequencias: FrequenciaCaracteristica[];
  evidencias_fisicas?: string[];
  graficos: GraficosVibracao;
  alertas: string[];
  limites: string[];
  o_que_verificar: string[];
  sobre: SobreVibracao;
  origem?: OrigemVibracao;
}

export interface AnalisarArquivoVibracaoParams {
  arquivo: File;
  fsHz: number;
  rotacaoRpm: number;
  canal?: string;
  contextoConfirmado: boolean;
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

export async function fetchEstadoVibracao(): Promise<EstadoVibracaoResponse> {
  const fallbackIndisponivel: EstadoVibracaoResponse = {
    disponivel: false,
    mensagem: 'Serviço de análise de vibração indisponível no momento.',
    modelo: null,
    meta_validacao_atingida: false,
    aviso_validacao: null,
    classes: [],
    classes_nao_suportadas: ['gaiola', 'desbalanceamento', 'desalinhamento'],
    formatos: ['mat', 'csv'],
    fs_suportadas: [12000, 48000],
    limites: [],
  };

  try {
    const resposta = await fetch('/api/vibracao/estado');
    const dados = await lerJsonSeguro(resposta);
    if (!resposta.ok) {
      return {
        ...fallbackIndisponivel,
        mensagem:
          typeof dados.mensagem === 'string' && dados.mensagem.trim()
            ? dados.mensagem
            : fallbackIndisponivel.mensagem,
        formatos: Array.isArray(dados.formatos)
          ? (dados.formatos as string[])
          : fallbackIndisponivel.formatos,
        fs_suportadas: Array.isArray(dados.fs_suportadas)
          ? (dados.fs_suportadas as number[])
          : fallbackIndisponivel.fs_suportadas,
        limites: Array.isArray(dados.limites)
          ? (dados.limites as string[])
          : fallbackIndisponivel.limites,
      };
    }
    return dados as unknown as EstadoVibracaoResponse;
  } catch {
    return {
      ...fallbackIndisponivel,
      mensagem: 'Não foi possível consultar o estado do módulo de vibração.',
    };
  }
}

export async function fetchExemplosVibracao(): Promise<ExemploVibracao[]> {
  try {
    const resposta = await fetch('/api/vibracao/exemplos');
    const dados = await lerJsonSeguro(resposta);
    if (!resposta.ok || !Array.isArray(dados.exemplos)) {
      return [];
    }
    return dados.exemplos as ExemploVibracao[];
  } catch {
    return [];
  }
}

export async function analisarExemploVibracao(
  id: number,
): Promise<AnalisarVibracaoResponse> {
  try {
    const resposta = await fetch('/api/vibracao/exemplo', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({id}),
    });
    const dados = await lerJsonSeguro(resposta);
    if (!resposta.ok) {
      throw new Error(
        typeof dados.mensagem === 'string' && dados.mensagem.trim()
          ? dados.mensagem
          : 'Não foi possível processar o exemplo selecionado.',
      );
    }
    return dados as unknown as AnalisarVibracaoResponse;
  } catch (erro) {
    throw new Error(
      traduzirErroRede(
        erro,
        'Não foi possível conectar ao servidor local para carregar o exemplo de vibração.',
      ),
    );
  }
}

export async function analisarArquivoVibracao(
  params: AnalisarArquivoVibracaoParams,
): Promise<AnalisarVibracaoResponse> {
  const qs = new URLSearchParams({
    nome_arquivo: params.arquivo.name,
    fs_hz: String(params.fsHz),
    rotacao_rpm: String(params.rotacaoRpm),
    contexto_confirmado: String(params.contextoConfirmado),
  });
  const canalLimpo = params.canal?.trim();
  if (canalLimpo) {
    qs.set('canal', canalLimpo);
  }

  try {
    const resposta = await fetch(`/api/vibracao/analisar?${qs.toString()}`, {
      method: 'POST',
      headers: {'Content-Type': 'application/octet-stream'},
      body: params.arquivo,
    });
    const dados = await lerJsonSeguro(resposta);
    if (!resposta.ok) {
      throw new Error(
        typeof dados.mensagem === 'string' && dados.mensagem.trim()
          ? dados.mensagem
          : 'Não foi possível analisar o arquivo enviado. Revise os parâmetros e tente novamente.',
      );
    }
    return dados as unknown as AnalisarVibracaoResponse;
  } catch (erro) {
    throw new Error(
      traduzirErroRede(
        erro,
        'Falha de conexão ao enviar o arquivo de vibração para o servidor local.',
      ),
    );
  }
}
