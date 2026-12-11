"""Módulo de análise operacional por grandezas físicas (dataset sintético AI4I 2020 — UCI)."""
import math
from pathlib import Path
import joblib
import numpy as np
from services.dados import ROOT

COLUNAS_PROIBIDAS = {'UDI', 'Product ID', 'Machine failure', 'TWF', 'HDF', 'PWF', 'OSF', 'RNF'}
FEATURES_MODELO = [
    'tipo_L',
    'tipo_M',
    'tipo_H',
    'temp_ar_k',
    'temp_proc_k',
    'rotacao_rpm',
    'torque_nm',
    'desgaste_min',
    'delta_temp_k',
    'potencia_w',
    'sobreesforco_nm_min',
]
MODOS_FISICOS = ('HDF', 'PWF', 'OSF', 'TWF')

ROTULOS_OPERACIONAIS = {
    'Normal': 'Operação dentro da faixa normal',
    'HDF': 'Falha por dissipação de calor (HDF)',
    'PWF': 'Falha de potência eletromecânica (PWF)',
    'OSF': 'Falha por sobre-esforço mecânico (OSF)',
    'TWF': 'Falha por desgaste crítico de ferramenta (TWF)',
    'Falha_sem_modo': 'Falha geral sem modo específico anotado',
    'Incerto': 'Evidência insuficiente — Zona de transição ou desgaste crítico',
    'Fora_do_dominio': 'Fora do domínio de treinamento (extrapolação)',
}

ROTULOS_CURTOS = {
    'HDF': 'Dissipação de calor (HDF)',
    'PWF': 'Potência eletromecânica (PWF)',
    'OSF': 'Sobre-esforço mecânico (OSF)',
    'TWF': 'Desgaste de ferramenta (TWF)',
}

REGRAS_GERADOR_SINTETICO = [
    'Nota documental do conjunto sintético (Matzka, 2020 — não são regras usadas pelo classificador):',
    'HDF: ΔT < 8,6 K e rotação < 1.380 rpm.',
    'PWF: potência mecânica P = τ·ω < 3.500 W ou > 9.000 W.',
    'OSF: produto esforço acumulado τ·w > 11.000 (L), 12.000 (M) ou 13.000 Nm·min (H).',
    'TWF: falha estocástica na janela de desgaste entre 200 e 240 min (sobreposta a operação normal).',
    'RNF: ruído puramente aleatório (~0,1%) sem vínculo físico com os sensores.',
]

AVISO_OPERACIONAL = (
    'Probabilidades calibradas apenas no conjunto sintético AI4I 2020 (UCI, CC BY 4.0). '
    'Não representam risco real de falha de uma máquina industrial nem substituem inspeção técnica.'
)

NOMES_VARIAVEIS = {
    'temp_ar_k': ('Temperatura do ar', 'K'),
    'temp_proc_k': ('Temperatura do processo', 'K'),
    'rotacao_rpm': ('Rotação do eixo', 'rpm'),
    'torque_nm': ('Torque aplicado', 'Nm'),
    'desgaste_min': ('Desgaste da ferramenta', 'min'),
    'delta_temp_k': ('Gradiente térmico (ΔT)', 'K'),
    'potencia_w': ('Potência mecânica (P)', 'W'),
    'sobreesforco_nm_min': ('Esforço acumulado (τ·w)', 'Nm·min'),
}


class ModeloOperacionalIndisponivel(RuntimeError):
    pass


def extrair_atributos_fisicos(tipo, temp_ar_k, temp_proc_k, rotacao_rpm, torque_nm, desgaste_min):
    """Valida limites físicos fundamentais e calcula grandezas no SI sem vazamento de rótulos."""
    if not isinstance(tipo, str):
        raise ValueError('O tipo do produto deve ser L, M ou H.')
    tipo_norm = tipo.strip().upper()
    if tipo_norm not in {'L', 'M', 'H'}:
        raise ValueError('Tipo de produto inválido. Utilize L (baixo), M (médio) ou H (alto).')

    valores = {
        'temp_ar_k': temp_ar_k,
        'temp_proc_k': temp_proc_k,
        'rotacao_rpm': rotacao_rpm,
        'torque_nm': torque_nm,
        'desgaste_min': desgaste_min,
    }
    for nome, val in valores.items():
        if isinstance(val, bool) or not isinstance(val, (int, float)) or not math.isfinite(float(val)):
            raise ValueError(f'Grandeza numérica inválida para {nome}.')

    t_ar = float(temp_ar_k)
    t_proc = float(temp_proc_k)
    rpm = float(rotacao_rpm)
    torque = float(torque_nm)
    desgaste = float(desgaste_min)

    # Limites físicos fundamentais: temperatura acima do zero absoluto e grandezas não negativas.
    if t_ar <= 0.0 or t_proc <= 0.0:
        raise ValueError('As temperaturas absolutas devem ser maiores que 0 K (-273,15 °C).')
    if rpm <= 0.0:
        raise ValueError('A rotação do eixo deve ser maior que 0 rpm.')
    if torque < 0.0:
        raise ValueError('O torque aplicado não pode ser negativo.')
    if desgaste < 0.0:
        raise ValueError('O desgaste da ferramenta não pode ser negativo.')

    tipo_l = 1.0 if tipo_norm == 'L' else 0.0
    tipo_m = 1.0 if tipo_norm == 'M' else 0.0
    tipo_h = 1.0 if tipo_norm == 'H' else 0.0

    delta_temp_k = t_proc - t_ar
    omega_rad_s = rpm * (2.0 * math.pi / 60.0)
    potencia_w = torque * omega_rad_s
    sobreesforco_nm_min = torque * desgaste

    vetor = [
        tipo_l,
        tipo_m,
        tipo_h,
        t_ar,
        t_proc,
        rpm,
        torque,
        desgaste,
        delta_temp_k,
        potencia_w,
        sobreesforco_nm_min,
    ]
    grandezas = {
        'tipo': tipo_norm,
        'temp_ar_k': round(t_ar, 2),
        'temp_ar_c': round(t_ar - 273.15, 2),
        'temp_proc_k': round(t_proc, 2),
        'temp_proc_c': round(t_proc - 273.15, 2),
        'delta_temp_k': round(delta_temp_k, 2),
        'rotacao_rpm': round(rpm, 2),
        'velocidade_angular_rad_s': round(omega_rad_s, 2),
        'torque_nm': round(torque, 2),
        'potencia_w': round(potencia_w, 2),
        'potencia_kw': round(potencia_w / 1000.0, 3),
        'desgaste_min': round(desgaste, 2),
        'sobreesforco_nm_min': round(sobreesforco_nm_min, 2),
    }
    return vetor, grandezas


def avaliar_dominio_treino(grandezas, dominio_treino):
    """Compara a entrada apenas contra faixas e quantis aprendidos no conjunto de treino."""
    fora_do_dominio = False
    avisos = []
    medidas = ('temp_ar_k', 'temp_proc_k', 'rotacao_rpm', 'torque_nm', 'desgaste_min')
    todas = medidas + ('delta_temp_k', 'potencia_w', 'sobreesforco_nm_min')

    if grandezas['delta_temp_k'] <= 0.0:
        fora_do_dominio = True
        avisos.append(
            f'Gradiente térmico ΔT = {grandezas["delta_temp_k"]:.2f} K (processo igual ou mais frio que o ar); '
            'condição incompatível com o processo térmico observado no treino (ΔT mínimo de treino: '
            f'{dominio_treino["delta_temp_k"]["min"]:.2f} K).'
        )

    for chave in todas:
        stats = dominio_treino.get(chave)
        if not stats:
            continue
        valor = float(grandezas[chave])
        nome, unidade = NOMES_VARIAVEIS[chave]
        vmin, vmax = stats['min'], stats['max']
        amplitude = max(vmax - vmin, 1e-6)
        margem = 0.15 * amplitude

        if chave in medidas and (valor < vmin - margem or valor > vmax + margem):
            fora_do_dominio = True
            avisos.append(
                f'{nome} ({valor:.2f} {unidade}) extrapola severamente a faixa de treino '
                f'[{vmin:.2f}; {vmax:.2f}] {unidade}.'
            )
        elif valor < vmin or valor > vmax:
            avisos.append(
                f'{nome} ({valor:.2f} {unidade}) está além da faixa observada no treino '
                f'[{vmin:.2f}; {vmax:.2f}] {unidade} (extrapolação leve).'
            )
        elif valor < stats['p01'] or valor > stats['p99']:
            avisos.append(
                f'{nome} ({valor:.2f} {unidade}) encontra-se na cauda extrema do treino '
                f'(P1={stats["p01"]:.2f}, P99={stats["p99"]:.2f} {unidade}).'
            )

    return fora_do_dominio, avisos


def _gerar_evidencias_modelo(status, grandezas, dominio_treino, refs_treino, avisos_dominio, prob_geral, probs_modos, modos_detectados):
    evidencias = []
    if status == 'fora_do_dominio':
        evidencias.append(
            'Entrada bloqueada antes da inferência: o modelo não emite diagnóstico nem risco percentual '
            'quando parâmetros extrapolam significativamente o domínio de treinamento.'
        )
        evidencias.extend(avisos_dominio)
        return evidencias

    evidencias.append(
        f'Probabilidade calibrada de falha geral estimada pelo classificador: {prob_geral:.1%} '
        f'(P(Normal) ≈ {1.0 - prob_geral:.1%}).'
    )

    if status == 'alerta':
        if len(modos_detectados) > 1:
            desc_modos = ', '.join(f'{m} ({probs_modos[m]:.1%})' for m in modos_detectados)
            evidencias.append(f'Foram detectados múltiplos modos simultâneos acima do limiar: {desc_modos}.')
        else:
            m = modos_detectados[0]
            evidencias.append(f'O classificador destacou o modo {m} com probabilidade calibrada de {probs_modos[m]:.1%}.')
    elif status == 'incerto':
        p95_desg = dominio_treino.get('normal_p95_desgaste', 204.0)
        evidencias.append(
            f'Nenhum modo físico isolado atingiu o limiar de certeza, porém há sinal de risco agregado '
            f'({prob_geral:.1%}) ou desgaste em zona de transição do treino (desgaste={grandezas["desgaste_min"]:.0f} min; '
            f'P95 normal no treino={p95_desg:.0f} min).'
        )
    else:
        evidencias.append(
            'Nenhuma probabilidade de modo físico atingiu o limiar de alerta e a probabilidade de falha geral '
            'permaneceu abaixo do limite de abstenção.'
        )

    # Comparação empírica com os quantis reais do conjunto de treinamento (sem contradição).
    for chave in ('delta_temp_k', 'potencia_w', 'sobreesforco_nm_min', 'desgaste_min'):
        stats = dominio_treino.get(chave)
        if not stats:
            continue
        val = float(grandezas[chave])
        nome, unidade = NOMES_VARIAVEIS[chave]
        evidencias.append(
            f'{nome}: {val:.2f} {unidade} (mediana de treino = {stats["p50"]:.2f}; '
            f'faixa P5–P95 = [{stats["p05"]:.2f}; {stats["p95"]:.2f}] {unidade}).'
        )

    return evidencias


class AnalisadorOperacional:
    def __init__(self, caminho=None):
        caminho = Path(caminho) if caminho else ROOT / 'model' / 'operacional.joblib'
        if not caminho.is_file():
            raise ModeloOperacionalIndisponivel(
                'Modelo operacional (AI4I 2020) não encontrado. Execute o treinamento antes de iniciar.'
            )
        try:
            self.artefato = joblib.load(caminho)
            self.config = self.artefato['configuracao']
            self.tipo_arquitetura = self.artefato.get('tipo_arquitetura', 'multiclasse')
            self.dominio_treino = self.artefato['dominio_treino']
            self.referencias_treino = self.artefato.get('referencias_treino', {})
            self.limiares = self.artefato.get(
                'limiares',
                {'geral': 0.5, 'incerteza': 0.25, 'twf_incerteza': 0.12, 'modos': {m: 0.5 for m in MODOS_FISICOS}},
            )
            if self.tipo_arquitetura == 'multirrotulo':
                self.classificador_geral = self.artefato['classificador_geral']
                self.classificadores_modos = self.artefato['classificadores_modos']
            else:
                self.modelo = self.artefato['classificador']

            if list(self.config.get('features', [])) != FEATURES_MODELO:
                raise ValueError('Lista de variáveis preditoras incompatível.')
            if COLUNAS_PROIBIDAS & set(self.config.get('features', [])):
                raise ValueError('Vazamento detectado na configuração de atributos.')
        except Exception as erro:
            raise ModeloOperacionalIndisponivel(
                'Não foi possível carregar o modelo operacional AI4I 2020.'
            ) from erro

    def _prever_probabilidades(self, matriz):
        if self.tipo_arquitetura == 'multirrotulo':
            classes_g = list(self.classificador_geral.classes_)
            idx_pos_g = classes_g.index(1)
            prob_geral = float(self.classificador_geral.predict_proba(matriz)[0, idx_pos_g])
            probs_modos = {}
            for modo in MODOS_FISICOS:
                clf_m = self.classificadores_modos[modo]
                idx_pos_m = list(clf_m.classes_).index(1)
                probs_modos[modo] = float(clf_m.predict_proba(matriz)[0, idx_pos_m])
            return prob_geral, probs_modos

        probs = self.modelo.predict_proba(matriz)[0]
        classes = [str(c) for c in self.modelo.classes_]
        mapa = {c: float(p) for c, p in zip(classes, probs)}
        prob_geral = float(max(0.0, min(1.0, 1.0 - mapa.get('Normal', 0.0))))
        probs_modos = {m: mapa.get(m, 0.0) for m in MODOS_FISICOS}
        return prob_geral, probs_modos

    def analisar(
        self,
        *,
        tipo,
        temperatura_ar_c=None,
        temperatura_processo_c=None,
        rotacao_rpm=None,
        torque_nm=None,
        desgaste_min=None,
        temp_ar_k=None,
        temp_proc_k=None,
    ):
        if temp_ar_k is None:
            if temperatura_ar_c is None:
                raise ValueError('Informe a temperatura do ar.')
            temp_ar_k = float(temperatura_ar_c) + 273.15
        if temp_proc_k is None:
            if temperatura_processo_c is None:
                raise ValueError('Informe a temperatura do processo.')
            temp_proc_k = float(temperatura_processo_c) + 273.15

        vetor, grandezas = extrair_atributos_fisicos(
            tipo=tipo,
            temp_ar_k=temp_ar_k,
            temp_proc_k=temp_proc_k,
            rotacao_rpm=rotacao_rpm,
            torque_nm=torque_nm,
            desgaste_min=desgaste_min,
        )

        fora_do_dominio, avisos_dominio = avaliar_dominio_treino(grandezas, self.dominio_treino)
        if fora_do_dominio:
            evidencias = _gerar_evidencias_modelo(
                'fora_do_dominio', grandezas, self.dominio_treino, self.referencias_treino,
                avisos_dominio, None, {}, [],
            )
            return {
                'status': 'fora_do_dominio',
                'classe': 'Fora_do_dominio',
                'categoria': ROTULOS_OPERACIONAIS['Fora_do_dominio'],
                'pontuacao': None,
                'risco_falha': None,
                'modos_detectados': [],
                'distribuicao': [],
                'grandezas_fisicas': grandezas,
                'avisos_dominio': avisos_dominio,
                'evidencias_modelo': evidencias,
                'fatores_fisicos': evidencias,
                'regras_gerador_sintetico': REGRAS_GERADOR_SINTETICO,
                'explicacao': (
                    'Os parâmetros informados extrapolam significativamente o domínio de treinamento do AI4I 2020. '
                    'Para evitar previsões falsamente confiantes, o modelo absteve-se de classificar.'
                ),
                'dataset': 'AI4I 2020 (UCI — sintético)',
                'aviso': AVISO_OPERACIONAL,
            }

        matriz = np.asarray([vetor], dtype=float)
        prob_geral, probs_modos = self._prever_probabilidades(matriz)

        limiares_modos = self.limiares.get('modos', {m: 0.5 for m in MODOS_FISICOS})
        modos_detectados = [m for m in MODOS_FISICOS if probs_modos[m] >= limiares_modos.get(m, 0.5)]
        p95_desg_normal = self.dominio_treino.get('normal_p95_desgaste', 204.0)

        if len(modos_detectados) >= 2:
            status = 'alerta'
            classe = '+'.join(modos_detectados)
            categoria = 'Falha simultânea: ' + ' + '.join(ROTULOS_CURTOS[m] for m in modos_detectados)
            pontuacao = max(probs_modos[m] for m in modos_detectados)
            explicacao = (
                f'O classificador multirrótulo calibrado identificou múltiplos modos físicos simultâneos '
                f'({", ".join(modos_detectados)}), com probabilidade agregada de falha geral de {prob_geral:.1%}.'
            )
        elif len(modos_detectados) == 1:
            modo = modos_detectados[0]
            status = 'alerta'
            classe = modo
            categoria = ROTULOS_OPERACIONAIS[modo]
            pontuacao = probs_modos[modo]
            explicacao = (
                f'As grandezas inseridas aproximam-se do padrão de {ROTULOS_OPERACIONAIS[modo]} '
                f'no conjunto sintético AI4I 2020 (probabilidade calibrada do modo: {pontuacao:.1%}; '
                f'falha geral: {prob_geral:.1%}).'
            )
        elif (
            prob_geral >= self.limiares.get('incerteza', 0.25)
            or probs_modos['TWF'] >= self.limiares.get('twf_incerteza', 0.12)
            or grandezas['desgaste_min'] >= p95_desg_normal
        ):
            status = 'incerto'
            classe = 'Incerto'
            categoria = ROTULOS_OPERACIONAIS['Incerto']
            pontuacao = prob_geral
            explicacao = (
                f'Evidência insuficiente para afirmar falha específica com segurança: desgaste em '
                f'{grandezas["desgaste_min"]:.0f} min (P95 normal do treino: {p95_desg_normal:.0f} min) '
                f'ou probabilidade de falha geral intermediária ({prob_geral:.1%}). Recomenda-se inspeção.'
            )
        else:
            status = 'normal'
            classe = 'Normal'
            categoria = ROTULOS_OPERACIONAIS['Normal']
            pontuacao = 1.0 - prob_geral
            explicacao = (
                f'Parâmetros compatíveis com operação normal no conjunto sintético AI4I 2020 '
                f'(probabilidade calibrada de normalidade: {pontuacao:.1%}; risco geral: {prob_geral:.1%}).'
            )

        distribuicao = [
            {
                'classe': m,
                'rotulo': ROTULOS_OPERACIONAIS[m],
                'probabilidade': probs_modos[m],
            }
            for m in sorted(MODOS_FISICOS, key=lambda item: probs_modos[item], reverse=True)
        ]

        evidencias = _gerar_evidencias_modelo(
            status, grandezas, self.dominio_treino, self.referencias_treino,
            avisos_dominio, prob_geral, probs_modos, modos_detectados,
        )

        return {
            'status': status,
            'classe': classe,
            'categoria': categoria,
            'pontuacao': pontuacao,
            'risco_falha': prob_geral,
            'modos_detectados': modos_detectados,
            'distribuicao': distribuicao,
            'grandezas_fisicas': grandezas,
            'avisos_dominio': avisos_dominio,
            'evidencias_modelo': evidencias,
            'fatores_fisicos': evidencias,
            'regras_gerador_sintetico': REGRAS_GERADOR_SINTETICO,
            'explicacao': explicacao,
            'dataset': 'AI4I 2020 (UCI — sintético)',
            'aviso': AVISO_OPERACIONAL,
        }
