"""Carregamento independente do treinamento e triagem textual semântica híbrida (MecânicaIA 0.3)."""
from pathlib import Path
import re
import joblib
import numpy as np
from sklearn.metrics.pairwise import cosine_similarity

from services.dados import ROOT
from services.idioma import ROTULOS
from services.semantica import consulta_en_para_sintoma, interpretar_relato
from services.taxonomia import (
    AREAS,
    COMPONENTES,
    EQUIPAMENTOS,
    FLUIDOS,
    HIPOTESES,
    HIPOTESES_MOTOR,
    PERGUNTAS,
    PERGUNTAS_MOTOR,
    SINTOMAS,
    VARIAVEIS_MOTOR,
    carregar_suporte,
)

AVISO = 'Classificação textual experimental. Não é diagnóstico definitivo nem substitui inspeção por profissional habilitado.'

# Mantidos para compatibilidade com a avaliação comparativa da baseline v0.1 em services/avaliar_semantica.py.
CONTEXTO = {
    'motor', 'bomba', 'valvula', 'rolamento', 'mangueira', 'tubulacao', 'vedacao', 'eixo',
    'correia', 'sensor', 'manometro', 'painel', 'oleo', 'agua', 'fluido', 'pressao',
    'vazao', 'saida', 'potencia', 'capacidade', 'parafuso', 'suporte', 'acoplamento',
    'excessiva', 'excessivo', 'baixo', 'baixa', 'reduzida', 'reduzido', 'temperatura', 'nao', 'sem',
}
NEGACAO_SINTOMA = re.compile(
    r'\b(sem|nao ha|nao apresenta|nao esta|nao tem)\s+(qualquer\s+)?'
    r'(vazamento|vazando|vibracao|vibrando|superaquecimento|superaquecendo|falha|defeito|ruido|barulho|corrosao)\b'
)

NOMES_LOCALIZACOES = {
    'eixo': 'Região do eixo',
    'base': 'Base / fixação',
    'entrada': 'Entrada / sucção',
    'saida': 'Saída / descarga',
    'conexao': 'Conexão / flange',
    'carcaca': 'Carcaça / tampa',
    'acionamento': 'Lado do acionamento',
}

NOMES_CONDICOES = {
    'partida': 'Na partida / ao ligar',
    'carga': 'Sob carga',
    'sem_carga': 'A vazio / sem carga',
    'marcha_lenta': 'Em marcha lenta / a vazio',
    'alta_rotacao': 'Em alta rotação',
    'intermitente': 'Intermitente',
    'continuo': 'Contínuo',
    'subito': 'Súbito / repentino',
    'gradual': 'Gradual / progressivo',
}

NOMES_VAR_MOTOR = {
    grupo: {op['id']: op['nome'] for op in info['opcoes']}
    for grupo, info in VARIAVEIS_MOTOR.items()
}


class ModeloIndisponivel(RuntimeError):
    pass


class Analisador:
    def __init__(self, caminho=None):
        caminho = Path(caminho) if caminho else ROOT / 'model/modelo.joblib'
        if not caminho.is_file():
            raise ModeloIndisponivel('Modelo não encontrado. Execute o treinamento antes de iniciar a aplicação.')
        try:
            self.artefato = joblib.load(caminho)
            self.modelo = self.artefato['classificador']
            self.config = self.artefato['configuracao']
            self.indice = self.artefato['indice']
            self.matriz = self.artefato['matriz_treino']
            if set(self.modelo.classes_) != set(self.config['classes']):
                raise ValueError('Classes incompatíveis')
        except Exception as erro:
            raise ModeloIndisponivel(
                'Não foi possível carregar o modelo. Verifique o arquivo e as versões das bibliotecas.'
            ) from erro
        self._suporte_equipamentos = carregar_suporte()

    def prever_ingles(self, textos):
        probabilidades = self.modelo.predict_proba(textos)
        similares = cosine_similarity(self.indice.transform(textos), self.matriz).max(axis=1)
        confiancas = probabilidades.max(axis=1)
        aceitos = (
            (confiancas >= self.config['limiar_confianca'])
            & (similares >= self.config['similaridade_minima'])
        )
        return probabilidades, similares, aceitos

    def _info_suporte(self, equip_id):
        info = self._suporte_equipamentos.get(equip_id)
        if not info:
            return {
                'nivel': 'textual_geral',
                'descricao': 'Modelo geral FMC aplicado ao relato textual.',
            }
        return info

    def _sintomas_secundarios(self, interp, principal_id=None):
        out = []
        for sid in interp['sintomas_afirmados']:
            if sid == principal_id:
                continue
            info = SINTOMAS[sid]
            classe_fmc = info['classe_fmc']
            out.append({
                'id': sid,
                'nome': info['nome'],
                'suportado_fmc': classe_fmc is not None,
                'classe_fmc_pt': ROTULOS.get(classe_fmc) if classe_fmc else None,
                'observacao': (
                    f"Associado a '{ROTULOS[classe_fmc]}' no modelo FMC."
                    if classe_fmc
                    else 'Detectado na interpretação estruturada, sem classe oferecida no modelo FMC (poucos exemplos no treino).'
                ),
            })
        return out

    def _perguntas_investigacao(self, interp):
        perguntas = []
        vm = interp.get('variaveis_motor') or {}
        sub = vm.get('subsistema')
        if sub and sub in PERGUNTAS_MOTOR:
            for p in PERGUNTAS_MOTOR[sub]:
                if p not in perguntas:
                    perguntas.append(p)
        for sid in interp['sintomas_afirmados']:
            for p in PERGUNTAS.get(sid, []):
                if p not in perguntas:
                    perguntas.append(p)
        # Se a condição de operação já foi informada no formulário ou no relato, evita pergunta redundante sobre quando ocorre.
        ja_tem_condicao = bool(interp.get('condicoes_operacionais'))
        if ja_tem_condicao:
            filtradas = [
                p for p in perguntas
                if not any(chave in p.lower() for chave in ('na partida, em carga', 'na partida, sob carga', 'quando ocorre?', 'em que momento'))
            ]
            if filtradas:
                perguntas = filtradas
        if not perguntas:
            perguntas = [
                'Qual comportamento físico específico foi observado (ruído, vibração, aquecimento, vazamento, falha de partida)?',
                'Em qual componente ou ponto do equipamento o sintoma se manifesta?',
                'O comportamento ocorre na partida, em carga ou continuamente?',
            ]
        return perguntas[:6]

    def _hipoteses_investigacao(self, interp):
        hipoteses = []
        vm = interp.get('variaveis_motor') or {}
        if interp.get('equipamento_efetivo') == 'motor' or vm:
            sub = vm.get('subsistema')
            ind = vm.get('indicio')
            if ind and ind in HIPOTESES_MOTOR:
                for h in HIPOTESES_MOTOR[ind]:
                    if h not in hipoteses:
                        hipoteses.append(h)
            if sub and sub in HIPOTESES_MOTOR:
                for h in HIPOTESES_MOTOR[sub]:
                    if h not in hipoteses:
                        hipoteses.append(h)
        for sid in interp['sintomas_afirmados']:
            for h in HIPOTESES.get(sid, []):
                if h not in hipoteses:
                    hipoteses.append(h)
        return hipoteses[:3]

    def _resumo_interpretacao(self, interp, status, motivo):
        if interp['fora_do_dominio_objetos']:
            return 'O relato menciona um equipamento ou assunto fora do escopo de máquinas mecânicas industriais.'
        eq_nome = EQUIPAMENTOS[interp['equipamento_efetivo']]['nome']
        tem_eq = interp['equipamento_efetivo'] != 'nao_identificado'
        prefixo = f'Relato sobre {eq_nome}' if tem_eq else 'Relato operacional'
        sintomas = [SINTOMAS[s]['nome'].lower() for s in interp['sintomas_afirmados']]
        negados = [SINTOMAS[s]['nome'].lower() for s in interp['sintomas_negados']]
        comps = [COMPONENTES[c][0] for c in interp['componentes']]
        fluidos = [FLUIDOS[f][0] for f in interp['fluidos']]
        locs = [NOMES_LOCALIZACOES[l].lower() for l in interp['localizacoes']]
        conds = [NOMES_CONDICOES[c].lower() for c in interp['condicoes_operacionais']]

        vm = interp.get('variaveis_motor') or {}
        partes_motor = []
        if vm.get('subsistema') and vm['subsistema'] != 'nao_informado':
            partes_motor.append(f'subsistema: {NOMES_VAR_MOTOR["subsistema"][vm["subsistema"]].lower()}')
        if vm.get('indicio') and vm['indicio'] != 'nenhum':
            partes_motor.append(f'indício: {NOMES_VAR_MOTOR["indicio"][vm["indicio"]].lower()}')

        if not sintomas:
            if negados:
                return f'{prefixo}, informando apenas ausência de {", ".join(negados)} e nenhum sintoma ativo.'
            if interp['ambiguidade']['total']:
                return f'{prefixo} com descrição geral, sem indicar um sintoma físico observável.'
            return motivo

        detalhes = list(partes_motor)
        if fluidos:
            detalhes.append(f'fluido: {", ".join(fluidos)}')
        if locs:
            detalhes.append(', '.join(locs))
        elif comps:
            detalhes.append(f'componente: {", ".join(comps)}')
        if conds:
            detalhes.append(f'condição: {", ".join(conds)}')

        frase = f'{prefixo} indicando {", ".join(sintomas)}'
        if detalhes:
            frase += f' ({"; ".join(detalhes)})'
        if negados:
            frase += f'. Negação considerada para: {", ".join(negados)}'
        return frase + '.'

    def _modulo_recomendado(self, interp):
        eq = interp['equipamento_efetivo']
        area_eq = EQUIPAMENTOS.get(eq, {}).get('area', 'geral')
        sintomas = set(interp['sintomas_afirmados'])

        if area_eq == 'transmissao' or (
            'vibracao' in sintomas and eq in {'rolamento', 'engrenagem', 'acoplamento', 'correia_polia'}
        ):
            return {
                'aba': 'vibracao',
                'titulo': 'Análise de vibração',
                'motivo': (
                    'Para defeitos em rolamentos ou transmissão, consulte o módulo de vibração para análise espectral.'
                ),
                'ativo': False,
            }

        return None

    def _montar_secoes(self, status, categoria_ou_motivo, interp, pontuacao, similaridade, principal_id=None):
        area_sel = AREAS[interp['area_selecionada']]['nome'] if interp['area_selecionada'] else 'Não informada'
        equip_sel = (
            EQUIPAMENTOS[interp['equipamento_selecionado']]['nome']
            if interp['equipamento_selecionado']
            else 'Não selecionado'
        )
        equip_efetivo = EQUIPAMENTOS[interp['equipamento_efetivo']]['nome']
        suporte = self._info_suporte(interp['equipamento_efetivo'])
        secundarios = self._sintomas_secundarios(interp, principal_id=principal_id)
        sintomas_nomes = [SINTOMAS[s]['nome'] for s in interp['sintomas_afirmados']]

        if status == 'classificado':
            subtitulo_status = 'Ocorrência identificada'
            titulo_resultado = categoria_ou_motivo
        elif sintomas_nomes and not interp['fora_do_dominio_objetos']:
            subtitulo_status = 'Sintoma reconhecido · Classificação inconclusiva'
            titulo_resultado = f'Sintoma identificado: {", ".join(sintomas_nomes)}'
        elif interp['sintomas_negados'] and not sintomas_nomes:
            subtitulo_status = 'Nenhum sintoma ativo relatado'
            titulo_resultado = 'Somente ausência de sintoma informada'
        else:
            subtitulo_status = 'Análise inconclusiva'
            titulo_resultado = 'Informações insuficientes para classificar'

        vm_raw = interp.get('variaveis_motor')
        vm_rotulos = None
        if vm_raw:
            vm_rotulos = {
                'subsistema': NOMES_VAR_MOTOR['subsistema'][vm_raw['subsistema']],
                'condicao': NOMES_VAR_MOTOR['condicao'][vm_raw['condicao']],
                'indicio': NOMES_VAR_MOTOR['indicio'][vm_raw['indicio']],
            }

        secao_a = {
            'titulo': 'A. O que o usuário informou',
            'resumo_interpretacao': self._resumo_interpretacao(interp, status, categoria_ou_motivo),
            'area_selecionada': area_sel,
            'equipamento_selecionado': equip_sel,
            'equipamento_efetivo': equip_efetivo,
            'equipamentos_texto': [EQUIPAMENTOS[e]['nome'] for e in interp['equipamentos_texto']],
            'variaveis_motor': vm_rotulos,
            'componentes': [COMPONENTES[c][0] for c in interp['componentes']],
            'fluidos': [FLUIDOS[f][0] for f in interp['fluidos']],
            'localizacoes': [NOMES_LOCALIZACOES[l] for l in interp['localizacoes']],
            'condicoes_operacionais': [NOMES_CONDICOES[c] for c in interp['condicoes_operacionais']],
            'sintomas_afirmados': sintomas_nomes,
            'sintomas_negados': [SINTOMAS[s]['nome'] for s in interp['sintomas_negados']],
            'correcoes_aplicadas': interp['correcoes_aplicadas'],
            'inconsistencia_equipamento': interp['inconsistencia_equipamento'],
        }

        secao_b = {
            'titulo': 'B. O que o modelo identificou',
            'status': status,
            'subtitulo_status': subtitulo_status,
            'titulo_resultado': titulo_resultado,
            'categoria_principal': categoria_ou_motivo if status == 'classificado' else None,
            'motivo_rejeicao': None if status == 'classificado' else categoria_ou_motivo,
            'pontuacao_calibrada': pontuacao,
            'similaridade_treino': similaridade,
            'sintomas_secundarios': secundarios,
            'suporte_equipamento': suporte,
        }

        incertezas = []
        if status == 'classificado':
            incertezas.append(
                'O relato descreve o sintoma ou modo observado; a causa física raiz não foi comprovada e exige inspeção.'
            )
        else:
            incertezas.append(categoria_ou_motivo)

        incertezas.extend(interp['ambiguidade']['motivos'])

        if 'vazamento' in interp['sintomas_afirmados'] and not interp['fluidos']:
            incertezas.append('Tipo de fluido envolvido no vazamento não foi informado.')
        if not interp['localizacoes'] and not interp['componentes']:
            incertezas.append('Componente afetado ou localização exata no equipamento não foram detalhados.')
        if not interp['condicoes_operacionais']:
            incertezas.append('Condição operacional não informada (ex.: partida, sob carga, contínua ou súbita).')
        if suporte.get('nivel') == 'textual_limitado':
            incertezas.append(suporte['descricao'])

        secao_c = {
            'titulo': 'C. O que ainda não sabemos',
            'itens': list(dict.fromkeys(incertezas)),
        }

        perguntas = self._perguntas_investigacao(interp)
        secao_d = {
            'titulo': 'D. O que pode ajudar na investigação',
            'perguntas': perguntas,
            'perguntas_prioritarias': perguntas[:2],
            'hipoteses': self._hipoteses_investigacao(interp),
            'modulo_recomendado': self._modulo_recomendado(interp),
        }

        return {
            'A_informado': secao_a,
            'B_identificado': secao_b,
            'C_incertezas': secao_c,
            'D_investigacao': secao_d,
        }

    def analisar(self, texto, area=None, equipamento=None, variaveis_motor=None):
        if not isinstance(texto, str):
            raise ValueError('A descrição deve ser um texto.')
        texto = texto.strip()
        if not texto or len(texto) > 2000:
            raise ValueError('Escreva uma descrição entre 1 e 2.000 caracteres.')

        interp = interpretar_relato(
            texto,
            area_selecionada=area,
            equipamento_selecionado=equipamento,
            variaveis_motor=variaveis_motor,
        )
        tokens = re.findall(r'[a-z]+', interp['texto_normalizado'])

        if len(tokens) < 2 or len(set(''.join(tokens))) < 3:
            secoes = self._montar_secoes(
                'rejeitado',
                'Descrição insuficiente. Informe o componente e o comportamento observado.',
                interp,
                None,
                None,
            )
            return self.rejeitar(
                'Descrição insuficiente. Informe o componente e o comportamento observado.',
                interp['termos_reconhecidos'],
                interpretacao=interp,
                secoes=secoes,
            )

        if interp['fora_do_dominio_objetos']:
            objs = ', '.join(interp['fora_do_dominio_objetos'])
            motivo = (
                f'A ocorrência menciona termo fora do domínio de máquinas mecânicas industriais ({objs}). '
                'O classificador foi treinado apenas para ocorrências mecânicas/eletromecânicas.'
            )
            secoes = self._montar_secoes('rejeitado', motivo, interp, None, None)
            return self.rejeitar(motivo, interp['termos_reconhecidos'], interpretacao=interp, secoes=secoes)

        if interp['ambiguidade']['total']:
            motivo = (
                'Relato ambíguo ou vago sem sintoma físico específico observável. '
                'Descreva o comportamento concreto (ex.: vazamento, vibração, superaquecimento, falha de partida).'
            )
            secoes = self._montar_secoes('rejeitado', motivo, interp, None, None)
            return self.rejeitar(motivo, interp['termos_reconhecidos'], interpretacao=interp, secoes=secoes)

        if interp['sintomas_negados'] and not interp['sintomas_afirmados']:
            neg_nomes = ', '.join(SINTOMAS[s]['nome'] for s in interp['sintomas_negados'])
            motivo = (
                f'A descrição apenas nega sintomas ({neg_nomes}) sem informar uma anomalia ativa. '
                'Nenhuma evidência positiva foi encaminhada ao classificador.'
            )
            secoes = self._montar_secoes('rejeitado', motivo, interp, None, None)
            return self.rejeitar(motivo, interp['termos_reconhecidos'], interpretacao=interp, secoes=secoes)

        if interp['sintomas_sem_classe_verbal']:
            motivo = (
                'A ocorrência descrita ("não desliga" / "não para") corresponde a modos sem exemplos suficientes no treino FMC.'
            )
            secoes = self._montar_secoes('rejeitado', motivo, interp, None, None)
            return self.rejeitar(motivo, interp['termos_reconhecidos'], interpretacao=interp, secoes=secoes)

        tem_contexto = bool(
            interp['equipamentos_texto']
            or interp['componentes']
            or (interp['equipamento_selecionado'] and interp['equipamento_selecionado'] != 'nao_identificado')
        )
        if not tem_contexto:
            motivo = (
                'Informe o equipamento ou componente mecânico observado para contextualizar o sintoma.'
            )
            secoes = self._montar_secoes('rejeitado', motivo, interp, None, None)
            return self.rejeitar(motivo, interp['termos_reconhecidos'], interpretacao=interp, secoes=secoes)

        if not interp['sintomas_afirmados']:
            motivo = (
                'Não foi reconhecido sintoma operacional ou estrutural específico na descrição. '
                'Acrescente o comportamento observado no equipamento.'
            )
            secoes = self._montar_secoes('rejeitado', motivo, interp, None, None)
            return self.rejeitar(motivo, interp['termos_reconhecidos'], interpretacao=interp, secoes=secoes)

        suportados = [s for s in interp['sintomas_afirmados'] if SINTOMAS[s]['classe_fmc'] is not None]
        if not suportados:
            nao_ofer = ', '.join(SINTOMAS[s]['nome'] for s in interp['sintomas_afirmados'])
            motivo = (
                f'O sintoma identificado ({nao_ofer}) foi extraído na interpretação, '
                'mas pertence a categoria sem classe oferecida pelo modelo FMC por insuficiência de exemplos no treino.'
            )
            secoes = self._montar_secoes('rejeitado', motivo, interp, None, None)
            return self.rejeitar(
                motivo,
                interp['termos_reconhecidos'],
                interpretacao=interp,
                secoes=secoes,
                sintomas_secundarios=self._sintomas_secundarios(interp),
            )

        principal_id = suportados[0]
        query_en = consulta_en_para_sintoma(principal_id, interp)
        probabilidades, similaridade, aceitos = self.prever_ingles([query_en])
        melhor = int(probabilidades[0].argmax())
        confianca = float(probabilidades[0, melhor])
        sim = float(similaridade[0])

        if not aceitos[0]:
            motivo = (
                'O modelo não encontrou evidência textual suficiente acima do limiar mínimo (40%) '
                'para sugerir uma categoria com segurança.'
            )
            secoes = self._montar_secoes('rejeitado', motivo, interp, confianca, sim, principal_id=principal_id)
            return self.rejeitar(
                motivo,
                interp['termos_reconhecidos'],
                confianca,
                sim,
                interpretacao=interp,
                secoes=secoes,
                sintomas_secundarios=self._sintomas_secundarios(interp, principal_id=principal_id),
            )

        classe = str(self.modelo.classes_[melhor])
        categoria_pt = ROTULOS[classe]
        secundarios = self._sintomas_secundarios(interp, principal_id=principal_id)
        secoes = self._montar_secoes('classificado', categoria_pt, interp, confianca, sim, principal_id=principal_id)

        explicacao = (
            'O classificador congelado identificou padrões textuais associados a essa categoria a partir da '
            'extração semântica das cláusulas afirmativas. A saída apoia triagem inicial e não comprova causa física.'
        )
        if secundarios:
            nomes_sec = ', '.join(s['nome'] for s in secundarios)
            explicacao += f' Sintoma(s) adicional(is) identificado(s) no mesmo relato: {nomes_sec}.'

        return {
            'status': 'classificado',
            'categoria': categoria_pt,
            'pontuacao': confianca,
            'similaridade': sim,
            'termos_reconhecidos': interp['termos_reconhecidos'],
            'explicacao': explicacao,
            'aviso': AVISO,
            'limite_idioma': (
                'Interpretação híbrida 0.3 (normalização PT-BR + escopo de negação + SVM linear congelada em inglês); '
                'contextos inéditos ou múltiplos defeitos exigem inspeção técnica.'
            ),
            'estrategia': 'hibrida_0.3',
            'interpretacao': interp,
            'sintomas_secundarios': secundarios,
            'secoes': secoes,
        }

    @staticmethod
    def rejeitar(
        motivo,
        termos=None,
        pontuacao=None,
        similaridade=None,
        interpretacao=None,
        secoes=None,
        sintomas_secundarios=None,
    ):
        return {
            'status': 'rejeitado',
            'categoria': None,
            'explicacao': motivo,
            'termos_reconhecidos': list(dict.fromkeys(termos or [])),
            'pontuacao': pontuacao,
            'similaridade': similaridade,
            'aviso': AVISO,
            'limite_idioma': (
                'Triagem conservadora ativa: entradas ambíguas, fora do domínio, puramente negadas ou de classes não suportadas são rejeitadas.'
            ),
            'estrategia': 'hibrida_0.3',
            'interpretacao': interpretacao,
            'sintomas_secundarios': sintomas_secundarios or [],
            'secoes': secoes,
        }
