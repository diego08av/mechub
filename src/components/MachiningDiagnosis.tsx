import type {FormEvent} from 'react';
import {Activity, Cpu, Layers, RotateCcw} from 'lucide-react';
import {Button} from '@astryxdesign/core/Button';
import {Card} from '@astryxdesign/core/Card';
import {Collapsible} from '@astryxdesign/core/Collapsible';
import {Divider} from '@astryxdesign/core/Divider';
import {Grid} from '@astryxdesign/core/Grid';
import {Heading} from '@astryxdesign/core/Heading';
import {Icon} from '@astryxdesign/core/Icon';
import {HStack, VStack} from '@astryxdesign/core/Layout';
import {List, ListItem} from '@astryxdesign/core/List';
import {MetadataList, MetadataListItem} from '@astryxdesign/core/MetadataList';
import {NumberInput} from '@astryxdesign/core/NumberInput';
import {ProgressBar} from '@astryxdesign/core/ProgressBar';
import {Section} from '@astryxdesign/core/Section';
import {
  SegmentedControl,
  SegmentedControlItem,
} from '@astryxdesign/core/SegmentedControl';
import {StatusDot} from '@astryxdesign/core/StatusDot';
import {Text} from '@astryxdesign/core/Text';
import {Token} from '@astryxdesign/core/Token';
import {
  analisarOperacional,
  type AnalisarOperacionalResponse,
} from '../api/mechubApi';

export interface MachiningState {
  tipo: string;
  tempAr: number;
  tempProc: number;
  rpm: number;
  torque: number;
  desgaste: number;
  carregando: boolean;
  erro: string | null;
  resultado: AnalisarOperacionalResponse | null;
}

export function createInitialMachiningState(): MachiningState {
  return {
    tipo: 'M',
    tempAr: 25.0,
    tempProc: 35.5,
    rpm: 1550,
    torque: 42.0,
    desgaste: 30,
    carregando: false,
    erro: null,
    resultado: null,
  };
}

const CENARIOS_USINAGEM = [
  {
    label: 'Operação normal',
    tipo: 'M',
    tempAr: 25.0,
    tempProc: 35.5,
    rpm: 1550,
    torque: 42.0,
    desgaste: 30,
  },
  {
    label: 'Risco térmico',
    tipo: 'L',
    tempAr: 29.5,
    tempProc: 37.0,
    rpm: 1320,
    torque: 48.0,
    desgaste: 60,
  },
  {
    label: 'Sobrecarga de potência',
    tipo: 'L',
    tempAr: 25.0,
    tempProc: 35.5,
    rpm: 1420,
    torque: 65.0,
    desgaste: 40,
  },
  {
    label: 'Sobre-esforço',
    tipo: 'L',
    tempAr: 25.0,
    tempProc: 35.5,
    rpm: 1350,
    torque: 62.0,
    desgaste: 210,
  },
  {
    label: 'Falha simultânea',
    tipo: 'L',
    tempAr: 29.8,
    tempProc: 37.2,
    rpm: 1310,
    torque: 60.0,
    desgaste: 205,
  },
  {
    label: 'Desgaste em zona incerta',
    tipo: 'L',
    tempAr: 25.0,
    tempProc: 35.5,
    rpm: 1550,
    torque: 40.0,
    desgaste: 225,
  },
  {
    label: 'Fora da faixa esperada',
    tipo: 'L',
    tempAr: 95.0,
    tempProc: 40.0,
    rpm: 4500,
    torque: 120.0,
    desgaste: 50,
  },
] as const;

const MAPA_STATUS_OPERACIONAL: Record<
  string,
  {
    label: string;
    tokenColor: 'green' | 'orange' | 'yellow' | 'red' | 'default';
    dotVariant: 'success' | 'warning' | 'error' | 'neutral';
  }
> = {
  normal: {
    label: 'Operação dentro do padrão',
    tokenColor: 'green',
    dotVariant: 'success',
  },
  alerta: {
    label: 'Condição de risco identificada',
    tokenColor: 'orange',
    dotVariant: 'warning',
  },
  incerto: {
    label: 'Zona incerta — Inspeção recomendada',
    tokenColor: 'yellow',
    dotVariant: 'warning',
  },
  fora_do_dominio: {
    label: 'Parâmetros fora da faixa esperada',
    tokenColor: 'red',
    dotVariant: 'error',
  },
};

interface MachiningDiagnosisProps {
  opDisponivel: boolean;
  state: MachiningState;
  onStateChange: (updater: (prev: MachiningState) => MachiningState) => void;
}

export function MachiningDiagnosis({
  opDisponivel,
  state,
  onStateChange,
}: MachiningDiagnosisProps) {
  const {tipo, tempAr, tempProc, rpm, torque, desgaste, carregando, erro, resultado} = state;

  const aplicarCenario = (cenario: (typeof CENARIOS_USINAGEM)[number]) => {
    onStateChange((prev) => ({
      ...prev,
      tipo: cenario.tipo,
      tempAr: cenario.tempAr,
      tempProc: cenario.tempProc,
      rpm: cenario.rpm,
      torque: cenario.torque,
      desgaste: cenario.desgaste,
      erro: null,
    }));
  };

  const restaurarPadrao = () => {
    onStateChange(() => createInitialMachiningState());
  };

  const handleSubmit = async (evento: FormEvent<HTMLFormElement>) => {
    evento.preventDefault();
    if (carregando) return;

    if (!opDisponivel) {
      onStateChange((prev) => ({
        ...prev,
        erro: 'O serviço de análise operacional não está carregado. Tente reconectar.',
      }));
      return;
    }

    const numeros = [tempAr, tempProc, rpm, torque, desgaste];
    if (numeros.some((v) => typeof v !== 'number' || !Number.isFinite(v))) {
      onStateChange((prev) => ({
        ...prev,
        erro: 'Preencha todos os campos numéricos com valores válidos.',
      }));
      return;
    }

    onStateChange((prev) => ({
      ...prev,
      carregando: true,
      erro: null,
    }));

    try {
      const dados = await analisarOperacional({
        tipo,
        temperatura_ar_c: tempAr,
        temperatura_processo_c: tempProc,
        rotacao_rpm: rpm,
        torque_nm: torque,
        desgaste_min: desgaste,
      });
      onStateChange((prev) => ({
        ...prev,
        carregando: false,
        erro: null,
        resultado: dados,
      }));
    } catch (err) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'Não foi possível analisar os parâmetros operacionais.';
      onStateChange((prev) => ({
        ...prev,
        carregando: false,
        erro: msg,
      }));
    }
  };

  const statusMeta = resultado
    ? MAPA_STATUS_OPERACIONAL[resultado.status] ?? {
        label: 'Resultado operacional',
        tokenColor: 'default' as const,
        dotVariant: 'neutral' as const,
      }
    : null;

  const avisosDominio = resultado?.avisos_dominio ?? [];
  const evidencias = resultado?.evidencias_modelo ?? resultado?.fatores_fisicos ?? [];
  const distribuicao = resultado?.distribuicao ?? [];
  const regras = resultado?.regras_gerador_sintetico ?? [];
  const gf = resultado?.grandezas_fisicas;

  return (
    <Grid columns={{minWidth: 320, max: 2}} gap={5} align="start">
      <Card padding={5}>
        <form onSubmit={handleSubmit} noValidate>
          <VStack gap={5}>
            <VStack gap={1}>
              <HStack gap={2} vAlign="center">
                <Icon icon={Cpu} color="accent" size="sm" />
                <Heading level={2}>Parâmetros de usinagem (fresamento)</Heading>
              </HStack>
              <Text type="supporting" color="secondary">
                Medições de corte e desgaste de ferramenta (base sintética AI4I 2020)
              </Text>
            </VStack>

            <VStack gap={2}>
              <Text type="label" weight="semibold">
                Variante da peça usinada
              </Text>
              <SegmentedControl
                label="Variante da peça usinada"
                value={tipo}
                onChange={(novoTipo) =>
                  onStateChange((prev) => ({...prev, tipo: novoTipo, erro: null}))
                }
                layout="fill"
              >
                <SegmentedControlItem value="L" label="Baixa (L)" />
                <SegmentedControlItem value="M" label="Média (M)" />
                <SegmentedControlItem value="H" label="Alta (H)" />
              </SegmentedControl>
            </VStack>

            <Grid columns={{minWidth: 160, max: 2}} gap={4}>
              <NumberInput
                label="Temperatura do ar"
                units="°C"
                step={0.1}
                min={-273.14}
                value={tempAr}
                onChange={(v) =>
                  onStateChange((prev) => ({...prev, tempAr: v, erro: null}))
                }
              />
              <NumberInput
                label="Temperatura do processo"
                units="°C"
                step={0.1}
                min={-273.14}
                value={tempProc}
                onChange={(v) =>
                  onStateChange((prev) => ({...prev, tempProc: v, erro: null}))
                }
              />
              <NumberInput
                label="Rotação do eixo"
                units="rpm"
                step={10}
                min={0.1}
                value={rpm}
                onChange={(v) => onStateChange((prev) => ({...prev, rpm: v, erro: null}))}
              />
              <NumberInput
                label="Torque aplicado"
                units="N·m"
                step={0.5}
                min={0}
                value={torque}
                onChange={(v) =>
                  onStateChange((prev) => ({...prev, torque: v, erro: null}))
                }
              />
            </Grid>

            <NumberInput
              label="Desgaste acumulado"
              units="min"
              step={1}
              min={0}
              value={desgaste}
              onChange={(v) =>
                onStateChange((prev) => ({...prev, desgaste: v, erro: null}))
              }
            />

            {erro && (
              <Section variant="muted" padding={3}>
                <HStack gap={2} vAlign="center">
                  <StatusDot variant="error" label="Erro nos parâmetros" />
                  <Text type="supporting">{erro}</Text>
                </HStack>
              </Section>
            )}

            <HStack gap={3} wrap="wrap">
              <Button
                type="submit"
                label={carregando ? 'Analisando…' : 'Analisar parâmetros'}
                variant="primary"
                icon={<Icon icon={Cpu} size="sm" />}
                isLoading={carregando}
                isDisabled={!opDisponivel || carregando}
              />
              <Button
                type="button"
                label="Restaurar padrão"
                variant="secondary"
                icon={<Icon icon={RotateCcw} size="sm" />}
                onClick={restaurarPadrao}
              />
            </HStack>

            <Collapsible trigger="Testar com cenários de exemplo" defaultIsOpen={false}>
              <HStack gap={2} wrap="wrap" paddingBlockStart={2}>
                {CENARIOS_USINAGEM.map((cenario) => (
                  <Button
                    key={cenario.label}
                    type="button"
                    size="sm"
                    variant="secondary"
                    label={cenario.label}
                    onClick={() => aplicarCenario(cenario)}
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
              <Heading level={2}>Resultado operacional</Heading>
            </HStack>
            <Token label="AI4I 2020" color="teal" size="sm" />
          </HStack>

          {!resultado ? (
            <Section variant="muted" padding={5}>
              <VStack gap={2} hAlign="center">
                <Heading level={3} justify="center">
                  Nenhuma condição operacional analisada
                </Heading>
                <Text type="supporting" color="secondary" justify="center">
                  Ajuste os parâmetros ao lado e clique em Analisar parâmetros.
                </Text>
              </VStack>
            </Section>
          ) : (
            <>
              <VStack gap={2}>
                {statusMeta && (
                  <HStack gap={2} vAlign="center" wrap="wrap">
                    <StatusDot variant={statusMeta.dotVariant} label={statusMeta.label} />
                    <Token label={statusMeta.label} color={statusMeta.tokenColor} size="sm" />
                  </HStack>
                )}
                <HStack gap={2} vAlign="center">
                  <Icon icon={Activity} color="accent" size="md" />
                  <Heading level={3}>{resultado.categoria}</Heading>
                </HStack>
                <Text type="supporting" color="secondary">
                  Módulo restrito ao modelo calibrado na base AI4I 2020 (fresamento industrial
                  sintético).
                </Text>
              </VStack>

              <Text color="secondary">{resultado.explicacao}</Text>

              {avisosDominio.length > 0 && (
                <Section variant="muted" padding={3}>
                  <VStack gap={2}>
                    <Text type="label" weight="semibold">
                      Alertas de domínio do modelo
                    </Text>
                    <List density="compact" hasDividers>
                      {avisosDominio.map((av) => (
                        <ListItem key={av} label={<Text display="block">{av}</Text>} />
                      ))}
                    </List>
                  </VStack>
                </Section>
              )}

              {gf && (
                <MetadataList columns={2} title="Grandezas físicas calculadas">
                  <MetadataListItem label="Potência mecânica (P = τ·ω)">
                    {`${gf.potencia_w.toLocaleString('pt-BR')} W (${gf.potencia_kw.toLocaleString('pt-BR')} kW)`}
                  </MetadataListItem>
                  <MetadataListItem label="Gradiente térmico (ΔT)">
                    {`${gf.delta_temp_k.toLocaleString('pt-BR')} K`}
                  </MetadataListItem>
                  <MetadataListItem label="Esforço acumulado (τ·desgaste)">
                    {`${gf.sobreesforco_nm_min.toLocaleString('pt-BR')} N·m·min`}
                  </MetadataListItem>
                  <MetadataListItem label="Velocidade angular (ω)">
                    {`${gf.velocidade_angular_rad_s.toLocaleString('pt-BR')} rad/s`}
                  </MetadataListItem>
                </MetadataList>
              )}

              {evidencias.length > 0 && (
                <VStack gap={2}>
                  <Heading level={4}>O que verificar</Heading>
                  <List density="compact" hasDividers>
                    {evidencias.map((item) => (
                      <ListItem key={item} label={<Text display="block">{item}</Text>} />
                    ))}
                  </List>
                </VStack>
              )}

              <Divider />

              <Collapsible trigger="Sobre esta análise" defaultIsOpen={false}>
                <VStack gap={4} paddingBlockStart={2}>
                  {resultado.risco_falha !== null && resultado.risco_falha !== undefined && (
                    <ProgressBar
                      label="Probabilidade estimada de falha geral"
                      value={Math.round(resultado.risco_falha * 100)}
                      max={100}
                      hasValueLabel
                    />
                  )}

                  {distribuicao.length > 0 && (
                    <VStack gap={3}>
                      <Text type="label" weight="semibold">
                        Probabilidade por modo físico
                      </Text>
                      {distribuicao.map((item) => (
                        <ProgressBar
                          key={item.classe}
                          label={item.rotulo}
                          value={Math.round(item.probabilidade * 100)}
                          max={100}
                          hasValueLabel
                        />
                      ))}
                    </VStack>
                  )}

                  {regras.length > 0 && (
                    <VStack gap={2}>
                      <Text type="label" weight="semibold">
                        Critérios de referência (base sintética AI4I 2020)
                      </Text>
                      <List density="compact" hasDividers>
                        {regras.map((regra) => (
                          <ListItem key={regra} label={<Text display="block">{regra}</Text>} />
                        ))}
                      </List>
                    </VStack>
                  )}

                  <VStack gap={1}>
                    <Text type="label" weight="semibold">
                      Escopo e validação
                    </Text>
                    <Text type="supporting" color="secondary">
                      {resultado.aviso}
                    </Text>
                    <Text type="supporting" color="secondary">
                      Modelo multirrótulo de Floresta Aleatória calibrada treinado em 7.000
                      registros sem vazamento de rótulos de saída (Machine failure, TWF, HDF, PWF,
                      OSF, RNF) e validado em 1.500 registros de holdout.
                    </Text>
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
