"""Sinais, atributos físicos e inferência CWRU. Não treina em requisições."""
import csv
import hashlib
import io
import json
from pathlib import Path

import joblib
import numpy as np
from scipy.io import loadmat
from scipy.signal import butter, hilbert, resample_poly, sosfiltfilt
from scipy.special import softmax
from scipy.stats import kurtosis, skew
from services.dados import ROOT

FS = 12000
JANELA = 4096
MAX_AMOSTRAS = 2_000_000
ROTULOS = {'normal': 'Condição normal de referência', 'pista_interna': 'Indícios de defeito na pista interna',
           'pista_externa': 'Indícios de defeito na pista externa', 'elemento_rolante': 'Indícios de defeito no elemento rolante'}
ORDENS = {'BPFO': 3.5848, 'BPFI': 5.4152, 'BSF': 2.35675, '2BSF': 4.7135, 'FTF': 0.39828}
LIMITES = [
    'Modelo experimental restrito à bancada CWRU e ao canal DE do SKF 6205; não validado em máquinas industriais.',
    'Defeitos artificiais por eletroerosão; não estima gravidade, vida útil, gaiola ou outros modos de falha.',
    'Escores relativos não são probabilidades calibradas de diagnóstico.',
    'Arquivos normais podem compartilhar o mesmo rolamento; independência física completa não comprovada.',
]


def validar_sinal(sinal, fs):
    x = np.asarray(sinal)
    if x.ndim != 1 or not np.issubdtype(x.dtype, np.number) or np.iscomplexobj(x):
        raise ValueError('Selecione um único canal numérico real de aceleração.')
    x = x.astype(float)
    if not np.isfinite(x).all() or len(x) > MAX_AMOSTRAS:
        raise ValueError('Sinal deve conter valores finitos e no máximo 2 milhões de amostras.')
    if np.max(np.abs(x), initial=0) > 1e6:
        raise ValueError('Amplitude incompatível com aceleração de bancada; confira unidade e escala do sinal.')
    if fs not in (12000, 48000):
        raise ValueError('Amostragem suportada: 12000 ou 48000 Hz; não é inferida pelo arquivo.')
    if len(x) / fs < JANELA / FS:
        raise ValueError('Sinal curto: envie pelo menos 0,342 segundo de aceleração.')
    if fs == 48000:
        x = resample_poly(x, 1, 4)
    if np.std(x) < 1e-10:
        raise ValueError('Sinal constante ou sem variação mensurável.')
    return x


def ler_arquivo(conteudo, nome, fs, canal=None):
    if not conteudo or len(conteudo) > 32 * 1024 * 1024:
        raise ValueError('Envie um arquivo MAT ou CSV de até 32 MB.')
    if Path(nome).suffix.lower() == '.mat':
        try:
            mat = loadmat(io.BytesIO(conteudo))
        except Exception as erro:
            raise ValueError('Não foi possível ler o MAT. Use MATLAB v4/v5; v7.3/HDF5 não é suportado.') from erro
        candidatos = [k for k,v in mat.items() if not k.startswith('__') and k.endswith('_DE_time')
                      and np.asarray(v).size >= JANELA]
        chave = canal if canal else candidatos[0] if len(candidatos) == 1 else None
        if chave is None or chave not in candidatos:
            raise ValueError('Informe a chave exata do canal DE quando houver mais de um sinal no MAT.')
        bruto = np.asarray(mat[chave])
        if bruto.ndim > 2 or (bruto.ndim == 2 and min(bruto.shape) != 1):
            raise ValueError('Canal MAT deve ser um vetor.')
        x = bruto.reshape(-1)
    elif Path(nome).suffix.lower() == '.csv':
        try:
            texto = conteudo.decode('utf-8-sig')
            linhas = list(csv.reader(io.StringIO(texto)))
            # Uma coluna, cabeçalho opcional acceleration/aceleracao; não adivinhar unidades.
            if linhas and linhas[0] in [['aceleracao'], ['acceleration']]:
                linhas = linhas[1:]
            if any(len(l) != 1 or not l[0].strip() for l in linhas):
                raise ValueError('CSV deve ter uma coluna de aceleração, ponto decimal e sem linhas vazias.')
            x = np.asarray([float(l[0]) for l in linhas])
        except (UnicodeError, csv.Error, ValueError) as erro:
            raise ValueError('CSV inválido: uma coluna numérica, ponto decimal; cabeçalho opcional aceleracao.') from erro
        chave = 'aceleracao'
    else:
        raise ValueError('Formato não suportado. Envie .mat ou .csv.')
    return validar_sinal(x, fs), chave


def janelas(x):
    n = len(x) // JANELA
    indices = np.unique(np.linspace(0, n-1, min(n, 24), dtype=int))
    return np.asarray([x[i*JANELA:(i+1)*JANELA] for i in indices])


def espectro(x):
    y = x - np.mean(x)
    w = np.hanning(len(y))
    amp = 2 * np.abs(np.fft.rfft(y*w)) / w.sum()
    amp[0] /= 2
    if len(y) % 2 == 0:
        amp[-1] /= 2
    return np.fft.rfftfreq(len(y), 1/FS), amp


def envoltoria(x):
    y = sosfiltfilt(butter(4, [500,5000], btype='bandpass', fs=FS, output='sos'), x-np.mean(x))
    return np.abs(hilbert(y))


def atributos(x, rpm):
    x = x - x.mean()
    rms = np.sqrt(np.mean(x*x))
    pico = np.max(np.abs(x))
    f,a = espectro(x)
    e = a*a
    total = e.sum()+1e-20
    valores = [np.log10(rms+1e-12), pico/(rms+1e-12), float(kurtosis(x, fisher=False)),
               float(skew(x)), np.mean(np.abs(x))/(rms+1e-12)]
    nomes = ['log_rms','fator_crista','curtose','assimetria','fator_forma_inverso']
    for low,high in [(0,500),(500,1000),(1000,2000),(2000,3000),(3000,4000),(4000,6001)]:
        valores.append(float(e[(f>=low)&(f<high)].sum()/total))
        nomes.append(f'energia_{low}_{high}')
    fe,ae = espectro(envoltoria(x))
    ee = ae*ae
    norm = ee[(fe>10)&(fe<1000)].sum()+1e-20
    for nome,ordem in ORDENS.items():
        for h in (1,2,3):
            centro = ordem*rpm/60*h
            mascara = np.abs(fe-centro) <= max(FS/JANELA*1.5, centro*.03)
            valores.append(float(ee[mascara].sum()/norm))
            nomes.append(f'envoltoria_{nome}_{h}')
    return np.nan_to_num(np.asarray(valores)), nomes


def matriz_atributos(x, rpm):
    return np.asarray([atributos(w,rpm)[0] for w in janelas(x)])


def escores(modelo, X):
    if hasattr(modelo, 'predict_proba'):
        return modelo.predict_proba(X)
    return softmax(modelo.decision_function(X), axis=1)


def agregar(modelo, X):
    p = escores(modelo,X)
    media = p.mean(axis=0)
    i = int(media.argmax())
    return str(modelo.classes_[i]), float(media[i]), float(np.mean(p.argmax(axis=1)==i)), media


class ModeloVibracaoIndisponivel(RuntimeError):
    pass


class AnalisadorVibracao:
    def __init__(self, pasta=None):
        pasta = Path(pasta or ROOT / 'model')
        try:
            self.config = json.loads((pasta/'vibracao_config.json').read_text(encoding='utf-8'))
            if hashlib.sha256((pasta/'vibracao.joblib').read_bytes()).hexdigest() != self.config['modelo_sha256']:
                raise ValueError('Integridade do modelo divergente.')
            self.artefato = joblib.load(pasta/'vibracao.joblib')
            self.modelo = self.artefato['modelo']
            if list(self.modelo.classes_) != self.config['classes']:
                raise ValueError('Classes incompatíveis.')
        except Exception as erro:
            raise ModeloVibracaoIndisponivel('Modelo de vibração indisponível; execute o treinamento documentado.') from erro

    def analisar(self, x, rpm, fs_original=12000, contexto_confirmado=False):
        if not np.isfinite(rpm) or not 0 < rpm <= 1e6:
            raise ValueError('Informe rotação positiva e finita de até 1 milhão de rpm.')
        if fs_original not in (12000,48000):
            raise ValueError('Amostragem original suportada: 12000 ou 48000 Hz.')
        # x já validado/reamostrado pelo leitor; inferência direta também valida.
        x = validar_sinal(x, FS)
        X = matriz_atributos(x,rpm)
        classe, score, concordancia, media = agregar(self.modelo,X)
        low = self.artefato['limite_inferior']
        high = self.artefato['limite_superior']
        fracao = float(np.mean((X<low)|(X>high)))
        alertas = []
        if not self.config['meta_validacao_atingida']:
            alertas.append('A meta de desempenho seletivo não foi atingida na validação. Classificação exploratória; confirme por análise técnica do sinal.')
        fora = not contexto_confirmado or not 1700 <= rpm <= 1810 or fracao > .25
        if not contexto_confirmado:
            alertas.append('Confirme canal DE, SKF 6205 e aceleração em g; o modelo não valida automaticamente o sensor ou rolamento.')
        if not 1700 <= rpm <= 1810:
            alertas.append('Rotação fora do domínio experimental de 1700 a 1810 rpm.')
        if fracao > .25:
            alertas.append('Atributos distantes das faixas de treino; classificador não aplicável com segurança.')
        aceito_experimental = not fora and score >= self.config['limiar'] and concordancia >= .6
        # Política de apresentação distinta da métrica experimental congelada:
        # meta global não atingida impede uma conclusão afirmativa ao usuário.
        aceito = aceito_experimental and self.config['meta_validacao_atingida']
        status = 'fora_do_dominio' if fora else 'normal' if aceito and classe=='normal' else 'alerta' if aceito else 'inconclusivo'
        w = janelas(x)[0]
        f,a = espectro(w)
        fe,ae = espectro(envoltoria(w))
        def pontos(eixo, valores, limite=None):
            ids = np.arange(len(eixo))
            if limite:
                ids = ids[eixo<=limite]
            # Agrupa picos para preservar assinaturas ao reduzir payload.
            blocos = np.array_split(ids,min(len(ids),400))
            sel = np.asarray([b[np.argmax(valores[b])] for b in blocos])
            return {'x': eixo[sel].tolist(), 'y': valores[sel].tolist()}
        titulo = ROTULOS[classe] if aceito else 'Sinal fora do domínio do modelo' if fora else 'Análise inconclusiva'
        # Min/max por bloco mantém os impactos visíveis sem enviar a série inteira.
        indices_tempo = sorted({int(b[j]) for b in np.array_split(np.arange(len(w)),512)
                                for j in (np.argmin(w[b]),np.argmax(w[b]))})
        valores,nomenclatura = atributos(w,rpm)
        atributos_primeira = dict(zip(nomenclatura,valores.tolist()))
        evidencias = []
        for nome in ('BPFO','BPFI','2BSF'):
            proporcao=sum(atributos_primeira[f'envoltoria_{nome}_{h}'] for h in (1,2,3))
            evidencias.append(f'{nome}: {100*proporcao:.1f}% da energia de envoltória de 10–1000 Hz nas bandas dos três harmônicos da primeira janela.')
        return dict(status=status, aceito=aceito, aceito_experimental=aceito_experimental,
                    categoria=classe if aceito else None,
                    titulo=titulo, interpretacao=(f'Assinatura compatível com a referência CWRU: {ROTULOS[classe].lower()}.' if aceito
                         else 'Os gráficos podem ser inspecionados, mas não há classificação conclusiva para esta entrada.'),
                    pontuacao=score, concordancia=concordancia,
                    probabilidades=[dict(classe=str(c),nome=ROTULOS[str(c)],pontuacao=float(p)) for c,p in zip(self.modelo.classes_,media)],
                    grandezas=dict(unidade='g' if contexto_confirmado else 'não confirmada',
                                   unidade_confirmada=contexto_confirmado,
                                   rms_g=float(np.sqrt(np.mean((x-x.mean())**2))),
                                   pico_g=float(np.max(np.abs(x-x.mean()))),
                                   fator_crista=float(np.max(np.abs(x-x.mean()))/np.std(x)),
                                   curtose=float(kurtosis(x, fisher=False)), rotacao_rpm=rpm,
                                   fs_original_hz=fs_original, fs_analise_hz=FS, duracao_s=len(x)/FS,
                                   janelas=len(X), amostras=len(x)),
                    frequencias=[dict(nome=k,ordem=v,hz=v*rpm/60) for k,v in ORDENS.items()],
                    evidencias_fisicas=evidencias,
                    graficos=dict(tempo=dict(x=(np.asarray(indices_tempo)/FS).tolist(),y=w[indices_tempo].tolist()),
                                  espectro=pontos(f,a), envoltoria=pontos(fe,ae,1000)),
                    alertas=alertas, limites=LIMITES,
                    sobre=dict(modelo=self.config['modelo'], limiar=self.config['limiar'],
                               fracao_atributos_fora=fracao, banda_envoltoria_hz=[500,5000],
                               meta_validacao_atingida=self.config['meta_validacao_atingida'],
                               nota_graficos='Primeira janela de 4096 pontos; forma de onda reduzida por extremos. Bandas harmônicas podem se sobrepor; percentuais não são probabilidades de defeito.',
                               hipotese_experimental=ROTULOS[classe],
                               politica_conclusao='Sem conclusão afirmativa quando a meta global de validação não foi atingida.',
                               aviso_escores='Escores relativos, não probabilidades calibradas.'),
                    o_que_verificar=['Conferir fixação, orientação e calibração do acelerômetro.',
                                     'Comparar com histórico na mesma carga e rotação e confirmar por inspeção técnica.'])
