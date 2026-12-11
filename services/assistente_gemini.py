"""Respostas locais da edição pública."""
from __future__ import annotations
from typing import Any

def _limpar_lista_str(itens: Any, limite: int = 6) -> list[str]:
    if not isinstance(itens, list):
        return []
    saida: list[str] = []
    for item in itens:
        if isinstance(item, str):
            texto = ' '.join(item.split()).strip()
            if texto and texto not in saida:
                saida.append(texto)
        elif isinstance(item, dict):
            nome = item.get('nome') or item.get('texto')
            if isinstance(nome, str):
                texto = ' '.join(nome.split()).strip()
                if texto and texto not in saida:
                    saida.append(texto)
    return saida[:limite]



def _sanitizar_contexto_chat(contexto: dict[str, Any] | None) -> dict[str, Any]:
    ctx = contexto if isinstance(contexto, dict) else {}
    secoes = ctx.get('secoes') if isinstance(ctx.get('secoes'), dict) else {}
    sec_a = secoes.get('A_informado') if isinstance(secoes.get('A_informado'), dict) else {}
    sec_b = secoes.get('B_identificado') if isinstance(secoes.get('B_identificado'), dict) else {}
    sec_c = secoes.get('C_incertezas') if isinstance(secoes.get('C_incertezas'), dict) else {}
    sec_d = secoes.get('D_investigacao') if isinstance(secoes.get('D_investigacao'), dict) else {}

    interpretacao = ctx.get('interpretacao')
    if not isinstance(interpretacao, str):
        interpretacao = sec_a.get('resumo_interpretacao') or ctx.get('explicacao') or ''

    hipoteses = _limpar_lista_str(ctx.get('hipoteses') or sec_d.get('hipoteses'), limite=5)
    perguntas = _limpar_lista_str(
        ctx.get('perguntas') or sec_d.get('perguntas_prioritarias') or sec_d.get('perguntas'),
        limite=5,
    )
    incertezas = _limpar_lista_str(ctx.get('incertezas') or sec_c.get('itens'), limite=6)
    sintomas_sec = _limpar_lista_str(
        ctx.get('sintomas_secundarios') or sec_b.get('sintomas_secundarios'),
        limite=5,
    )

    variaveis_motor = ctx.get('variaveis_motor')
    if not isinstance(variaveis_motor, dict):
        variaveis_motor = sec_a.get('variaveis_motor') if isinstance(sec_a.get('variaveis_motor'), dict) else None

    return {
        'relato': str(ctx.get('relato') or '').strip()[:2000] or None,
        'area': str(ctx.get('area') or sec_a.get('area_selecionada') or '').strip() or None,
        'equipamento': str(ctx.get('equipamento') or sec_a.get('equipamento_efetivo') or '').strip() or None,
        'variaveis_motor': variaveis_motor,
        'status': str(ctx.get('status') or sec_b.get('status') or '').strip() or None,
        'categoria': str(ctx.get('categoria') or sec_b.get('categoria_principal') or '').strip() or None,
        'interpretacao': str(interpretacao).strip()[:1200] or None,
        'hipoteses': hipoteses,
        'perguntas': perguntas,
        'incertezas': incertezas,
        'sintomas_secundarios': sintomas_sec,
    }



def _montar_resposta_local(pergunta: str, contexto: dict[str, Any]) -> str:
    ctx = _sanitizar_contexto_chat(contexto)
    pergunta_low = (pergunta or '').lower()

    status = ctx['status']
    categoria = ctx['categoria']
    equipamento = ctx['equipamento']
    interpretacao = ctx['interpretacao']
    hipoteses = ctx['hipoteses']
    perguntas = ctx['perguntas']
    incertezas = ctx['incertezas']
    sintomas_sec = ctx['sintomas_secundarios']

    tem_conteudo = any([status, categoria, interpretacao, hipoteses, perguntas, incertezas])
    if not tem_conteudo:
        return (
            'Ainda não há contexto suficiente de uma análise ativa para responder com segurança. '
            'Execute primeiro a análise de um relato informando o equipamento, o sintoma físico observado '
            'e em qual condição operacional ele ocorre.'
        )

    partes: list[str] = []

    if status == 'rejeitado':
        cabecalho = (
            'Na triagem local atual, o relato permaneceu inconclusivo/rejeitado — '
            'não é seguro atribuir uma categoria confirmada sem mais evidências.'
        )
        if interpretacao:
            cabecalho += f' Resumo atual: {interpretacao}'
        partes.append(cabecalho)
    else:
        alvo = f' em {equipamento}' if equipamento and equipamento.lower() != 'não identificado' else ''
        if categoria:
            cabecalho = (
                f'Com base na triagem local atual, a ocorrência{alvo} foi associada à categoria '
                f'"{categoria}" (triagem inicial, não causa raiz comprovada).'
            )
        else:
            cabecalho = f'Com base no contexto atual da ocorrência{alvo}, as informações disponíveis são de triagem inicial.'
        if sintomas_sec:
            cabecalho += f' Também foram citados sintomas adicionais: {", ".join(sintomas_sec)}.'
        partes.append(cabecalho)

    foco_risco = any(k in pergunta_low for k in ('risco', 'continuar', 'operando', 'operar', 'parar', 'segur', 'perigo'))
    foco_checagem = any(k in pergunta_low for k in ('checar', 'verific', 'primeiro', 'medir', 'desmont', 'inspec', 'passo'))

    if foco_risco:
        partes.append(
            'Segurança operacional: não é recomendável manter o equipamento operando se houver evolução de '
            'temperatura, vibração, ruído anormal, perda de fluido ou queda de desempenho. Antes de qualquer '
            'intervenção ou abertura, realize parada segura, bloqueio/desenergização, despressurização e '
            'avaliação presencial por profissional habilitado.'
        )

    if hipoteses:
        rotulo_hip = (
            'Pontos prioritários de verificação em campo (hipóteses de inspeção, não causas comprovadas): '
            if foco_checagem
            else 'Hipóteses de inspeção levantadas no contexto atual (não comprovadas): '
        )
        partes.append(rotulo_hip + '; '.join(hipoteses[:3]) + '.')

    if incertezas:
        partes.append('Limites e incertezas em aberto: ' + ' '.join(incertezas[:2]))

    if perguntas:
        rotulo_perg = (
            'Antes de desmontar, vale esclarecer: '
            if foco_checagem
            else 'Perguntas úteis para orientar a próxima verificação: '
        )
        partes.append(rotulo_perg + ' '.join(perguntas[:2]))

    return '\n\n'.join(partes)



def status_assistente() -> dict[str, Any]:
    return {'disponivel': False, 'provedor': None, 'modelo': None, 'modo': 'local_offline', 'mensagem': 'Edição pública com processamento local.'}

def enriquecer_interpretacao(relato: str, resultado_local: dict[str, Any]) -> dict[str, Any]:
    return {'usado': False, 'origem': 'local', 'modelo': None, 'relevante_mecanica': None, 'titulo_curto': None, 'interpretacao': None, 'hipoteses': [], 'perguntas': None, 'nota_origem': 'Mantida a interpretação local.', 'erro_fallback': 'integracao_nao_incluida'}

def responder_pergunta(pergunta: str, contexto: dict[str, Any], historico: list[dict[str, Any]] | None = None) -> dict[str, Any]:
    return {'resposta': _montar_resposta_local(pergunta, contexto), 'origem': 'local', 'modelo': None, 'aviso': 'Não substitui inspeção técnica em campo.', 'erro_fallback': None}
