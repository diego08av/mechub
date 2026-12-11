"""Rotas isoladas do módulo de vibração; upload binário sem dependência multipart."""
import json
import logging
import math
from fastapi import APIRouter, Query, Request
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict
from services.dados import ROOT
from services.vibracao import AnalisadorVibracao, ModeloVibracaoIndisponivel, ROTULOS, LIMITES, ler_arquivo

router = APIRouter(prefix='/api/vibracao')
logger = logging.getLogger(__name__)
MAX_BYTES = 32*1024*1024
IDS_EXEMPLOS = (97,105,118,130)


def carregar_modelo(app):
    app.state.analisador_vibracao = None
    app.state.erro_vibracao = None
    try:
        app.state.analisador_vibracao = AnalisadorVibracao()
    except ModeloVibracaoIndisponivel as erro:
        app.state.erro_vibracao = str(erro)


def erro(mensagem, status=422):
    return JSONResponse(status_code=status,content={'mensagem':mensagem})


@router.get('/estado')
def estado(request: Request):
    a = getattr(request.app.state,'analisador_vibracao',None)
    resposta = dict(disponivel=a is not None,mensagem='Modelo experimental de vibração carregado.' if a else 'Modelo de vibração indisponível.',
                    modelo=a.config['modelo'] if a else None,
                    meta_validacao_atingida=a.config['meta_validacao_atingida'] if a else False,
                    aviso_validacao=('Meta de desempenho seletivo não atingida na validação; sem conclusão afirmativa.'
                                     if a and not a.config['meta_validacao_atingida'] else None),
                    classes=[dict(id=k,nome=v) for k,v in ROTULOS.items()],
                    classes_nao_suportadas=['gaiola','desbalanceamento','desalinhamento'],
                    formatos=['mat','csv'],fs_suportadas=[12000,48000],limites=LIMITES)
    return JSONResponse(status_code=200 if a else 503,content=resposta)


def exemplos():
    p=ROOT/'dados/manifesto_cwru.json'
    if not p.exists():
        return []
    m=json.loads(p.read_text(encoding='utf-8'))
    return [i for i in m['arquivos'] if i['id'] in IDS_EXEMPLOS and i['particao']=='treino']


@router.get('/exemplos')
def listar_exemplos():
    return dict(exemplos=[dict(id=i['id'],nome=f"CWRU {i['id']} · referência: {ROTULOS[i['classe']]}",
                              rotacao_rpm=i['rpm'],fs_hz=i['fs_original'],canal=i['canal'],
                              origem='CWRU — exemplo de treino, não avaliação independente',particao='treino') for i in exemplos()])


class Exemplo(BaseModel):
    model_config=ConfigDict(strict=True,extra='forbid')
    id: int


@router.post('/exemplo')
def analisar_exemplo(dados: Exemplo, request: Request):
    a=getattr(request.app.state,'analisador_vibracao',None)
    if a is None:
        return erro('Modelo de vibração indisponível.',503)
    item=next((i for i in exemplos() if i['id']==dados.id),None)
    if item is None:
        return erro('Exemplo de vibração não encontrado.',404)
    try:
        x,chave=ler_arquivo((ROOT/item['arquivo']).read_bytes(),f"{item['id']}.mat",item['fs_original'],item['canal'])
        r=a.analisar(x,item['rpm'],item['fs_original'],True)
        # O contexto da bancada é conhecido, mas a unidade/calibração do MAT
        # não está explicitada pelo portal. Não converter nem afirmar g.
        r['grandezas']['unidade']='u.a. (unidade original CWRU)'
        r['grandezas']['unidade_confirmada']=False
        r['alertas'].append('A unidade/calibração dos valores MAT não foi confirmada na documentação oficial; amplitudes em unidades originais CWRU.')
        r['origem']=dict(tipo='exemplo_benchmark',arquivo=f"{item['id']}.mat",particao='treino',
                         canal=chave,rpm_origem=item['rpm_origem'],
                         aviso='Exemplo real pertencente ao treino. Demonstração não é avaliação independente.')
        return r
    except (ValueError,OSError) as exc:
        return erro(str(exc))
    except Exception:
        logger.exception('Erro no exemplo de vibração')
        return erro('Erro interno ao processar o sinal de vibração.',500)


@router.post('/analisar')
async def analisar(request: Request, nome_arquivo: str=Query(max_length=200),
                   fs_hz: int=Query(), rotacao_rpm: float=Query(),
                   canal: str | None=Query(default=None,max_length=100),contexto_confirmado: bool=False):
    a=getattr(request.app.state,'analisador_vibracao',None)
    if a is None:
        return erro('Modelo de vibração indisponível.',503)
    if not math.isfinite(rotacao_rpm) or not 0<rotacao_rpm<=1e6:
        return erro('Informe uma rotação positiva e finita de até 1 milhão de rpm.')
    dados=bytearray()
    try:
        async for bloco in request.stream():
            dados.extend(bloco)
            if len(dados)>MAX_BYTES:
                return erro('Arquivo maior que o limite de 32 MB.',413)
        x,chave=ler_arquivo(bytes(dados),nome_arquivo,fs_hz,canal)
        r=a.analisar(x,rotacao_rpm,fs_hz,contexto_confirmado)
        r['origem']=dict(tipo='upload',arquivo=nome_arquivo,canal=chave,rpm_origem='parametro_usuario')
        return r
    except ValueError as exc:
        return erro(str(exc))
    except Exception:
        logger.exception('Erro ao analisar upload de vibração')
        return erro('Erro interno ao processar o sinal de vibração.',500)
