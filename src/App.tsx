import {useCallback, useEffect, useRef, useState, type CSSProperties} from 'react';
import {Activity, Cog, Cpu, FileText} from 'lucide-react';
import {AppShell} from '@astryxdesign/core/AppShell';
import {Button} from '@astryxdesign/core/Button';
import {Card} from '@astryxdesign/core/Card';
import {Center} from '@astryxdesign/core/Center';
import {Divider} from '@astryxdesign/core/Divider';
import {Heading} from '@astryxdesign/core/Heading';
import {Icon} from '@astryxdesign/core/Icon';
import {HStack, VStack} from '@astryxdesign/core/Layout';
import {Section} from '@astryxdesign/core/Section';
import {
  SideNav,
  SideNavHeading,
  SideNavItem,
  SideNavSection,
} from '@astryxdesign/core/SideNav';
import {StatusDot} from '@astryxdesign/core/StatusDot';
import {Text} from '@astryxdesign/core/Text';
import {Theme} from '@astryxdesign/core/theme';
import {Token} from '@astryxdesign/core/Token';
import {
  fetchCatalogoEquipamentos,
  fetchEstadoOperacional,
  fetchEstadoTextual,
  type AreaCatalogo,
  type AssistenteIaStatus,
  type VariaveisMotorCatalogo,
} from './api/mechubApi';
import {
  fetchEstadoVibracao,
  fetchExemplosVibracao,
  type EstadoVibracaoResponse,
  type ExemploVibracao,
} from './api/vibrationApi';
import {defaultThemeSlug, themes} from './astryx-themes';
import {
  createInitialMachiningState,
  MachiningDiagnosis,
  type MachiningState,
} from './components/MachiningDiagnosis';
import {
  createInitialTextDiagnosisState,
  TextDiagnosis,
  type TextDiagnosisState,
} from './components/TextDiagnosis';
import {
  createInitialVibrationState,
  VibrationModule,
  type VibrationState,
} from './components/VibrationModule';

type ModuloId = 'textual' | 'operacional' | 'vibracao';

const MODULOS: Record<
  ModuloId,
  {
    title: string;
    subtitle: string;
    icon: typeof FileText;
  }
> = {
  textual: {
    title: 'Análise de relato',
    subtitle: 'Descreva a ocorrência e obtenha a triagem com orientações de inspeção',
    icon: FileText,
  },
  operacional: {
    title: 'Usinagem (AI4I)',
    subtitle: 'Avaliação de parâmetros operacionais em fresamento sintético',
    icon: Cpu,
  },
  vibracao: {
    title: 'Vibração',
    subtitle: 'Sinais de aceleração e frequências em rolamentos',
    icon: Activity,
  },
};

const logoImgStyle: CSSProperties = {
  height: '2.25rem',
  width: 'auto',
  display: 'block',
  objectFit: 'contain',
  mixBlendMode: 'multiply',
};

export default function App() {
  const [aba, setAba] = useState<ModuloId>('textual');
  const [carregandoInicial, setCarregandoInicial] = useState<boolean>(true);
  const [erroGlobal, setErroGlobal] = useState<string | null>(null);
  const [disponivel, setDisponivel] = useState<boolean>(false);
  const [opDisponivel, setOpDisponivel] = useState<boolean>(false);
  const [vibEstado, setVibEstado] = useState<EstadoVibracaoResponse | null>(null);
  const [vibExemplos, setVibExemplos] = useState<ExemploVibracao[]>([]);
  const [categorias, setCategorias] = useState<string[]>([]);
  const [assistenteIa, setAssistenteIa] = useState<AssistenteIaStatus | null>(null);
  const [catalogoAreas, setCatalogoAreas] = useState<AreaCatalogo[]>([]);
  const [variaveisMotor, setVariaveisMotor] = useState<VariaveisMotorCatalogo | null>(null);

  const [textState, setTextState] = useState<TextDiagnosisState>(
    createInitialTextDiagnosisState,
  );
  const [machiningState, setMachiningState] = useState<MachiningState>(
    createInitialMachiningState,
  );
  const [vibrationState, setVibrationState] = useState<VibrationState>(
    createInitialVibrationState,
  );
  const chatSessaoIdRef = useRef<number>(0);

  const carregarServicos = useCallback(async () => {
    setCarregandoInicial(true);
    setErroGlobal(null);

    try {
      const [dadosTexto, dadosCatalogo, dadosOp, dadosVib, listaVibExemplos] =
        await Promise.all([
          fetchEstadoTextual(),
          fetchCatalogoEquipamentos(),
          fetchEstadoOperacional(),
          fetchEstadoVibracao(),
          fetchExemplosVibracao(),
        ]);

      const areas = dadosCatalogo.areas ?? [];
      const iaAtiva = Boolean(dadosTexto.assistente_ia?.disponivel);

      setDisponivel(Boolean(dadosTexto.disponivel));
      setCategorias(dadosTexto.categorias ?? []);
      setAssistenteIa(dadosTexto.assistente_ia ?? null);
      setCatalogoAreas(areas);
      setVariaveisMotor(dadosCatalogo.variaveis_motor ?? null);
      setOpDisponivel(Boolean(dadosOp.disponivel));
      setVibEstado(dadosVib);
      setVibExemplos(listaVibExemplos);

      setTextState((prev) => {
        const areaAlvo =
          areas.find((a) => a.id === prev.areaId) ?? areas[0] ?? null;
        const equipAlvo =
          areaAlvo?.equipamentos.find((e) => e.id === prev.equipId) ??
          areaAlvo?.equipamentos.find((e) => e.selecionavel) ??
          areaAlvo?.equipamentos[0] ??
          null;
        return {
          ...prev,
          areaId: areaAlvo?.id ?? prev.areaId,
          equipId: equipAlvo?.id ?? prev.equipId,
          usarIa: prev.iaEditadaPeloUsuario ? prev.usarIa : iaAtiva,
        };
      });
    } catch (err) {
      const msg =
        err instanceof Error && err.message
          ? err.message
          : 'Não foi possível conectar ao servidor local. Verifique se a aplicação está aberta e tente novamente.';
      setDisponivel(false);
      setOpDisponivel(false);
      setVibEstado(null);
      setVibExemplos([]);
      setAssistenteIa(null);
      setErroGlobal(msg);
      setTextState((prev) => ({
        ...prev,
        usarIa: false,
      }));
    } finally {
      setCarregandoInicial(false);
    }
  }, []);

  useEffect(() => {
    void carregarServicos();
  }, [carregarServicos]);

  const moduloAtual = MODULOS[aba];
  const activeTheme = themes[defaultThemeSlug];

  let rodapeSideNav = 'Conectando ao servidor local...';
  if (!carregandoInicial) {
    if (erroGlobal || !disponivel) {
      rodapeSideNav = 'Servidor indisponível';
    } else if (assistenteIa?.disponivel) {
      rodapeSideNav = 'Modelo local ativo · Gemini pronto';
    } else {
      rodapeSideNav = 'Modelo local ativo · Modo offline';
    }
  }

  return (
    <Theme theme={activeTheme} mode="light">
      <AppShell
        height="fill"
        variant="wash"
        contentPadding={0}
        sideNav={
          <Theme theme={activeTheme} mode="dark">
            <SideNav
              aria-label="Módulos do MecHub"
              collapsible
              header={
                <SideNavHeading
                  heading="MecHub"
                  subheading="Diagnóstico mecânico"
                  icon={<Icon icon={Cog} color="accent" size="md" />}
                />
              }
              footer={
                <Text type="supporting" color="secondary">
                  {rodapeSideNav}
                </Text>
              }
            >
              <SideNavSection title="Módulos">
                <SideNavItem
                  label="Análise de relato"
                  icon={FileText}
                  selectedIcon={FileText}
                  isSelected={aba === 'textual'}
                  onClick={() => setAba('textual')}
                />
                <SideNavItem
                  label="Usinagem (AI4I)"
                  icon={Cpu}
                  selectedIcon={Cpu}
                  isSelected={aba === 'operacional'}
                  onClick={() => setAba('operacional')}
                />
                <SideNavItem
                  label="Vibração"
                  icon={Activity}
                  selectedIcon={Activity}
                  isSelected={aba === 'vibracao'}
                  endContent={
                    !carregandoInicial && !vibEstado?.disponivel ? (
                      <Token label="Indisponível" color="default" size="sm" />
                    ) : undefined
                  }
                  onClick={() => setAba('vibracao')}
                />
              </SideNavSection>
            </SideNav>
          </Theme>
        }
      >
        <Center>
          <Section maxWidth={1200} width="100%" padding={6} variant="transparent">
            <VStack gap={5}>
              <HStack hAlign="between" vAlign="center" wrap="wrap" gap={3}>
                <HStack gap={3} vAlign="center">
                  <Icon icon={moduloAtual.icon} color="accent" size="lg" />
                  <VStack gap={0.5}>
                    <Heading level={1}>{moduloAtual.title}</Heading>
                    <Text type="supporting" color="secondary">
                      {moduloAtual.subtitle}
                    </Text>
                  </VStack>
                </HStack>
                <img
                  src="/static/mechub/mechub-logo.jpg"
                  alt="MecHub — Plataforma inteligente para diagnóstico mecânico"
                  style={logoImgStyle}
                />
              </HStack>

              {erroGlobal && (
                <Card padding={4}>
                  <HStack hAlign="between" vAlign="center" wrap="wrap" gap={3}>
                    <HStack gap={2} vAlign="center">
                      <StatusDot variant="error" label="Servidor indisponível" />
                      <Text>{erroGlobal}</Text>
                    </HStack>
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      label="Tentar reconectar"
                      isLoading={carregandoInicial}
                      onClick={() => void carregarServicos()}
                    />
                  </HStack>
                </Card>
              )}

              {aba === 'textual' && (
                <TextDiagnosis
                  disponivel={disponivel}
                  carregandoInicial={carregandoInicial}
                  categorias={categorias}
                  assistenteIa={assistenteIa}
                  catalogoAreas={catalogoAreas}
                  variaveisMotor={variaveisMotor}
                  state={textState}
                  onStateChange={setTextState}
                  chatSessaoIdRef={chatSessaoIdRef}
                  onNavigate={setAba}
                />
              )}
              {aba === 'operacional' && (
                <MachiningDiagnosis
                  opDisponivel={opDisponivel}
                  state={machiningState}
                  onStateChange={setMachiningState}
                />
              )}
              {aba === 'vibracao' && (
                <VibrationModule
                  disponivel={Boolean(vibEstado?.disponivel)}
                  estado={vibEstado}
                  exemplos={vibExemplos}
                  state={vibrationState}
                  onStateChange={setVibrationState}
                />
              )}

              <VStack gap={3} paddingBlockStart={2}>
                <Divider />
                <HStack hAlign="between" wrap="wrap" gap={2}>
                  <Text type="supporting" color="secondary">
                    MecHub · Plataforma inteligente para diagnóstico mecânico
                  </Text>
                  <Text type="supporting" color="secondary">
                    Ferramenta experimental de apoio à inspeção mecânica — não substitui avaliação
                    por profissional habilitado
                  </Text>
                </HStack>
              </VStack>
            </VStack>
          </Section>
        </Center>
      </AppShell>
    </Theme>
  );
}
