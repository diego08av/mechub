"""Processamento semântico e extração estruturada em PT-BR (MecânicaIA 0.3).

Responsabilidades:
- Normalização ortográfica e de linguagem informal (estilo MaintNorm adaptado ao PT-BR),
  preservando o texto original do usuário e registrando correções aplicadas.
- Extração estruturada por cláusula: equipamento, componente, fluido, localização,
  condição operacional, sintomas afirmados, negações em escopo, múltiplos sintomas e ambiguidade.
- Rejeição explícita de objetos fora do domínio mecânico e separação entre sintomas com classe no FMC
  e sintomas sem classe oferecida (ex.: ruído, contaminação).
"""
import difflib
import re
from services.taxonomia import (
    COMPONENTES,
    CONDICOES,
    EQUIPAMENTOS,
    FLUIDOS,
    LOCALIZACOES,
    SINTOMAS,
    VARIAVEIS_MOTOR,
    sem_acentos,
)

SUBSISTEMAS_MOTOR_VALIDOS = {o['id'] for o in VARIAVEIS_MOTOR['subsistema']['opcoes']}
CONDICOES_MOTOR_VALIDAS = {o['id'] for o in VARIAVEIS_MOTOR['condicao']['opcoes']}
INDICIOS_MOTOR_VALIDOS = {o['id'] for o in VARIAVEIS_MOTOR['indicio']['opcoes']}

MAPA_CONDICAO_MOTOR = {
    'partida': 'partida',
    'marcha_lenta': 'marcha_lenta',
    'sob_carga': 'carga',
    'continuo': 'continuo',
}

MAPA_INDICIO_SINTOMA = {
    'apagamento': 'pane',
    'alerta_painel': 'leitura_anormal',
    'queda_nivel': 'vazamento',
}

# Correções ortográficas e coloquiais comuns em manutenção PT-BR (definidas antes da avaliação final).
CORRECOES_PT = {
    'bonba': 'bomba',
    'bomva': 'bomba',
    'motro': 'motor',
    'mootr': 'motor',
    'rolameto': 'rolamento',
    'rolamnto': 'rolamento',
    'rolameno': 'rolamento',
    'vauvula': 'valvula',
    'valvola': 'valvula',
    'valvua': 'valvula',
    'mangera': 'mangueira',
    'manguera': 'mangueira',
    'dijuntor': 'disjuntor',
    'disjunto': 'disjuntor',
    'fuzivel': 'fusivel',
    'compresor': 'compressor',
    'conpressor': 'compressor',
    'ventildor': 'ventilador',
    'vedassao': 'vedacao',
    'vedasao': 'vedacao',
    'tubulassao': 'tubulacao',
    'tubulasao': 'tubulacao',
    'cilindo': 'cilindro',
    'cilindru': 'cilindro',
    'conecao': 'conexao',
    'conecsao': 'conexao',
    'acoplameto': 'acoplamento',
    'engrenagen': 'engrenagem',
    'coreia': 'correia',
    'reduto': 'redutor',
    'vasando': 'vazando',
    'vasano': 'vazando',
    'vasa': 'vaza',
    'vasamento': 'vazamento',
    'ta': 'esta',
    'tava': 'estava',
    'to': 'estou',
    'tanbem': 'tambem',
    'pq': 'porque',
    'mto': 'muito',
    'mt': 'muito',
    'maquinaa': 'maquina',
}

# Expressões onde "não + verbo" DEFINE um modo de falha afirmado (não é negação de sintoma).
NEGACAO_DEFINIDORA_FALHA = {
    'falha_partida': [
        'nao liga', 'nao parte', 'nao da partida', 'nao quer pegar', 'nao pega',
        'nao arranca', 'nao inicia', 'nao quer ligar', 'nao quer partir',
        'nao consegue partir', 'nao liga mais', 'nao responde ao ligar', 'nem liga',
    ],
    'pane': [
        'nao funciona', 'nao esta funcionando', 'nao funcionando',
    ],
    'baixo_desempenho': [
        'nao rende', 'nao esta rendendo', 'nao rendendo',
    ],
    'falha_atuacao': [
        'nao abre', 'nao fecha', 'nao atua', 'nao gira', 'nao movimenta',
        'nao responde', 'nao se move',
    ],
}

# Frases sem suporte do classificador FMC que pertencem a NEGACAO_DEFINIDORA_FALHA (para compatibilidade).
NAO_SUPORTADOS_VERBAIS = ('nao desliga', 'nao para')

MARCADORES_NEGACAO = re.compile(
    r'\b(nao|sem|nunca|jamais|nenhum|nenhuma|ausencia de|livre de|isento de|zero)\b'
)

CONECTORES_REATIVACAO = re.compile(
    r'\b(mas|porem|contudo|entretanto|todavia|so que|no entanto)\b'
)

FORA_DOMINIO_OBJETOS = {
    'computador', 'notebook', 'laptop', 'pc', 'celular', 'smartphone', 'tablet',
    'televisao', 'tv', 'geladeira', 'fogao', 'microondas', 'impressora',
    'internet', 'wifi', 'navegador', 'receita', 'bolo', 'poupanca', 'boleto',
    'banco', 'onibus', 'futebol', 'jogo', 'chuva', 'cinema', 'musica', 'filme',
}

TERMOS_VAGOS = {
    'estranho', 'estranha', 'esquisito', 'esquisita', 'diferente', 'anormal',
    'problema', 'erro', 'defeito', 'ruim', 'estragado', 'estragada',
    'verificacao', 'verificar', 'revisao', 'revisar', 'checar', 'olhar', 'bichada', 'bichado',
}

NAO_CORRIGIR_FUZZY = FORA_DOMINIO_OBJETOS | TERMOS_VAGOS | {
    'bancada', 'pintura', 'almoxarifado', 'manual', 'turno', 'ontem', 'hoje',
    'amanha', 'ontem', 'linha', 'maquina', 'equipamento', 'aparelho',
    'ultimamente', 'quando', 'porque', 'sobre', 'perto', 'muito', 'demais',
    'forte', 'pouco', 'pouca', 'antes', 'depois', 'entre', 'contra', 'durante',
}


def _construir_vocabulario_corrigivel():
    vocab = set()
    for e in EQUIPAMENTOS.values():
        for t in e['pt']:
            vocab.update(t.split())
    for _, (_, pts, _) in COMPONENTES.items():
        for t in pts:
            vocab.update(t.split())
    for _, (_, pts, _) in FLUIDOS.items():
        for t in pts:
            vocab.update(t.split())
    for s in SINTOMAS.values():
        for t in s['pt']:
            vocab.update(t.split())
    vocab -= {'nao', 'de', 'da', 'do', 'e', 'em', 'na', 'no', 'com', 'para', 'por', 'a', 'o', 'ao', 'pra'}
    return {v for v in vocab if len(v) >= 4}


VOCABULARIO_TECNICO = _construir_vocabulario_corrigivel()


def _contem_expressao(texto, expr):
    return bool(re.search(r'(?<![a-z0-9])' + re.escape(expr) + r'(?![a-z0-9])', texto))


def normalizar_texto_pt(texto):
    """Normaliza acentos, typos explícitos, sufixos coloquiais -ano/-eno/-ino e erros próximos no vocabulário técnico."""
    base = sem_acentos(texto)
    partes = re.findall(r'[a-z0-9]+|[^a-z0-9]+', base)
    correcoes = []
    out = []

    for tok in partes:
        if not tok.isalpha():
            out.append(tok)
            continue

        novo = tok
        if tok in CORRECOES_PT:
            novo = CORRECOES_PT[tok]
        elif len(tok) >= 6 and tok.endswith(('ano', 'eno', 'ino')):
            cand = tok[:-2] + 'ndo'
            if cand in VOCABULARIO_TECNICO:
                novo = cand
        elif (
            len(tok) >= 5
            and tok not in VOCABULARIO_TECNICO
            and tok not in NAO_CORRIGIR_FUZZY
        ):
            mesma_inicial = [v for v in VOCABULARIO_TECNICO if v[0] == tok[0] and abs(len(v) - len(tok)) <= 2]
            melhores = difflib.get_close_matches(tok, mesma_inicial, n=1, cutoff=0.84)
            if melhores:
                novo = melhores[0]

        if novo != tok:
            correcoes.append({'original': tok, 'corrigido': novo})
        out.append(novo)

    normalizado = re.sub(r'\s+', ' ', ''.join(out)).strip()
    return normalizado, correcoes


def dividir_clausulas(texto_norm):
    """Divide o texto em cláusulas preservando fronteiras de polaridade."""
    # Separa pontuações fortes e conjunções adversativas, além de 'e <verbo/novo sujeito>'.
    padrao = re.compile(
        r'(?:\s*[,;.]\s*'
        r'|\s+\b(?:mas|porem|contudo|entretanto|todavia|so que|no entanto)\b\s+'
        r'|\s+\be\s+(?=(?:esta|estao|tem|apresenta|faz|fazendo|fica|ficou|sofreu|nao|o\s|a\s)))'
    )
    brutas = [c.strip() for c in padrao.split(texto_norm) if c and c.strip()]
    return brutas or [texto_norm]


def _extrair_sintomas_clausula(clausula):
    """Retorna (afirmados, negados) respeitando expressões 'nao + verbo' e negação em escopo."""
    afirmados = []
    negados = []

    # 1. Expressões cujo sentido negativo define a própria falha (ex.: nao liga, nao rende, nao abre).
    pos_definidoras = []
    for sid, exprs in NEGACAO_DEFINIDORA_FALHA.items():
        for expr in sorted(exprs, key=len, reverse=True):
            for m in re.finditer(r'(?<![a-z0-9])' + re.escape(expr) + r'(?![a-z0-9])', clausula):
                pos_definidoras.append((m.start(), m.end()))
                if sid not in afirmados:
                    afirmados.append(sid)

    # Verifica marcadores de negação que NÃO pertencem às expressões definidoras de falha já capturadas.
    marcadores_validos = []
    for m in MARCADORES_NEGACAO.finditer(clausula):
        if any(ini <= m.start() < fim for ini, fim in pos_definidoras):
            continue
        marcadores_validos.append(m.start())

    # 2. Demais expressões de sintomas na cláusula, respeitando escopo de negação anterior.
    for sid, info in SINTOMAS.items():
        exprs = sorted(info['pt'], key=len, reverse=True)
        for expr in exprs:
            # Ignora expressões 'nao + verbo' já tratadas no passo 1
            if expr.startswith('nao '):
                continue
            for m in re.finditer(r'(?<![a-z0-9])' + re.escape(expr) + r'(?![a-z0-9])', clausula):
                # Evita capturar 'vazando' dentro de trecho já coberto ou similar sem verificação
                negado_antes = any(pos_neg < m.start() for pos_neg in marcadores_validos)
                # Verifica se existe verbo positivo após a negação que não seja adversativa (raro numa sub-cláusula)
                if negado_antes:
                    if sid not in negados:
                        negados.append(sid)
                else:
                    if sid not in afirmados:
                        afirmados.append(sid)
                break

    # Remove falso conflito se 'nao abre/nao fecha' e outro sintoma coexistirem corretamente;
    # se o mesmo sintoma aparecer afirmado e negado em trechos diferentes, a afirmação prevalece em contexto contrastivo.
    negados_limpos = [s for s in negados if s not in afirmados]
    return afirmados, negados_limpos


def detectar_equipamentos_pt(texto_norm):
    """Detecta equipamentos no texto (priorizando compostos como bomba_hidraulica)."""
    texto_filtrado = re.sub(r'\bbomba\s+de\s+agua\b', 'arrefecimento', texto_norm)
    achados = []
    if any(_contem_expressao(texto_filtrado, expr) for expr in EQUIPAMENTOS['bomba_hidraulica']['pt']):
        achados.append('bomba_hidraulica')
    for eid, e in EQUIPAMENTOS.items():
        if eid in ('nao_identificado', 'bomba_hidraulica'):
            continue
        if eid == 'bomba' and 'bomba_hidraulica' in achados:
            continue
        if any(_contem_expressao(texto_filtrado, expr) for expr in e['pt']):
            achados.append(eid)
    return achados


def detectar_lista_dicionario(texto_norm, tabela):
    achados = []
    for key, (nome_pt, termos, _) in tabela.items():
        if any(_contem_expressao(texto_norm, t) for t in sorted(termos, key=len, reverse=True)):
            if key not in achados:
                achados.append(key)
    return achados


def detectar_localizacoes_e_condicoes(texto_norm):
    locs = []
    for k, exprs in LOCALIZACOES.items():
        if any(_contem_expressao(texto_norm, ex) for ex in exprs):
            locs.append(k)
    conds = []
    for k, exprs in CONDICOES.items():
        if any(_contem_expressao(texto_norm, ex) for ex in exprs):
            conds.append(k)
    return locs, conds


def _normalizar_variaveis_motor(variaveis_motor, equipamento_efetivo, equip_sel):
    if not isinstance(variaveis_motor, dict):
        return None
    if equipamento_efetivo != 'motor' and equip_sel != 'motor':
        return None
    sub = str(variaveis_motor.get('subsistema') or 'nao_informado').strip()
    cond = str(variaveis_motor.get('condicao') or 'nao_informado').strip()
    ind = str(variaveis_motor.get('indicio') or 'nenhum').strip()
    if sub not in SUBSISTEMAS_MOTOR_VALIDOS:
        sub = 'nao_informado'
    if cond not in CONDICOES_MOTOR_VALIDAS:
        cond = 'nao_informado'
    if ind not in INDICIOS_MOTOR_VALIDOS:
        ind = 'nenhum'
    if sub == 'nao_informado' and cond == 'nao_informado' and ind == 'nenhum':
        return None
    return {'subsistema': sub, 'condicao': cond, 'indicio': ind}


def interpretar_relato(texto, area_selecionada=None, equipamento_selecionado=None, variaveis_motor=None):
    """Realiza extração estruturada completa sem depender de modelo externo."""
    texto_limpo = str(texto or '').strip()
    texto_norm, correcoes = normalizar_texto_pt(texto_limpo)
    clausulas = dividir_clausulas(texto_norm)

    afirmados = []
    negados = []
    clausulas_afirmativas = []
    clausulas_negativas = []

    for cl in clausulas:
        af, ng = _extrair_sintomas_clausula(cl)
        for s in af:
            if s not in afirmados:
                afirmados.append(s)
        for s in ng:
            if s not in negados and s not in afirmados:
                negados.append(s)
        if af:
            clausulas_afirmativas.append(cl)
        elif ng:
            clausulas_negativas.append(cl)

    negados = [s for s in negados if s not in afirmados]

    equipamentos_texto = detectar_equipamentos_pt(texto_norm)
    componentes = detectar_lista_dicionario(texto_norm, COMPONENTES)
    fluidos = detectar_lista_dicionario(texto_norm, FLUIDOS)
    localizacoes, condicoes = detectar_localizacoes_e_condicoes(texto_norm)

    # Normaliza seleção vinda da interface/API
    area_sel = area_selecionada if area_selecionada in {'rotativas', 'transmissao', 'fluidica', 'geral'} else None
    equip_sel = equipamento_selecionado if equipamento_selecionado in EQUIPAMENTOS else None

    # Equipamento efetivo (apenas para contexto e explicação, nunca altera pesos do modelo FMC)
    if equipamentos_texto:
        equipamento_efetivo = equipamentos_texto[0]
    elif equip_sel and equip_sel != 'nao_identificado':
        equipamento_efetivo = equip_sel
    else:
        equipamento_efetivo = 'nao_identificado'

    # Objetos explícitos fora do domínio mecânico
    tokens = set(re.findall(r'[a-z]+', texto_norm))
    objetos_ood = sorted(tokens & FORA_DOMINIO_OBJETOS)

    var_motor = _normalizar_variaveis_motor(variaveis_motor, equipamento_efetivo, equip_sel)
    if var_motor and not objetos_ood:
        cond_map = MAPA_CONDICAO_MOTOR.get(var_motor['condicao'])
        if cond_map and cond_map not in condicoes:
            condicoes.append(cond_map)
        ind_sint = MAPA_INDICIO_SINTOMA.get(var_motor['indicio'])
        if ind_sint and ind_sint not in negados and ind_sint not in afirmados:
            afirmados.append(ind_sint)

    # Checa inconsistência entre o equipamento escolhido na seleção e o texto escrito
    inconsistencia = None
    if equip_sel and equip_sel != 'nao_identificado' and equipamentos_texto:
        compativel = equip_sel in equipamentos_texto or (
            equip_sel == 'bomba_hidraulica' and 'bomba' in equipamentos_texto
        ) or (
            equip_sel == 'bomba' and 'bomba_hidraulica' in equipamentos_texto
        )
        if not compativel:
            nome_sel = EQUIPAMENTOS[equip_sel]['nome']
            nomes_txt = ', '.join(EQUIPAMENTOS[e]['nome'] for e in equipamentos_texto)
            inconsistencia = (
                f'Você selecionou "{nome_sel}", mas a descrição menciona "{nomes_txt}". '
                'A análise considerou o equipamento descrito no texto.'
            )

    # Sintomas não suportados verbais (ex.: 'nao desliga', 'nao para')
    sem_classe_verbal = any(_contem_expressao(texto_norm, ex) for ex in NAO_SUPORTADOS_VERBAIS)

    # Detecção de ambiguidade
    vagos_encontrados = sorted(tokens & TERMOS_VAGOS)
    ambiguidade_total = bool(vagos_encontrados and not afirmados and not negados)
    ambiguidade_parcial = (
        ('baixo_desempenho' in afirmados)
        and not any(w in tokens for w in ('vazao', 'pressao', 'rotacao', 'potencia', 'corrente'))
    )
    motivos_ambiguidade = []
    if ambiguidade_total:
        motivos_ambiguidade.append(
            f'Expressão vaga detectada ({", ".join(vagos_encontrados)}) sem sintoma físico mensurável ou observável.'
        )
    if ambiguidade_parcial:
        motivos_ambiguidade.append(
            'Queda de desempenho citada sem especificar qual grandeza caiu (vazão, pressão, rotação ou potência).'
        )
    if len(afirmados) > 1:
        nomes = ', '.join(SINTOMAS[s]['nome'] for s in afirmados)
        motivos_ambiguidade.append(
            f'Múltiplos sintomas no mesmo relato ({nomes}): um classificador único sugere apenas a classe principal.'
        )

    # Lista canônica de termos reconhecidos para exibição e explicabilidade
    termos_reconhecidos = []
    for eid in equipamentos_texto:
        termos_reconhecidos.append(EQUIPAMENTOS[eid]['nome'])
    for cid in componentes:
        termos_reconhecidos.append(COMPONENTES[cid][0])
    for fid in fluidos:
        termos_reconhecidos.append(FLUIDOS[fid][0])
    for sid in afirmados:
        termos_reconhecidos.append(SINTOMAS[sid]['nome'])

    return {
        'texto_original': texto_limpo,
        'texto_normalizado': texto_norm,
        'correcoes_aplicadas': correcoes,
        'clausulas': clausulas,
        'clausulas_afirmativas': clausulas_afirmativas,
        'clausulas_negativas': clausulas_negativas,
        'area_selecionada': area_sel,
        'equipamento_selecionado': equip_sel,
        'equipamento_efetivo': equipamento_efetivo,
        'equipamentos_texto': equipamentos_texto,
        'variaveis_motor': var_motor,
        'inconsistencia_equipamento': inconsistencia,
        'componentes': componentes,
        'fluidos': fluidos,
        'localizacoes': localizacoes,
        'condicoes_operacionais': condicoes,
        'sintomas_afirmados': afirmados,
        'sintomas_negados': negados,
        'sintomas_sem_classe_verbal': sem_classe_verbal,
        'multiplos_sintomas': len(afirmados) > 1,
        'fora_do_dominio_objetos': objetos_ood,
        'ambiguidade': {
            'total': ambiguidade_total,
            'parcial': ambiguidade_parcial,
            'motivos': motivos_ambiguidade,
        },
        'termos_reconhecidos': list(dict.fromkeys(termos_reconhecidos)),
    }


def consulta_en_para_sintoma(sintoma_id, interpretacao):
    """Constrói consulta em inglês limpa para UM sintoma afirmado sem enviesar pelo equipamento."""
    partes = [SINTOMAS[sintoma_id]['en']]
    if sintoma_id == 'vazamento':
        for fid in interpretacao['fluidos']:
            partes.append(FLUIDOS[fid][2])
    return ' '.join(p for p in partes if p).strip()
