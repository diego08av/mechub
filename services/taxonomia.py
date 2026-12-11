"""Taxonomia de áreas, equipamentos, componentes, sintomas, fluidos e condições (MecânicaIA 0.3).

Regras de honestidade:
- Área/equipamento NÃO são classes de falha. São contexto do relato.
- Sintoma canônico mapeia para UMA classe do FMC apenas quando a correspondência é semântica e direta;
  caso contrário `classe_fmc` é None (ex.: ruído, contaminação: existem na fonte, mas não são oferecidas).
- Os níveis de suporte por equipamento NÃO são definidos à mão: vêm de `resultados/inventario_cobertura.json`
  (gerado por services/inventario.py a partir dos dados reais).
"""
import json
import unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def sem_acentos(texto):
    return ''.join(c for c in unicodedata.normalize('NFD', texto.lower()) if unicodedata.category(c) != 'Mn')


# Equipamentos: termos PT (já sem acento) para interpretar o relato e termos EN para medir cobertura nas fontes.
EQUIPAMENTOS = {
    'motor': {'nome': 'Motor', 'area': 'rotativas', 'pt': ['motor', 'motores', 'motor eletrico'], 'en': ['motor', 'engine']},
    'bomba': {'nome': 'Bomba', 'area': 'rotativas', 'pt': ['bomba', 'bombas', 'motobomba', 'eletrobomba'], 'en': ['pump']},
    'ventilador': {'nome': 'Ventilador', 'area': 'rotativas', 'pt': ['ventilador', 'ventiladores', 'exaustor', 'soprador', 'ventoinha'], 'en': ['fan', 'blower']},
    'compressor': {'nome': 'Compressor', 'area': 'rotativas', 'pt': ['compressor', 'compressores'], 'en': ['compressor']},
    'redutor': {'nome': 'Redutor', 'area': 'rotativas', 'pt': ['redutor', 'redutores', 'caixa de reducao', 'caixa de engrenagens', 'motorredutor'], 'en': ['gearbox', 'gear box', 'reducer', 'speed reducer']},
    'rolamento': {'nome': 'Rolamento', 'area': 'transmissao', 'pt': ['rolamento', 'rolamentos', 'mancal', 'mancais'], 'en': ['bearing']},
    'engrenagem': {'nome': 'Engrenagem', 'area': 'transmissao', 'pt': ['engrenagem', 'engrenagens', 'pinhao', 'coroa'], 'en': ['gear', 'pinion', 'sprocket']},
    'acoplamento': {'nome': 'Acoplamento', 'area': 'transmissao', 'pt': ['acoplamento', 'acoplamentos', 'luva de acoplamento'], 'en': ['coupling']},
    'correia_polia': {'nome': 'Correia e polia', 'area': 'transmissao', 'pt': ['correia', 'correias', 'polia', 'polias'], 'en': ['belt', 'pulley']},
    'bomba_hidraulica': {'nome': 'Bomba hidráulica', 'area': 'fluidica', 'pt': ['bomba hidraulica', 'bomba do hidraulico', 'unidade hidraulica', 'central hidraulica'], 'en': ['hydraulic pump', 'hydraulic power']},
    'valvula': {'nome': 'Válvula', 'area': 'fluidica', 'pt': ['valvula', 'valvulas', 'solenoide', 'registro'], 'en': ['valve', 'solenoid']},
    'cilindro': {'nome': 'Cilindro', 'area': 'fluidica', 'pt': ['cilindro', 'cilindros', 'atuador', 'pistao'], 'en': ['cylinder', 'ram', 'actuator']},
    'tubulacao': {'nome': 'Tubulação', 'area': 'fluidica', 'pt': ['tubulacao', 'tubulacoes', 'tubo', 'tubos', 'mangueira', 'mangueiras', 'linha', 'duto'], 'en': ['pipe', 'pipeline', 'hose', 'line', 'duct']},
    'nao_identificado': {'nome': 'Equipamento não identificado', 'area': 'geral', 'pt': [], 'en': []},
}

AREAS = {
    'rotativas': {'nome': 'Máquinas rotativas', 'descricao': 'Motores, bombas, ventiladores, compressores e redutores.'},
    'transmissao': {'nome': 'Rolamentos e transmissão mecânica', 'descricao': 'Rolamentos, engrenagens, acoplamentos, correias e polias.'},
    'fluidica': {'nome': 'Sistemas hidráulicos e pneumáticos', 'descricao': 'Bombas hidráulicas, válvulas, cilindros e tubulações.'},
    'geral': {'nome': 'Ocorrências mecânicas gerais', 'descricao': 'Equipamento não identificado ou ocorrência classificável pelo modelo geral.'},
}

# Sintomas canônicos. `pt`: expressões (sem acento) que ativam o sintoma; `classe_fmc`: classe do classificador (ou None);
# `en`: frase inglesa usada pela estratégia A (tradução) para consultar o classificador treinado em inglês.
SINTOMAS = {
    'vazamento': {'nome': 'Vazamento', 'classe_fmc': 'Leaking', 'en': 'leaking',
                  'pt': ['vazamento', 'vazamentos', 'vazando', 'vazar', 'vaza', 'vazou', 'pingando', 'pinga', 'pingo', 'pingos', 'gotejando', 'goteja', 'gotejamento', 'escorrendo', 'minando', 'derramando', 'porejando', 'suando oleo', 'perdendo oleo', 'perdendo agua', 'perdendo fluido', 'baixando oleo', 'consumindo oleo', 'baixando agua', 'sumindo agua']},
    'superaquecimento': {'nome': 'Superaquecimento', 'classe_fmc': 'Overheating', 'en': 'running hot overheating',
                         'pt': ['superaquecimento', 'superaquecendo', 'superaqueceu', 'superaquece', 'aquecimento', 'aquecendo', 'aquecendo muito', 'aquece', 'esquentando', 'esquenta', 'esquentou', 'esquentamento', 'muito quente', 'quente demais', 'quente pra caramba', 'quente para caramba', 'pelando', 'fervendo', 'ferve', 'temperatura alta', 'temperatura elevada', 'temperatura aumentou', 'temperatura subiu', 'temperatura subindo', 'queimando de quente']},
    'vibracao': {'nome': 'Vibração', 'classe_fmc': 'Vibration', 'en': 'vibrating vibration',
                 'pt': ['vibracao', 'vibracoes', 'vibrando', 'vibra', 'vibrou', 'trepidando', 'trepidacao', 'tremendo', 'treme', 'tremor', 'balancando', 'sacudindo', 'chacoalhando', 'desbalanceado', 'desbalanceamento']},
    'ruido': {'nome': 'Ruído', 'classe_fmc': None, 'en': 'noise',
              'pt': ['ruido', 'ruidos', 'ruido anormal', 'barulho', 'barulho estranho', 'barulhento', 'barulhos', 'estalando', 'estalo', 'chiando', 'chiado', 'rangendo', 'range', 'zumbindo', 'zumbido', 'batendo', 'batida', 'assobiando', 'gemendo']},
    'falha_partida': {'nome': 'Falha de partida', 'classe_fmc': 'Failure to start on demand', 'en': 'failure to start will not start',
                      'pt': ['nao liga', 'nao esta ligando', 'nao parte', 'nao da partida', 'nao quer pegar', 'nao pega', 'nao arranca', 'nao inicia', 'nao quer ligar', 'nao quer partir', 'nao consegue partir', 'nao liga mais', 'falha na partida', 'falha de partida', 'nao responde ao ligar']},
    'pane': {'nome': 'Pane / parada', 'classe_fmc': 'Breakdown', 'en': 'breakdown broken down unserviceable',
             'pt': ['parou', 'parada', 'parado', 'pifou', 'pifada', 'morreu', 'apagou', 'desligou sozinho', 'desligando sozinho', 'apagou em movimento', 'morreu em movimento', 'motor apagou', 'fundiu', 'nao funciona', 'nao esta funcionando', 'nao funcionando', 'fora de operacao', 'fora de servico', 'quebrada', 'pane', 'deu pau', 'parou de funcionar', 'parando do nada', 'precisa de reparo']},
    'entupimento': {'nome': 'Entupimento / obstrução', 'classe_fmc': 'Plugged / choked', 'en': 'blocked plugged choked',
                    'pt': ['entupido', 'entupida', 'entupindo', 'entupimento', 'entupiu', 'obstruido', 'obstruida', 'obstrucao', 'bloqueado', 'bloqueada', 'bloqueio', 'colmatado', 'tapado', 'tapada', 'sujo de mais']},
    'dano_estrutural': {'nome': 'Dano estrutural', 'classe_fmc': 'Structural deficiency', 'en': 'cracked broken worn damaged',
                        'pt': ['trincado', 'trincada', 'trinca', 'rachado', 'rachada', 'rachadura', 'quebrado', 'quebrou', 'corroido', 'corroida', 'corrosao', 'ferrugem', 'enferrujado', 'enferrujada', 'deformado', 'deformada', 'empenado', 'empenada', 'desgastado', 'desgastada', 'desgaste', 'amassado', 'furado', 'furada', 'fissura', 'fissurado', 'danificado', 'danificada', 'espanado', 'lascado']},
    'eletrica': {'nome': 'Falha elétrica', 'classe_fmc': 'Electrical', 'en': 'electrical fault short circuit tripping',
                 'pt': ['curto', 'curto circuito', 'curto-circuito', 'fusivel queimado', 'queimou o fusivel', 'disjuntor desarmando', 'disjuntor desarma', 'desarmando', 'desarmou', 'sem energia', 'sem tensao', 'queimou', 'queimado', 'faisca', 'faiscando', 'choque', 'choque eletrico', 'fuga de corrente', 'aterramento', 'sobrecorrente', 'rele queimado', 'fio solto']},
    'leitura_anormal': {'nome': 'Leitura anormal de instrumento', 'classe_fmc': 'Abnormal instrument reading', 'en': 'incorrect reading abnormal reading',
                        'pt': ['leitura errada', 'leitura incorreta', 'leitura falsa', 'marcando errado', 'marcando errada', 'sem leitura', 'leitura oscilando', 'indicador errado', 'indicando errado', 'descalibrado', 'sensor falhando', 'sensor com defeito', 'valor estranho', 'mostrando valor errado', 'luz de injecao', 'luz do oleo', 'luz de temperatura', 'luz de alerta', 'alarme no painel']},
    'baixo_desempenho': {'nome': 'Baixo desempenho', 'classe_fmc': 'Low output', 'en': 'underperforming slow not efficient',
                         'pt': ['pouca vazao', 'baixa vazao', 'vazao baixa', 'pressao baixa', 'baixa pressao', 'pouca pressao', 'nao rende', 'nao esta rendendo', 'nao rendendo', 'perdeu rendimento', 'rendimento baixo', 'baixo rendimento', 'sem forca', 'perdendo forca', 'perdeu forca', 'perdendo potencia', 'perdeu potencia', 'perda de potencia', 'potencia reduzida', 'engasgando', 'rateando', 'falhando cilindros', 'oscilando marcha lenta', 'modo de emergencia', 'fraco', 'fraca', 'lento', 'lenta', 'devagar']},
    'falha_atuacao': {'nome': 'Falha de atuação / travamento', 'classe_fmc': 'Fail to function', 'en': 'sticking stuck stiff will not open',
                      'pt': ['travado', 'travada', 'travando', 'travou', 'emperrado', 'emperrada', 'emperrou', 'preso', 'presa', 'agarrado', 'agarrada', 'nao abre', 'nao fecha', 'nao atua', 'nao gira', 'nao movimenta', 'nao responde', 'nao se move']},
    'problema_menor': {'nome': 'Problema menor em serviço', 'classe_fmc': 'Minor in-service problems', 'en': 'loose needs adjustment needs lubrication',
                       'pt': ['solto', 'solta', 'soltando', 'folga', 'folgado', 'folgada', 'frouxo', 'frouxa', 'precisa de ajuste', 'precisa ajustar', 'precisa regular', 'desalinhado', 'desalinhada', 'precisa de lubrificacao', 'precisa lubrificar', 'falta de graxa', 'falta de lubrificacao', 'precisa de manutencao', 'precisa apertar', 'desregulado', 'desregulada']},
    'contaminacao': {'nome': 'Contaminação', 'classe_fmc': None, 'en': 'contamination',
                     'pt': ['contaminado', 'contaminada', 'contaminacao', 'agua no oleo', 'oleo sujo', 'oleo contaminado', 'impureza', 'impurezas']},
}

COMPONENTES = {
    'vedacao': ('vedação', ['vedacao', 'vedacoes', 'selo', 'selos', 'gaxeta', 'junta', 'o-ring', 'oring', 'retentor'], 'seal'),
    'eixo': ('eixo', ['eixo', 'eixos', 'arvore'], 'shaft'),
    'mancal': ('mancal', ['mancal', 'mancais'], 'bearing housing'),
    'rolamento': ('rolamento', ['rolamento', 'rolamentos'], 'bearing'),
    'correia': ('correia', ['correia', 'correias'], 'belt'),
    'polia': ('polia', ['polia', 'polias'], 'pulley'),
    'engrenagem': ('engrenagem', ['engrenagem', 'engrenagens', 'pinhao', 'coroa'], 'gear'),
    'acoplamento': ('acoplamento', ['acoplamento', 'acoplamentos'], 'coupling'),
    'rotor': ('rotor/pás', ['rotor', 'helice', 'palheta', 'palhetas', 'pas', 'impelidor', 'impeller'], 'impeller'),
    'enrolamento': ('enrolamento/bobina', ['enrolamento', 'bobina', 'bobinas', 'estator'], 'winding'),
    'carcaca': ('carcaça', ['carcaca', 'carcacas', 'caixa', 'tampa', 'tampas', 'flange', 'flanges'], 'casing'),
    'filtro': ('filtro', ['filtro', 'filtros'], 'filter'),
    'valvula': ('válvula', ['valvula', 'valvulas', 'solenoide'], 'valve'),
    'mangueira': ('mangueira', ['mangueira', 'mangueiras'], 'hose'),
    'tubo': ('tubo/tubulação', ['tubo', 'tubos', 'tubulacao', 'tubulacoes', 'duto'], 'pipe'),
    'conexao': ('conexão', ['conexao', 'conexoes', 'uniao', 'niple', 'engate'], 'fitting'),
    'cilindro_comp': ('cilindro/haste', ['haste', 'hastes', 'pistao', 'camisa'], 'cylinder rod'),
    'sensor': ('sensor', ['sensor', 'sensores', 'transdutor', 'termopar'], 'sensor'),
    'manometro': ('manômetro', ['manometro', 'manometros', 'indicador', 'termometro', 'medidor'], 'gauge'),
    'painel': ('painel/comando', ['painel', 'quadro', 'clp', 'inversor', 'contator', 'rele', 'disjuntor', 'fusivel'], 'panel'),
    'cabo': ('cabo/fiação', ['cabo', 'cabos', 'fio', 'fios', 'fiacao', 'terminal'], 'cable'),
    'parafuso': ('parafuso/fixação', ['parafuso', 'parafusos', 'porca', 'porcas', 'fixacao', 'base', 'suporte'], 'bolt'),
    'cabecote_bloco': ('cabeçote/bloco', ['cabecote', 'bloco', 'junta do cabecote', 'pistao', 'biela', 'virabrequim', 'bronzina', 'camisa'], 'cylinder head'),
    'arrefecimento_comp': ('sistema de arrefecimento', ['radiador', 'termostato', 'valvula termostatica', 'bomba dagua', 'bomba de agua', 'reservatorio'], 'radiator'),
    'ignicao_injecao': ('ignição/injeção', ['injetor', 'injetores', 'bico injetor', 'vela', 'velas', 'bobina de ignicao', 'corrente de comando', 'correia dentada'], 'injector'),
}

FLUIDOS = {
    'oleo': ('óleo', ['oleo', 'oleos', 'lubrificante'], 'oil'),
    'agua': ('água', ['agua'], 'water'),
    'graxa': ('graxa', ['graxa'], 'grease'),
    'combustivel': ('combustível', ['combustivel', 'diesel', 'gasolina'], 'fuel'),
    'fluido_hidraulico': ('fluido hidráulico', ['fluido hidraulico', 'oleo hidraulico', 'fluido'], 'hydraulic fluid'),
    'ar': ('ar/gás', ['ar comprimido', 'gas', 'ar'], 'air'),
    'refrigerante': ('refrigerante', ['refrigerante', 'liquido de arrefecimento', 'arrefecimento'], 'coolant'),
}

LOCALIZACOES = {
    'eixo': ['perto do eixo', 'no eixo', 'do eixo', 'lado do eixo', 'regiao do eixo', 'ao redor do eixo'],
    'base': ['na base', 'embaixo', 'debaixo', 'no pe', 'na fundacao'],
    'entrada': ['na entrada', 'sucao', 'na succao', 'lado da sucao'],
    'saida': ['na saida', 'descarga', 'lado da descarga'],
    'conexao': ['na conexao', 'na uniao', 'no flange', 'no engate', 'na rosca'],
    'carcaca': ['na carcaca', 'na tampa', 'na caixa'],
    'acionamento': ['lado do acionamento', 'lado do motor', 'lado acoplado'],
}

CONDICOES = {
    'partida': ['na partida', 'ao ligar', 'ao partir', 'quando liga', 'quando parte', 'ao dar partida'],
    'carga': ['em carga', 'com carga', 'sob carga', 'carregado'],
    'sem_carga': ['sem carga', 'a vazio', 'em vazio'],
    'marcha_lenta': ['marcha lenta', 'em marcha lenta', 'em ponto morto'],
    'alta_rotacao': ['em alta rotacao', 'em rotacao alta', 'em alta velocidade', 'acelerado'],
    'intermitente': ['as vezes', 'de vez em quando', 'intermitente', 'esporadico'],
    'continuo': ['o tempo todo', 'sempre', 'constante', 'direto', 'continuamente'],
    'subito': ['de repente', 'do nada', 'subitamente', 'de uma hora para outra'],
    'gradual': ['aos poucos', 'gradualmente', 'foi piorando', 'cada dia pior'],
}

# Perguntas úteis por sintoma (nível D). São roteiro de investigação, não diagnóstico.
PERGUNTAS = {
    'vazamento': ['Qual fluido está vazando (óleo, água, fluido hidráulico, combustível)?',
                  'Onde exatamente aparece (vedação do eixo, conexão, tampa, carcaça)?',
                  'O vazamento é gotejamento contínuo, só com a máquina em operação ou só parada?',
                  'Há queda de nível ou de pressão associada?'],
    'superaquecimento': ['Qual a temperatura medida (e a de referência do equipamento)?',
                         'O aquecimento surge com carga elevada, na partida ou continuamente?',
                         'A ventilação/refrigeração está desobstruída e funcionando?',
                         'Há cheiro de queimado, ruído ou vibração junto com o aquecimento?'],
    'vibracao': ['A vibração é constante ou varia com a rotação/carga?',
                 'Em qual ponto é mais intensa (lado do acionamento, mancal, base)?',
                 'Há medição de amplitude/velocidade (mm/s)? Os parafusos de fixação foram verificados?',
                 'Houve troca recente de componente, alinhamento ou balanceamento?'],
    'ruido': ['Como é o ruído (rangido, batida, chiado, zumbido) e quando ocorre?',
              'O ruído muda com a rotação ou com a carga?',
              'Há folga perceptível ou aquecimento no mancal?'],
    'falha_partida': ['Há alimentação elétrica/pressão disponível no momento de partir?',
                      'O equipamento tenta partir (zumbido, rotação lenta) ou não responde?',
                      'Algum dispositivo de proteção (disjuntor, térmico) desarma?'],
    'pane': ['A parada foi súbita ou precedida de outros sintomas?',
             'Há alarme, proteção atuada ou código de falha?',
             'O que mudou antes da parada (carga, manutenção, condição do processo)?'],
    'entupimento': ['Qual é o material que pode estar obstruindo (sujeira, resíduo, gelo)?',
                    'Há diferença de pressão antes e depois do componente?',
                    'Quando foi a última limpeza/troca do filtro?'],
    'dano_estrutural': ['O dano é visível (trinca, deformação, corrosão)? Em que região?',
                        'Há histórico de sobrecarga, impacto ou fadiga?',
                        'O componente ainda cumpre a função ou há risco de ruptura?'],
    'eletrica': ['Há proteção (disjuntor/fusível) atuando? Em que momento?',
                 'Houve medição de tensão, corrente ou isolamento?',
                 'Há cheiro de queimado ou componentes escurecidos?'],
    'leitura_anormal': ['Qual valor é mostrado e qual era esperado?',
                        'A leitura é fixa, oscilante ou fora de escala?',
                        'O instrumento foi conferido contra uma referência?'],
    'baixo_desempenho': ['Qual grandeza caiu (vazão, pressão, rotação, potência) e quanto?',
                         'Quando começou a queda e houve mudança no processo?',
                         'Filtros, folgas internas e alimentação foram verificados?'],
    'falha_atuacao': ['O movimento não ocorre ou ocorre parcialmente?',
                      'Há comando/pressão/energia chegando ao atuador?',
                      'Há indícios de emperramento mecânico, sujeira ou falta de lubrificação?'],
    'problema_menor': ['O que está solto/desajustado e há risco para outros componentes?',
                       'Quando foi a última lubrificação/reaperto?'],
    'contaminacao': ['Qual o contaminante (água, partículas) e a origem provável?'],
}

# Hipóteses técnicas iniciais de inspeção por sintoma (nunca são causas comprovadas).
HIPOTESES = {
    'vazamento': [
        'Desgaste, ressecamento ou dano em vedações, selos mecânicos, gaxetas ou retentores.',
        'Folga de aperto ou assentamento irregular em flanges, conexões e juntas.',
        'Sobrepressão ou vibração excessiva na linha induzindo perda de estanqueidade.',
    ],
    'superaquecimento': [
        'Atrito anormal por falta ou degradação de lubrificação (ou folga insuficiente).',
        'Sobrecarga mecânica, desalinhamento ou restrição na ventilação/refrigeração.',
        'Elevação de corrente em acionamentos elétricos ou atrito interno no conjunto.',
    ],
    'vibracao': [
        'Desbalanceamento residual em partes girantes ou acúmulo irregular de material no rotor.',
        'Desalinhamento entre eixo acionador e acionado ou folga em parafusos da base.',
        'Desgaste em pistas, esferas ou engrenamentos em estágio inicial/avançado.',
    ],
    'ruido': [
        'Folga mecânica, contato intermitente ou lubrificação insuficiente em mancais e rolamentos.',
        'Desalinhamento ou tensão incorreta em correias, polias e acoplamentos.',
        'Cavitação ou passagem turbulenta de fluido em bombas e válvulas.',
    ],
    'falha_partida': [
        'Ausência ou queda na alimentação elétrica, comando ou pressão de acionamento.',
        'Atuação de dispositivo de proteção (relé térmico, disjuntor) antes ou durante a partida.',
        'Travamento mecânico do rotor ou carga inicial acima da capacidade de partida.',
    ],
    'pane': [
        'Ruptura ou colapso de componente crítico de transmissão, acionamento ou vedação.',
        'Interrupção por proteção de segurança após sobrecarga, aquecimento ou falha elétrica.',
    ],
    'entupimento': [
        'Acúmulo de partículas, borra ou incrustações em filtros, válvulas ou passagens estreitas.',
        'Falta de limpeza/troca periódica de elemento filtrante na sucção ou linha.',
    ],
    'dano_estrutural': [
        'Fadiga por esforço cíclico, vibração prolongada ou impacto mecânico localizado.',
        'Corrosão química/atmosférica ou desalinhamento gerando tensão excessiva na estrutura.',
    ],
    'eletrica': [
        'Falha de isolamento, conexão frouxa ou sobrecarga térmica em cabos, bornes e bobinas.',
        'Atuação de proteção elétrica por curto-circuito ou pico de corrente sob carga.',
    ],
    'leitura_anormal': [
        'Desvio de calibração, obstrução na tomada de pressão ou falha do elemento sensor.',
        'Mau contato, ruído no cabo de sinal ou falha na placa/indicador de painel.',
    ],
    'baixo_desempenho': [
        'Restrição na sucção/alimentação, filtro parcialmente obstruído ou perda de estanqueidade interna.',
        'Escorregamento de correias, desgaste em impelidor/palhetas ou queda de rotação na entrada.',
    ],
    'falha_atuacao': [
        'Emperramento mecânico por sujeira, corrosão ou empenamento de haste/guia.',
        'Falta de pressão pneumática/hidráulica, comando elétrico ou lubrificação no atuador.',
    ],
    'problema_menor': [
        'Afrouxamento gradual de fixações por vibração operacional ou montagem sem torque adequado.',
        'Intervalo de lubrificação, tensionamento de correia ou alinhamento vencido.',
    ],
    'contaminacao': [
        'Vedação danificada permitindo ingresso de água, poeira ou fluido externo no lubrificante.',
        'Degradação do filtro ou falha em respiro/trocador de calor misturando fluidos.',
    ],
}

# Variáveis opcionais específicas para Motor (Opção 1), apoiadas nos padrões observados no NHTSA ODI Engine.
VARIAVEIS_MOTOR = {
    'subsistema': {
        'rotulo': 'Subsistema do motor',
        'opcoes': [
            {'id': 'nao_informado', 'nome': 'Não especificado'},
            {'id': 'arrefecimento', 'nome': 'Arrefecimento e temperatura'},
            {'id': 'lubrificacao', 'nome': 'Lubrificação e pressão de óleo'},
            {'id': 'partida_eletrica', 'nome': 'Partida, elétrica e ignição'},
            {'id': 'combustao_forca', 'nome': 'Alimentação, combustão e força'},
            {'id': 'conjunto_interno', 'nome': 'Conjunto móvel interno (bloco, cabeçote, eixo, mancais)'},
        ],
    },
    'condicao': {
        'rotulo': 'Momento da ocorrência',
        'opcoes': [
            {'id': 'nao_informado', 'nome': 'Não especificado'},
            {'id': 'partida', 'nome': 'Na partida (frio ou quente)'},
            {'id': 'marcha_lenta', 'nome': 'Em marcha lenta / a vazio'},
            {'id': 'sob_carga', 'nome': 'Sob carga / em aceleração'},
            {'id': 'continuo', 'nome': 'Contínuo em operação'},
        ],
    },
    'indicio': {
        'rotulo': 'Indício associado',
        'opcoes': [
            {'id': 'nenhum', 'nome': 'Nenhum indício adicional'},
            {'id': 'alerta_painel', 'nome': 'Luz ou alarme ativo no painel'},
            {'id': 'apagamento', 'nome': 'Apagou ou desligou sozinho'},
            {'id': 'fumaca_odor', 'nome': 'Fumaça ou cheiro de queimado'},
            {'id': 'queda_nivel', 'nome': 'Queda de nível (óleo ou refrigerante)'},
        ],
    },
}

HIPOTESES_MOTOR = {
    'arrefecimento': [
        'Vazamento interno ou externo de líquido refrigerante (junta do cabeçote, radiador, mangueiras ou bomba d’água).',
        'Válvula termostática travada fechada, presença de ar no circuito ou falha no eletroventilador de arrefecimento.',
        'Obstrução no fluxo do radiador ou troca térmica insuficiente sob carga prolongada.',
    ],
    'lubrificacao': [
        'Consumo excessivo de óleo por desgaste de anéis, retentores de válvulas ou respiro do cárter.',
        'Vazamento em juntas/retentores ou restrição no pescador/bomba de óleo reduzindo a pressão do circuito.',
        'Degradação do lubrificante por superaquecimento ou contaminação por combustível/refrigerante.',
    ],
    'partida_eletrica': [
        'Falha de alimentação, bateria descarregada, queda de tensão ou mau contato em cabos e aterramento.',
        'Defeito em motor de arranque, relés, bobinas de ignição ou atuação de proteção elétrica.',
        'Erro de leitura em sensores de posição (rotação/fase) impedindo ignição ou liberação da partida.',
    ],
    'combustao_forca': [
        'Falha de mistura ou injeção (bicos injetores, filtro obstruído, bomba de alimentação ou falha de ignição).',
        'Perda de compressão em cilindro, entrada falsa de ar ou acionamento do modo de segurança pela central.',
        'Risco de apagamento súbito (stall) sob redução de marcha ou desaceleração por falha no controle de marcha lenta.',
    ],
    'conjunto_interno': [
        'Folga excessiva em bronzinas, mancais, pinos de pistão ou desgaste em tuchos e comando de válvulas.',
        'Desgaste ou folga no conjunto de sincronismo (corrente/tensionador ou engrenagens), gerando batida ou ruído metálico.',
        'Desbalanceamento, empenamento ou fadiga em eixo/acoplamento transmitindo vibração severa à estrutura.',
    ],
    'apagamento': [
        'Corte súbito de combustível/injeção ou falha elétrica intermitente no comando durante operação.',
        'Travamento parcial por falta de lubrificação ou proteção térmica atuando por superaquecimento.',
    ],
    'fumaca_odor': [
        'Queima ou contato de óleo/fluido sobre superfícies quentes do bloco ou escape.',
        'Sobreaquecimento de enrolamentos, correias patinando ou sobrecarga térmica prolongada.',
    ],
    'queda_nivel': [
        'Perda contínua de óleo ou fluido refrigerante por vedação externa, junta de cabeçote ou consumo na combustão.',
    ],
}

PERGUNTAS_MOTOR = {
    'arrefecimento': [
        'O nível do líquido de arrefecimento no reservatório baixou ou há sinais de mistura com óleo?',
        'O eletroventilador entra em funcionamento quando a temperatura sobe e o retorno ao radiador está uniforme?',
    ],
    'lubrificacao': [
        'Há queda perceptível no nível de óleo na vareta/visor entre trocas ou acendimento da luz de pressão de óleo?',
        'Observa-se vazamento visível na região inferior/retentores ou fumaça azulada pelo escape?',
    ],
    'partida_eletrica': [
        'O motor gira normalmente na partida sem pegar ou não há resposta elétrica do motor de arranque?',
        'A tensão da bateria/alimentação foi medida antes e durante a tentativa de partida?',
    ],
    'combustao_forca': [
        'Há códigos de falha armazenados no módulo/painel ou oscilação de rotação em marcha lenta?',
        'A perda de força ocorre de forma contínua ou entra repentinamente em modo de proteção?',
    ],
    'conjunto_interno': [
        'O ruído/vibração acompanha o aumento da rotação do motor (batida seca/metálica) ou aparece só a frio?',
        'Foram encontradas limalhas metálicas ou alteração de viscosidade na inspeção do óleo/filtro?',
    ],
}


def carregar_suporte():
    """Níveis de suporte gerados pelo inventário (dados reais). Vazio se o inventário não foi executado."""
    caminho = ROOT / 'resultados' / 'inventario_cobertura.json'
    if caminho.is_file():
        return json.loads(caminho.read_text(encoding='utf-8')).get('suporte_equipamentos', {})
    return {}


def catalogo_para_interface():
    suporte = carregar_suporte()
    areas = []
    for aid, a in AREAS.items():
        equips = []
        for eid, e in EQUIPAMENTOS.items():
            if e['area'] != aid:
                continue
            s = suporte.get(eid, {'nivel': 'indefinido', 'descricao': 'Inventário não executado.'})
            equips.append({
                'id': eid,
                'nome': e['nome'],
                'nivel': s['nivel'],
                'descricao': s['descricao'],
                'selecionavel': s['nivel'] != 'futuro',
                'registros_fmc_treino_dev': s.get('registros_fmc_treino_dev', 0),
                'mencoes_maintie_gold': s.get('mencoes_maintie_gold', 0),
                'mencoes_maintie_silver': s.get('mencoes_maintie_silver', 0),
                'mencoes_logbook': s.get('mencoes_logbook', 0),
                'mencoes_nhtsa_engine': s.get('mencoes_nhtsa_engine', 0),
                'modulo_quantitativo_relacionado': s.get('modulo_quantitativo_relacionado'),
            })
        areas.append({'id': aid, 'nome': a['nome'], 'descricao': a['descricao'], 'equipamentos': equips})
    return areas
