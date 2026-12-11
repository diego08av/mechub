import {useMemo, type FormEvent} from 'react';
import {Activity, BarChart3, Play} from 'lucide-react';
import {Button} from '@astryxdesign/core/Button';
import {Card} from '@astryxdesign/core/Card';
import {CheckboxInput} from '@astryxdesign/core/CheckboxInput';
import {Collapsible} from '@astryxdesign/core/Collapsible';
import {Divider} from '@astryxdesign/core/Divider';
import {FileInput} from '@astryxdesign/core/FileInput';
import {Grid} from '@astryxdesign/core/Grid';
import {Heading} from '@astryxdesign/core/Heading';
import {Icon} from '@astryxdesign/core/Icon';
import {HStack, VStack} from '@astryxdesign/core/Layout';
import {List, ListItem} from '@astryxdesign/core/List';
import {MetadataList, MetadataListItem} from '@astryxdesign/core/MetadataList';
import {NumberInput} from '@astryxdesign/core/NumberInput';
import {ProgressBar} from '@astryxdesign/core/ProgressBar';
import {
  SegmentedControl,
  SegmentedControlItem,
} from '@astryxdesign/core/SegmentedControl';
import {StatusDot} from '@astryxdesign/core/StatusDot';
import {
  Table,
  proportional,
  type TableColumn,
} from '@astryxdesign/core/Table';
import {Text} from '@astryxdesign/core/Text';
import {TextInput} from '@astryxdesign/core/TextInput';
import {useTheme} from '@astryxdesign/core/theme';
import {
  analisarArquivoVibracao,
  analisarExemploVibracao,
  type AnalisarVibracaoResponse,
  type EstadoVibracaoResponse,
  type ExemploVibracao,
  type FrequenciaCaracteristica,
  type SerieGraficoVibracao,
} from '../api/vibrationApi';

export type ModoEntradaVibracao = 'exemplos' | 'arquivo';
export type FiltroGraficoVibracao = 'envoltoria' | 'espectro' | 'tempo';

export interface VibrationState {
  modoEntrada: ModoEntradaVibracao;
  arquivo: File | null;
  fsHz: '12000' | '48000';
  rotacaoRpm: number;
  canal: string;
  contextoConfirmado: boolean;
  graficoAtivo: FiltroGraficoVibracao;
  carregando: boolean;
  exemploCarregandoId: number | null;
  erro: string | null;
  resultado: AnalisarVibracaoResponse | null;
}

export function createInitialVibrationState(): VibrationState {
  return {
    modoEntrada: 'exemplos',
    arquivo: null,
    fsHz: '12000',
    rotacaoRpm: 1750,
    canal: '',
    contextoConfirmado: false,
    graficoAtivo: 'envoltoria',
    carregando: false,
    exemploCarregandoId: null,
    erro: null,
    resultado: null,
  };
}

interface VibrationModuleProps {
  disponivel: boolean;
  estado: EstadoVibracaoResponse | null;
  exemplos: ExemploVibracao[];
  state: VibrationState;
  onStateChange: (updater: (prev: VibrationState) => VibrationState) => void;
}

const MAX_ARQUIVO_BYTES = 32 * 1024 * 1024;

const MAPA_STATUS_VIBRACAO: Record<
  string,
  {
    label: string;
    dotVariant: 'success' | 'warning' | 'error' | 'neutral';
  }
> = {
  normal: {
    label: 'Compatível com referência normal CWRU',
    dotVariant: 'success',
  },
  alerta: {
    label: 'Indício compatível com defeito CWRU',
    dotVariant: 'warning',
  },
  inconclusivo: {
    label: 'Análise inconclusiva',
    dotVariant: 'warning',
  },
  fora_do_dominio: {
    label: 'Fora do domínio do modelo',
    dotVariant: 'error',
  },
};

const PAPEIS_FREQUENCIA: Record<string, string> = {
  BPFO: 'Pista externa',
  BPFI: 'Pista interna',
  BSF: 'Giro da esfera (1×)',
  '2BSF': 'Elemento rolante (2×)',
  FTF: 'Gaiola (só referência)',
};

const MARCADOR_TOKEN_COR: Record<string, string> = {
  BPFO: '--color-data-categorical-orange',
  BPFI: '--color-data-categorical-red',
  '2BSF': '--color-data-categorical-blue',
  BSF: '--color-data-neutral',
  FTF: '--color-data-neutral',
};

function formatarNumero(
  valor: number | null | undefined,
  maxFractionDigits = 3,
): string {
  if (typeof valor !== 'number' || !Number.isFinite(valor)) {
    return '—';
  }
  return valor.toLocaleString('pt-BR', {
    maximumFractionDigits: maxFractionDigits,
  });
}

function formatarPorcentagem(valor: number | null | undefined): string {
  if (typeof valor !== 'number' || !Number.isFinite(valor)) {
    return '—';
  }
  return `${(valor * 100).toLocaleString('pt-BR', {
    maximumFractionDigits: 1,
  })}%`;
}

function rotuloCurtoExemplo(ex: ExemploVibracao): string {
  return ex.nome
    .replace(' · referência: Condição normal de referência', ' — Normal')
    .replace(' · referência: Indícios de defeito na ', ' — Pista / ')
    .replace(' · referência: Indícios de defeito no ', ' — ')
    .replace('Pista / pista ', 'Pista ');
}

function nomeMarcador(nome: string): string {
  return nome === '2BSF' ? '2×BSF' : nome;
}

function reduzirSerieVisual(
  serie: SerieGraficoVibracao,
  maxBuckets = 320,
): Array<{x: number; y: number}> {
  const n = Math.min(serie.x.length, serie.y.length);
  const pares: Array<{x: number; y: number}> = [];
  for (let i = 0; i < n; i += 1) {
    const xv = serie.x[i];
    const yv = serie.y[i];
    if (Number.isFinite(xv) && Number.isFinite(yv)) {
      pares.push({x: xv, y: yv});
    }
  }
  if (pares.length <= maxBuckets * 2) {
    return pares;
  }
  const saida: Array<{x: number; y: number}> = [];
  const tamanhoBloco = pares.length / maxBuckets;
  for (let b = 0; b < maxBuckets; b += 1) {
    const inicio = Math.floor(b * tamanhoBloco);
    const fim = Math.min(pares.length, Math.floor((b + 1) * tamanhoBloco));
    if (inicio >= fim) continue;
    let minIdx = inicio;
    let maxIdx = inicio;
    for (let i = inicio + 1; i < fim; i += 1) {
      if (pares[i].y < pares[minIdx].y) minIdx = i;
      if (pares[i].y > pares[maxIdx].y) maxIdx = i;
    }
    if (minIdx <= maxIdx) {
      saida.push(pares[minIdx]);
      if (maxIdx !== minIdx) saida.push(pares[maxIdx]);
    } else {
      saida.push(pares[maxIdx]);
      saida.push(pares[minIdx]);
    }
  }
  return saida;
}

interface MarcadorPlot {
  nome: string;
  hz: number;
  cor: string;
}

interface SignalChartProps {
  titulo: string;
  eixoXLabel: string;
  eixoYLabel: string;
  serie: SerieGraficoVibracao;
  marcadores?: FrequenciaCaracteristica[];
  mostrarLinhaZero?: boolean;
}

function SignalChart({
  titulo,
  eixoXLabel,
  eixoYLabel,
  serie,
  marcadores = [],
  mostrarLinhaZero = false,
}: SignalChartProps) {
  const {token} = useTheme();
  const pontos = useMemo(() => reduzirSerieVisual(serie), [serie]);

  const corSerie = token('--color-data-categorical-teal');
  const corBorda = token('--color-border');
  const corGrade = token('--color-border-subtle');
  const corTextoSec = token('--color-text-secondary');
  const corFundo = token('--color-background-surface');
  const fontFamily = token('--font-family-body');

  const largura = 840;
  const altura = 248;
  const padL = 62;
  const padR = 18;
  const padT = marcadores.length > 0 ? 34 : 18;
  const padB = 40;
  const areaW = largura - padL - padR;
  const areaH = altura - padT - padB;

  const {
    pathD,
    xMin,
    xMax,
    yMin,
    yMax,
    yZeroPos,
    marcadoresVisiveis,
  } = useMemo(() => {
    if (pontos.length === 0) {
      return {
        pathD: '',
        xMin: 0,
        xMax: 1,
        yMin: -1,
        yMax: 1,
        yZeroPos: null as number | null,
        marcadoresVisiveis: [] as MarcadorPlot[],
      };
    }

    let minX = pontos[0].x;
    let maxX = pontos[0].x;
    let minY = pontos[0].y;
    let maxY = pontos[0].y;
    for (const pt of pontos) {
      if (pt.x < minX) minX = pt.x;
      if (pt.x > maxX) maxX = pt.x;
      if (pt.y < minY) minY = pt.y;
      if (pt.y > maxY) maxY = pt.y;
    }

    if (maxX === minX) {
      maxX = minX + 1;
    }
    if (maxY === minY) {
      const delta = Math.abs(maxY) > 0 ? Math.abs(maxY) * 0.1 : 1;
      minY -= delta;
      maxY += delta;
    } else {
      const margemY = (maxY - minY) * 0.08;
      maxY += margemY;
      minY = mostrarLinhaZero
        ? minY - margemY
        : Math.max(0, minY - margemY * 0.25);
    }

    const mapX = (xv: number) => padL + ((xv - minX) / (maxX - minX)) * areaW;
    const mapY = (yv: number) =>
      padT + areaH - ((yv - minY) / (maxY - minY)) * areaH;

    const segmentos = pontos.map(
      (pt, idx) =>
        `${idx === 0 ? 'M' : 'L'}${mapX(pt.x).toFixed(2)},${mapY(pt.y).toFixed(2)}`,
    );

    const zero = mostrarLinhaZero && minY <= 0 && maxY >= 0 ? mapY(0) : null;

    const visiveis: MarcadorPlot[] = marcadores
      .filter((m) => Number.isFinite(m.hz) && m.hz >= minX && m.hz <= maxX)
      .sort((a, b) => a.hz - b.hz)
      .map((m) => ({
        nome: m.nome,
        hz: m.hz,
        cor: token(MARCADOR_TOKEN_COR[m.nome] ?? '--color-data-neutral'),
      }));

    return {
      pathD: segmentos.join(' '),
      xMin: minX,
      xMax: maxX,
      yMin: minY,
      yMax: maxY,
      yZeroPos: zero,
      marcadoresVisiveis: visiveis,
    };
  }, [areaH, areaW, marcadores, mostrarLinhaZero, padL, padT, pontos, token]);

  const xTicks = useMemo(
    () => [0, 0.25, 0.5, 0.75, 1].map((f) => xMin + f * (xMax - xMin)),
    [xMax, xMin],
  );
  const yTicks = useMemo(
    () => [0, 0.5, 1].map((f) => yMin + f * (yMax - yMin)),
    [yMax, yMin],
  );

  if (pontos.length === 0) {
    return (
      <Text type="supporting" color="secondary">
        Sem pontos disponíveis para este gráfico.
      </Text>
    );
  }

  return (
    <VStack gap={2}>
      <HStack hAlign="between" vAlign="center" wrap="wrap" gap={2}>
        <Heading level={3}>{titulo}</Heading>
        <Text type="supporting" color="secondary">
          {`${eixoYLabel} × ${eixoXLabel}`}
        </Text>
      </HStack>

      <svg
        viewBox={`0 0 ${largura} ${altura}`}
        width="100%"
        preserveAspectRatio="xMidYMid meet"
        role="img"
        aria-label={`${titulo}: ${eixoYLabel} em função de ${eixoXLabel}`}
      >
        <rect
          x={padL}
          y={padT}
          width={areaW}
          height={areaH}
          fill={corFundo}
          stroke={corBorda}
          strokeWidth={1}
          rx={4}
        />

        {yTicks.map((yv, idx) => {
          const posY = padT + areaH - ((yv - yMin) / (yMax - yMin)) * areaH;
          return (
            <g key={`y-${idx}`}>
              <line
                x1={padL}
                y1={posY}
                x2={padL + areaW}
                y2={posY}
                stroke={corGrade}
                strokeWidth={1}
              />
              <text
                x={padL - 8}
                y={posY + 4}
                textAnchor="end"
                fill={corTextoSec}
                fontSize="11"
                fontFamily={fontFamily}
              >
                {formatarNumero(yv, 2)}
              </text>
            </g>
          );
        })}

        {xTicks.map((xv, idx) => {
          const posX = padL + ((xv - xMin) / (xMax - xMin)) * areaW;
          return (
            <g key={`x-${idx}`}>
              <line
                x1={posX}
                y1={padT}
                x2={posX}
                y2={padT + areaH}
                stroke={corGrade}
                strokeWidth={1}
              />
              <text
                x={posX}
                y={padT + areaH + 16}
                textAnchor="middle"
                fill={corTextoSec}
                fontSize="11"
                fontFamily={fontFamily}
              >
                {formatarNumero(xv, xMax <= 2 ? 2 : 0)}
              </text>
            </g>
          );
        })}

        {yZeroPos !== null && (
          <line
            x1={padL}
            y1={yZeroPos}
            x2={padL + areaW}
            y2={yZeroPos}
            stroke={corBorda}
            strokeDasharray="3 3"
            strokeWidth={1}
          />
        )}

        {marcadoresVisiveis.map((m, idx) => {
          const posX = padL + ((m.hz - xMin) / (xMax - xMin)) * areaW;
          const yLabel = idx % 2 === 0 ? padT - 18 : padT - 6;
          return (
            <g key={`marker-${m.nome}`}>
              <line
                x1={posX}
                y1={padT}
                x2={posX}
                y2={padT + areaH}
                stroke={m.cor}
                strokeWidth={1.3}
                strokeDasharray="4 4"
              />
              <text
                x={posX}
                y={yLabel}
                textAnchor="middle"
                fill={m.cor}
                fontSize="10"
                fontWeight="600"
                fontFamily={fontFamily}
              >
                {nomeMarcador(m.nome)}
              </text>
            </g>
          );
        })}

        <path
          d={pathD}
          fill="none"
          stroke={corSerie}
          strokeWidth={1.6}
          strokeLinejoin="round"
          strokeLinecap="round"
        />

        <text
          x={padL + areaW / 2}
          y={altura - 6}
          textAnchor="middle"
          fill={corTextoSec}
          fontSize="11"
          fontFamily={fontFamily}
        >
          {eixoXLabel}
        </text>
      </svg>

      {marcadoresVisiveis.length > 0 && (
        <Text type="supporting" color="secondary">
          {`Referências: ${marcadoresVisiveis
            .map((m) => `${nomeMarcador(m.nome)} ${formatarNumero(m.hz, 1)} Hz`)
            .join(' · ')}`}
        </Text>
      )}
    </VStack>
  );
}

interface LinhaFrequencia extends Record<string, unknown> {
  id: string;
  nome: string;
  ordemTexto: string;
  hzTexto: string;
  papel: string;
}

const COLUNAS_FREQUENCIA: TableColumn<LinhaFrequencia>[] = [
  {key: 'nome', header: 'Frequência', width: proportional(1, {minWidth: 88})},
  {
    key: 'ordemTexto',
    header: 'Ordem (× fr)',
    align: 'end',
    width: proportional(1, {minWidth: 96}),
  },
  {
    key: 'hzTexto',
    header: 'Valor (Hz)',
    align: 'end',
    width: proportional(1, {minWidth: 96}),
  },
  {key: 'papel', header: 'Referência', width: proportional(2, {minWidth: 160})},
];

interface EvidenciaCompacta {
  nome: string;
  valor: string;
}

function extrairEvidenciasCompactas(
  evidencias: string[] | undefined,
): {itens: EvidenciaCompacta[]; fallback: string[]} {
  if (!evidencias || evidencias.length === 0) {
    return {itens: [], fallback: []};
  }
  const itens: EvidenciaCompacta[] = [];
  const fallback: string[] = [];
  for (const texto of evidencias) {
    const match = texto.match(/^([A-Z0-9]+):\s*([0-9.,]+%)/);
    if (match) {
      itens.push({nome: nomeMarcador(match[1]), valor: match[2]});
    } else {
      fallback.push(texto);
    }
  }
  return {itens, fallback};
}

export function VibrationModule({
  disponivel,
  estado,
  exemplos,
  state,
  onStateChange,
}: VibrationModuleProps) {
  const {
    modoEntrada,
    arquivo,
    fsHz,
    rotacaoRpm,
    canal,
    contextoConfirmado,
    graficoAtivo,
    carregando,
    exemploCarregandoId,
    erro,
    resultado,
  } = state;

  const ocupado = carregando || exemploCarregandoId !== null;

  const handleFileChange = (selecao: File | File[] | null) => {
    const escolhido = Array.isArray(selecao) ? selecao[0] ?? null : selecao;
    onStateChange((prev) => ({
      ...prev,
      arquivo: escolhido,
      erro: null,
    }));
  };

  const limparFormulario = () => {
    onStateChange((prev) => ({
      ...createInitialVibrationState(),
      modoEntrada: prev.modoEntrada,
    }));
  };

  const handleSubmit = async (evento: FormEvent<HTMLFormElement>) => {
    evento.preventDefault();
    if (ocupado) return;

    if (!disponivel) {
      onStateChange((prev) => ({
        ...prev,
        erro:
          estado?.mensagem ||
          'Serviço de vibração indisponível. Tente reconectar.',
      }));
      return;
    }

    if (!arquivo) {
      onStateChange((prev) => ({
        ...prev,
        erro: 'Selecione um arquivo .mat ou .csv antes de analisar.',
      }));
      return;
    }

    if (arquivo.size > MAX_ARQUIVO_BYTES) {
      onStateChange((prev) => ({
        ...prev,
        erro: 'O arquivo excede o limite de 32 MB.',
      }));
      return;
    }

    if (
      typeof rotacaoRpm !== 'number' ||
      !Number.isFinite(rotacaoRpm) ||
      rotacaoRpm <= 0 ||
      rotacaoRpm > 1_000_000
    ) {
      onStateChange((prev) => ({
        ...prev,
        erro: 'Informe uma rotação positiva e finita até 1.000.000 rpm.',
      }));
      return;
    }

    onStateChange((prev) => ({
      ...prev,
      carregando: true,
      erro: null,
    }));

    try {
      const resposta = await analisarArquivoVibracao({
        arquivo,
        fsHz: Number(fsHz),
        rotacaoRpm,
        canal,
        contextoConfirmado,
      });
      onStateChange((prev) => ({
        ...prev,
        carregando: false,
        erro: null,
        resultado: resposta,
      }));
    } catch (err) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'Não foi possível analisar o sinal enviado.';
      onStateChange((prev) => ({
        ...prev,
        carregando: false,
        erro: msg,
      }));
    }
  };

  const handleExecutarExemplo = async (exemplo: ExemploVibracao) => {
    if (ocupado) return;
    if (!disponivel) {
      onStateChange((prev) => ({
        ...prev,
        erro:
          estado?.mensagem ||
          'Serviço de vibração indisponível para carregar o exemplo.',
      }));
      return;
    }

    onStateChange((prev) => ({
      ...prev,
      exemploCarregandoId: exemplo.id,
      erro: null,
    }));

    try {
      const resposta = await analisarExemploVibracao(exemplo.id);
      onStateChange((prev) => ({
        ...prev,
        exemploCarregandoId: null,
        erro: null,
        resultado: resposta,
      }));
    } catch (err) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'Não foi possível carregar o exemplo selecionado.';
      onStateChange((prev) => ({
        ...prev,
        exemploCarregandoId: null,
        erro: msg,
      }));
    }
  };

  const statusMeta = resultado
    ? MAPA_STATUS_VIBRACAO[resultado.status] ?? {
        label: 'Resultado de vibração',
        dotVariant: 'neutral' as const,
      }
    : null;

  const grandezas = resultado?.grandezas;
  const unidadeTexto = grandezas
    ? grandezas.unidade_confirmada
      ? grandezas.unidade
      : resultado?.origem?.tipo === 'exemplo_benchmark'
        ? 'Unidade original CWRU (sem calibração oficial)'
        : 'Não confirmada'
    : 'Não confirmada';
  const sufixoUnidade = grandezas?.unidade_confirmada
    ? ` ${grandezas.unidade}`
    : resultado?.origem?.tipo === 'exemplo_benchmark'
      ? ' u.a.'
      : '';
  const eixoYUnidade = grandezas?.unidade_confirmada
    ? `Aceleração (${grandezas.unidade})`
    : resultado?.origem?.tipo === 'exemplo_benchmark'
      ? 'Amplitude (u.a.)'
      : 'Amplitude (não confirmada)';

  const evidenciasCompactas = useMemo(
    () => extrairEvidenciasCompactas(resultado?.evidencias_fisicas),
    [resultado],
  );

  const linhasFrequencias: LinhaFrequencia[] = useMemo(() => {
    if (!resultado) return [];
    return resultado.frequencias.map((f) => ({
      id: f.nome,
      nome: nomeMarcador(f.nome),
      ordemTexto: `${formatarNumero(f.ordem, 5)}×`,
      hzTexto: formatarNumero(f.hz, 2),
      papel: PAPEIS_FREQUENCIA[f.nome] ?? 'Referência cinemática',
    }));
  }, [resultado]);

  const marcadoresEnvoltoria = useMemo(() => {
    if (!resultado) return [];
    return resultado.frequencias.filter((f) => f.hz >= 0 && f.hz <= 1000);
  }, [resultado]);

  const limitesExibir =
    resultado?.limites && resultado.limites.length > 0
      ? resultado.limites
      : estado?.limites ?? [];

  return (
    <VStack gap={5}>
      <Grid columns={{minWidth: 320, max: 2}} gap={5} align="start">
        <Card padding={5}>
          <VStack gap={4}>
            <HStack gap={2} vAlign="center">
              <Icon icon={Activity} color="accent" size="sm" />
              <Heading level={2}>Sinal de vibração</Heading>
            </HStack>

            <SegmentedControl
              label="Origem do sinal"
              value={modoEntrada}
              onChange={(valor) =>
                onStateChange((prev) => ({
                  ...prev,
                  modoEntrada: valor === 'arquivo' ? 'arquivo' : 'exemplos',
                  erro: null,
                }))
              }
              layout="fill"
            >
              <SegmentedControlItem value="exemplos" label="Exemplos CWRU" />
              <SegmentedControlItem value="arquivo" label="Enviar arquivo" />
            </SegmentedControl>

            {modoEntrada === 'exemplos' ? (
              <VStack gap={3}>
                <Text type="supporting" color="secondary">
                  Registros de treino para demonstração (não são avaliação
                  independente).
                </Text>

                {exemplos.length === 0 ? (
                  <Text type="supporting" color="secondary">
                    Nenhum exemplo carregado no servidor.
                  </Text>
                ) : (
                  <List density="compact" hasDividers>
                    {exemplos.map((ex) => {
                      const carregandoEste = exemploCarregandoId === ex.id;
                      return (
                        <ListItem
                          key={ex.id}
                          label={
                            <Text display="block" weight="semibold">
                              {rotuloCurtoExemplo(ex)}
                            </Text>
                          }
                          description={
                            <Text
                              type="supporting"
                              color="secondary"
                              display="block"
                            >
                              {`${ex.canal} · ${formatarNumero(
                                ex.fs_hz / 1000,
                                0,
                              )} kHz · ${formatarNumero(
                                ex.rotacao_rpm,
                                0,
                              )} rpm · treino`}
                            </Text>
                          }
                          endContent={
                            <Button
                              type="button"
                              size="sm"
                              variant="secondary"
                              label={carregandoEste ? 'Carregando…' : 'Analisar'}
                              icon={<Icon icon={Play} size="sm" />}
                              isLoading={carregandoEste}
                              isDisabled={!disponivel || ocupado}
                              onClick={() => void handleExecutarExemplo(ex)}
                            />
                          }
                        />
                      );
                    })}
                  </List>
                )}

                {erro && (
                  <HStack gap={2} vAlign="center">
                    <StatusDot variant="error" label="Erro" />
                    <Text type="supporting">{erro}</Text>
                  </HStack>
                )}
              </VStack>
            ) : (
              <form onSubmit={handleSubmit} noValidate>
                <VStack gap={4}>
                  <FileInput
                    label="Arquivo (.mat ou .csv)"
                    description="MATLAB v4/v5 ou CSV de 1 coluna (até 32 MB, mín. 0,342 s)."
                    placeholder="Arraste ou selecione o arquivo"
                    mode="dropzone"
                    accept=".mat,.csv"
                    maxSize={MAX_ARQUIVO_BYTES}
                    value={arquivo}
                    onChange={handleFileChange}
                    width="100%"
                    isDisabled={ocupado}
                  />

                  <Grid columns={{minWidth: 160, max: 2}} gap={4} align="end">
                    <VStack gap={2}>
                      <Text type="label" weight="semibold">
                        Taxa de amostragem
                      </Text>
                      <SegmentedControl
                        label="Taxa de amostragem"
                        value={fsHz}
                        onChange={(novoFs) =>
                          onStateChange((prev) => ({
                            ...prev,
                            fsHz: novoFs === '48000' ? '48000' : '12000',
                            erro: null,
                          }))
                        }
                        layout="fill"
                      >
                        <SegmentedControlItem value="12000" label="12 kHz" />
                        <SegmentedControlItem value="48000" label="48 kHz" />
                      </SegmentedControl>
                    </VStack>

                    <NumberInput
                      label="Rotação"
                      units="rpm"
                      step={1}
                      min={1}
                      max={1_000_000}
                      value={rotacaoRpm}
                      onChange={(novoRpm) =>
                        onStateChange((prev) => ({
                          ...prev,
                          rotacaoRpm: novoRpm,
                          erro: null,
                        }))
                      }
                      width="100%"
                    />
                  </Grid>

                  <CheckboxInput
                    label="Confirmo SKF 6205, canal DE e aceleração em g"
                    value={contextoConfirmado}
                    onChange={(marcado) =>
                      onStateChange((prev) => ({
                        ...prev,
                        contextoConfirmado: marcado,
                        erro: null,
                      }))
                    }
                    isDisabled={ocupado}
                  />

                  <Collapsible trigger="Opções avançadas" defaultIsOpen={false}>
                    <VStack gap={2} paddingBlockStart={2}>
                      <TextInput
                        label="Canal exato no arquivo MAT"
                        description="Preencha apenas se o .mat tiver mais de um canal *_DE_time."
                        placeholder="Ex.: X099_DE_time"
                        value={canal}
                        onChange={(novoCanal) =>
                          onStateChange((prev) => ({
                            ...prev,
                            canal: novoCanal,
                            erro: null,
                          }))
                        }
                        isOptional
                        hasClear
                        hasAutoCorrect={false}
                        hasSpellCheck={false}
                        width="100%"
                        isDisabled={ocupado}
                      />
                    </VStack>
                  </Collapsible>

                  {erro && (
                    <HStack gap={2} vAlign="center">
                      <StatusDot variant="error" label="Erro" />
                      <Text type="supporting">{erro}</Text>
                    </HStack>
                  )}

                  <HStack gap={2} wrap="wrap">
                    <Button
                      type="submit"
                      label={carregando ? 'Analisando…' : 'Analisar sinal'}
                      variant="primary"
                      icon={<Icon icon={Activity} size="sm" />}
                      isLoading={carregando}
                      isDisabled={!disponivel || ocupado}
                    />
                    <Button
                      type="button"
                      label="Limpar"
                      variant="ghost"
                      isDisabled={ocupado}
                      onClick={limparFormulario}
                    />
                  </HStack>
                </VStack>
              </form>
            )}
          </VStack>
        </Card>

        <Card padding={5}>
          <VStack gap={4}>
            <Heading level={2}>Resultado</Heading>

            {!disponivel ? (
              <HStack gap={2} vAlign="center">
                <StatusDot variant="error" label="Indisponível" />
                <Text>
                  {estado?.mensagem ||
                    'Serviço de vibração indisponível no servidor.'}
                </Text>
              </HStack>
            ) : !resultado ? (
              <VStack gap={2}>
                <Heading level={3}>Nenhum sinal analisado</Heading>
                <Text type="supporting" color="secondary">
                  Escolha um exemplo CWRU ao lado ou envie um arquivo para ver
                  os indicadores e os espectros.
                </Text>
              </VStack>
            ) : (
              <>
                <VStack gap={1}>
                  {statusMeta && (
                    <StatusDot
                      variant={statusMeta.dotVariant}
                      label={statusMeta.label}
                    />
                  )}
                  <Heading level={3}>{resultado.titulo}</Heading>
                  <Text color="secondary">{resultado.interpretacao}</Text>
                  {resultado.origem?.tipo === 'exemplo_benchmark' && (
                    <Text type="supporting" color="secondary">
                      {`Exemplo de treino: ${resultado.origem.arquivo} (${
                        resultado.origem.canal ?? 'DE'
                      }).`}
                    </Text>
                  )}
                  {resultado.status === 'normal' && (
                    <Text type="supporting" color="secondary">
                      Compatível apenas com os registros normais do CWRU; não
                      garante ausência de falha em campo.
                    </Text>
                  )}
                </VStack>

                {resultado.alertas.length > 0 && (
                  <>
                    <Divider />
                    <VStack gap={1}>
                      <Text type="label" weight="semibold">
                        Avisos
                      </Text>
                      <List density="compact" hasDividers>
                        {resultado.alertas.map((alerta) => (
                          <ListItem
                            key={alerta}
                            label={
                              <Text type="supporting" display="block">
                                {alerta}
                              </Text>
                            }
                          />
                        ))}
                      </List>
                    </VStack>
                  </>
                )}

                {grandezas && (
                  <>
                    <Divider />
                    <MetadataList columns={2} title="Grandezas do sinal">
                      <MetadataListItem label="Valor RMS">
                        {`${formatarNumero(grandezas.rms_g, 4)}${sufixoUnidade}`}
                      </MetadataListItem>
                      <MetadataListItem label="Pico absoluto">
                        {`${formatarNumero(grandezas.pico_g, 4)}${sufixoUnidade}`}
                      </MetadataListItem>
                      <MetadataListItem label="Fator de crista / Curtose">
                        {`${formatarNumero(grandezas.fator_crista, 2)} · ${formatarNumero(
                          grandezas.curtose,
                          2,
                        )}`}
                      </MetadataListItem>
                      <MetadataListItem label="Rotação / Amostragem">
                        {`${formatarNumero(grandezas.rotacao_rpm, 0)} rpm · ${formatarNumero(
                          grandezas.fs_original_hz / 1000,
                          0,
                        )}→${formatarNumero(grandezas.fs_analise_hz / 1000, 0)} kHz`}
                      </MetadataListItem>
                      <MetadataListItem label="Duração / Janelas">
                        {`${formatarNumero(grandezas.duracao_s, 2)} s · ${formatarNumero(
                          grandezas.janelas,
                          0,
                        )} janelas`}
                      </MetadataListItem>
                      <MetadataListItem label="Unidade">
                        {unidadeTexto}
                      </MetadataListItem>
                    </MetadataList>
                  </>
                )}

                {evidenciasCompactas.itens.length > 0 && (
                  <>
                    <Divider />
                    <MetadataList
                      columns={3}
                      title="Energia na envoltória (10–1.000 Hz, 1ª janela)"
                    >
                      {evidenciasCompactas.itens.map((ev) => (
                        <MetadataListItem key={ev.nome} label={ev.nome}>
                          {ev.valor}
                        </MetadataListItem>
                      ))}
                    </MetadataList>
                  </>
                )}

                {evidenciasCompactas.fallback.length > 0 && (
                  <List density="compact" hasDividers>
                    {evidenciasCompactas.fallback.map((ev) => (
                      <ListItem
                        key={ev}
                        label={<Text type="supporting" display="block">{ev}</Text>}
                      />
                    ))}
                  </List>
                )}

                <Divider />

                <Collapsible
                  trigger="Detalhes do modelo e limites"
                  defaultIsOpen={false}
                >
                  <VStack gap={4} paddingBlockStart={2}>
                    {(resultado.sobre.politica_conclusao ||
                      resultado.sobre.hipotese_experimental) && (
                      <VStack gap={1}>
                        <Text type="label" weight="semibold">
                          Política de conclusão
                        </Text>
                        {resultado.sobre.politica_conclusao && (
                          <Text type="supporting" color="secondary">
                            {resultado.sobre.politica_conclusao}
                          </Text>
                        )}
                        {resultado.sobre.hipotese_experimental && (
                          <Text type="supporting">
                            {`Hipótese exploratória (não conclusiva): ${resultado.sobre.hipotese_experimental}.`}
                          </Text>
                        )}
                      </VStack>
                    )}

                    <MetadataList columns={2} title="Parâmetros">
                      <MetadataListItem label="Modelo">
                        {resultado.sobre.modelo}
                      </MetadataListItem>
                      <MetadataListItem label="Limiar / Escore máx.">
                        {`${formatarNumero(resultado.sobre.limiar, 2)} · ${formatarNumero(
                          resultado.pontuacao,
                          3,
                        )}`}
                      </MetadataListItem>
                      <MetadataListItem label="Concordância">
                        {formatarPorcentagem(resultado.concordancia)}
                      </MetadataListItem>
                      <MetadataListItem label="Atributos fora do treino">
                        {formatarPorcentagem(resultado.sobre.fracao_atributos_fora)}
                      </MetadataListItem>
                    </MetadataList>

                    {resultado.probabilidades.length > 0 && (
                      <VStack gap={2}>
                        <Text type="label" weight="semibold">
                          Escores relativos (não calibrados)
                        </Text>
                        <Text type="supporting" color="secondary">
                          {resultado.sobre.aviso_escores}
                        </Text>
                        {resultado.probabilidades.map((item) => (
                          <ProgressBar
                            key={item.classe}
                            label={item.nome}
                            value={Math.round(item.pontuacao * 100)}
                            max={100}
                            hasValueLabel
                          />
                        ))}
                      </VStack>
                    )}

                    {resultado.o_que_verificar.length > 0 && (
                      <VStack gap={1}>
                        <Text type="label" weight="semibold">
                          O que verificar
                        </Text>
                        <List density="compact" hasDividers>
                          {resultado.o_que_verificar.map((item) => (
                            <ListItem
                              key={item}
                              label={
                                <Text type="supporting" display="block">
                                  {item}
                                </Text>
                              }
                            />
                          ))}
                        </List>
                      </VStack>
                    )}

                    <VStack gap={1}>
                      <Text type="label" weight="semibold">
                        Fora de escopo e limites
                      </Text>
                      <Text type="supporting" color="secondary">
                        Não suportados: gaiola (FTF apenas referência
                        cinemática), desbalanceamento, desalinhamento, gravidade
                        e vida útil.
                      </Text>
                      {limitesExibir.length > 0 && (
                        <List density="compact" hasDividers>
                          {limitesExibir.map((lim) => (
                            <ListItem
                              key={lim}
                              label={
                                <Text type="supporting" display="block">
                                  {lim}
                                </Text>
                              }
                            />
                          ))}
                        </List>
                      )}
                    </VStack>
                  </VStack>
                </Collapsible>
              </>
            )}
          </VStack>
        </Card>
      </Grid>

      {resultado && (
        <Card padding={5}>
          <VStack gap={4}>
            <HStack hAlign="between" vAlign="center" wrap="wrap" gap={3}>
              <HStack gap={2} vAlign="center">
                <Icon icon={BarChart3} color="accent" size="sm" />
                <Heading level={2}>Análise espectral</Heading>
              </HStack>
              <SegmentedControl
                label="Gráfico exibido"
                value={graficoAtivo}
                onChange={(valor) =>
                  onStateChange((prev) => ({
                    ...prev,
                    graficoAtivo:
                      valor === 'espectro' || valor === 'tempo'
                        ? valor
                        : 'envoltoria',
                  }))
                }
              >
                <SegmentedControlItem value="envoltoria" label="Envoltória" />
                <SegmentedControlItem value="espectro" label="FFT" />
                <SegmentedControlItem value="tempo" label="Tempo" />
              </SegmentedControl>
            </HStack>

            {graficoAtivo === 'envoltoria' && (
              <SignalChart
                titulo="Envoltória de Hilbert (500–5.000 Hz, 1ª janela)"
                eixoXLabel="Frequência (Hz)"
                eixoYLabel={eixoYUnidade}
                serie={resultado.graficos.envoltoria}
                marcadores={marcadoresEnvoltoria}
              />
            )}

            {graficoAtivo === 'espectro' && (
              <SignalChart
                titulo="Espectro FFT (janela de Hann, 1ª janela)"
                eixoXLabel="Frequência (Hz)"
                eixoYLabel={eixoYUnidade}
                serie={resultado.graficos.espectro}
              />
            )}

            {graficoAtivo === 'tempo' && (
              <SignalChart
                titulo="Forma de onda no tempo (1ª janela)"
                eixoXLabel="Tempo (s)"
                eixoYLabel={eixoYUnidade}
                serie={resultado.graficos.tempo}
                mostrarLinhaZero
              />
            )}

            {linhasFrequencias.length > 0 && (
              <>
                <Divider />
                <VStack gap={2}>
                  <Heading level={3}>
                    Frequências características (SKF 6205 DE)
                  </Heading>
                  <Table
                    data={linhasFrequencias}
                    columns={COLUNAS_FREQUENCIA}
                    idKey="id"
                    density="compact"
                    isStriped
                  />
                </VStack>
              </>
            )}
          </VStack>
        </Card>
      )}
    </VStack>
  );
}
