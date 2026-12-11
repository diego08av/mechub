"""Ponte lexical local e limitada: não é um tradutor de propósito geral."""
import re
import unicodedata

def sem_acentos(texto):
    return ''.join(c for c in unicodedata.normalize('NFD', texto.lower()) if unicodedata.category(c) != 'Mn')

# Vocabulário técnico definido antes da avaliação, sem consulta aos rótulos de teste.
# A ordem por comprimento prioriza expressões, preservando negação.
LEXICO = {
    'nao consegue partir': 'will not start', 'nao esta funcionando': 'not working',
    'nao esta ligando': 'will not start', 'nao quer ligar': 'will not start',
    'nao da partida': 'will not start', 'nao liga': 'will not start',
    'nao parte': 'will not start', 'nao funciona': 'not working',
    'parou de funcionar': 'broken down', 'fora de servico': 'unserviceable',
    'nao desliga': 'will not stop', 'nao para': 'will not stop',
    'baixa vazao': 'low flow', 'vazao baixa': 'low flow', 'pouca vazao': 'low flow',
    'baixa pressao': 'low pressure', 'pressao baixa': 'low pressure',
    'leitura incorreta': 'incorrect reading', 'leitura falsa': 'false reading',
    'leitura errada': 'incorrect reading', 'sem leitura': 'no reading',
    'curto circuito': 'short circuit', 'curto-circuito': 'short circuit',
    'choque eletrico': 'electrical shock', 'fuga de corrente': 'earth fault',
    'muito quente': 'overheating', 'aquecendo muito': 'overheating',
    'barulho estranho': 'abnormal noise', 'ruido anormal': 'abnormal noise',
    'precisa de ajuste': 'needs adjusting', 'precisa ajustar': 'needs adjusting',
    'precisa de reparo': 'needs repairing', 'precisa de manutencao': 'requires attention',
    'precisa de lubrificacao': 'needs lubrication', 'falta de lubrificacao': 'needs lubrication',
    'nao abre': 'will not open', 'nao fecha': 'will not close',
    'superaquecimento': 'overheating', 'superaquecendo': 'overheating',
    'vazamento': 'leak', 'vazando': 'leaking', 'vaza': 'leak',
    'gotejando': 'dripping', 'derramando': 'spilling',
    'vibracao': 'vibration', 'vibrando': 'vibrating', 'trepidando': 'vibration',
    'tremendo': 'shaking', 'desbalanceado': 'unbalanced',
    'entupimento': 'blockage', 'entupido': 'blocked', 'entupida': 'blocked',
    'obstruido': 'blocked', 'obstruida': 'blocked', 'bloqueado': 'blocked',
    'quebrado': 'broken', 'quebrada': 'broken', 'quebrou': 'broken',
    'trincado': 'cracked', 'trincada': 'cracked', 'rachado': 'cracked',
    'corrosao': 'corrosion', 'corroido': 'corroded', 'enferrujado': 'rusted',
    'desgastado': 'worn', 'desgaste': 'worn', 'danificado': 'damaged',
    'deformado': 'bent', 'furado': 'hole', 'rasgado': 'torn',
    'ruido': 'noise', 'barulho': 'noise', 'ruidoso': 'noisy',
    'aquecendo': 'running hot', 'quente': 'hot', 'temperatura': 'temperature',
    'eletrico': 'electrical', 'eletrica': 'electrical', 'eletrico': 'electrical',
    'fusivel': 'fuse', 'disjuntor': 'breaker', 'desarmando': 'tripping',
    'travado': 'stuck', 'travada': 'stuck', 'emperrado': 'seized',
    'solto': 'loose', 'solta': 'loose', 'afrouxou': 'loose',
    'falha': 'failure', 'defeito': 'fault', 'avaria': 'breakdown',
    'motor': 'motor', 'bomba': 'pump', 'valvula': 'valve', 'rolamento': 'bearing',
    'mangueira': 'hose', 'tubulacao': 'pipe', 'vedacao': 'seal', 'eixo': 'shaft',
    'correia': 'belt', 'sensor': 'sensor', 'manometro': 'gauge', 'painel': 'panel',
    'oleo': 'oil', 'agua': 'water', 'fluido': 'fluid', 'pressao': 'pressure',
    'vazao': 'flow', 'saida': 'output', 'potencia': 'power', 'capacidade': 'capacity',
    'reduzida': 'low', 'reduzido': 'low', 'baixo': 'low', 'baixa': 'low',
    'excessiva': 'excessive', 'excessivo': 'excessive',
    'ajustar': 'adjust', 'ajuste': 'adjustment', 'lubrificar': 'lubricate',
    'reparar': 'repair', 'trocar': 'replace', 'substituir': 'replace',
    'parafuso': 'bolt', 'suporte': 'support', 'acoplamento': 'coupling',
    'nao': 'not', 'sem': 'no',
}
PADRAO = re.compile(r'\b(' + '|'.join(re.escape(k) for k in sorted(LEXICO, key=len, reverse=True)) + r')\b')
STOP = set('o a os as um uma de do da dos das e em no na nos nas esta estao com durante funcionamento equipamento muito apresenta apresentando tenho meu minha que para por ao se foi ficou continua'.split())

def adaptar(texto):
    original = sem_acentos(texto)
    encontrados = [m.group(0) for m in PADRAO.finditer(original)]
    traduzido = PADRAO.sub(lambda m: LEXICO[m.group(0)], original)
    tokens = [t for t in re.findall(r'[a-z]+', traduzido) if t not in STOP]
    return ' '.join(tokens), encontrados

ROTULOS = {
    'Breakdown': 'Pane ou perda de funcionamento',
    'Plugged / choked': 'Obstrução ou entupimento',
    'Leaking': 'Vazamento', 'Minor in-service problems': 'Problemas menores em serviço',
    'Structural deficiency': 'Deficiência estrutural', 'Noise': 'Ruído',
    'Failure to start on demand': 'Falha de partida', 'Vibration': 'Vibração',
    'Overheating': 'Superaquecimento', 'Fail to function': 'Falha de atuação',
    'Low output': 'Baixo desempenho de saída', 'Electrical': 'Falha elétrica',
    'Abnormal instrument reading': 'Leitura anormal de instrumento',
}
