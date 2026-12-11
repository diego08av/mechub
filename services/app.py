"""API local; apenas carrega os modelos existentes, nunca treina em requisições."""
from contextlib import asynccontextmanager
import json
from typing import Any
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, ConfigDict, Field
from services import assistente_gemini
from services.api_vibracao import router as vibracao_router, carregar_modelo as carregar_vibracao
from services.dados import ROOT
from services.idioma import ROTULOS
from services.inferencia import Analisador, ModeloIndisponivel
from services.operacional import (
    AnalisadorOperacional,
    ModeloOperacionalIndisponivel,
    ROTULOS_OPERACIONAIS,
)
from services.taxonomia import VARIAVEIS_MOTOR, catalogo_para_interface


@asynccontextmanager
async def ciclo(app):
    app.state.analisador = None
    app.state.erro_modelo = None
    try:
        app.state.analisador = Analisador()
    except ModeloIndisponivel as erro:
        app.state.erro_modelo = str(erro)

    app.state.analisador_operacional = None
    app.state.erro_operacional = None
    try:
        app.state.analisador_operacional = AnalisadorOperacional()
    except ModeloOperacionalIndisponivel as erro:
        app.state.erro_operacional = str(erro)

    carregar_vibracao(app)
    yield


app = FastAPI(
    title='Mecânica IA',
    description='Plataforma modular experimental de IA aplicada à Engenharia Mecânica.',
    lifespan=ciclo,
    docs_url=None,
    redoc_url=None,
    openapi_url=None,
)
app.mount('/static', StaticFiles(directory=ROOT / 'static'), name='static')
app.include_router(vibracao_router)


class Descricao(BaseModel):
    model_config = ConfigDict(strict=True, extra='forbid')
    texto: str = Field(min_length=1, max_length=2000)
    area: str | None = Field(default=None, max_length=64)
    equipamento: str | None = Field(default=None, max_length=64)
    variaveis_motor: dict[str, str] | None = Field(default=None)
    usar_ia: bool = Field(default=False)


class PerguntaAssistente(BaseModel):
    model_config = ConfigDict(strict=True, extra='forbid')
    pergunta: str = Field(min_length=2, max_length=600)
    contexto: dict[str, Any] = Field(default_factory=dict)
    historico: list[dict[str, str]] = Field(default_factory=list, max_length=12)


class DadosOperacionais(BaseModel):
    model_config = ConfigDict(strict=True, extra='forbid')
    tipo: str = Field(min_length=1, max_length=1)
    temperatura_ar_c: float = Field(gt=-273.15, le=1000000)
    temperatura_processo_c: float = Field(gt=-273.15, le=1000000)
    rotacao_rpm: float = Field(gt=0, le=1000000)
    torque_nm: float = Field(ge=0, le=1000000)
    desgaste_min: float = Field(ge=0, le=1000000)


@app.exception_handler(RequestValidationError)
async def validacao(request: Request, erro):
    if request.url.path.startswith('/api/vibracao'):
        return JSONResponse(status_code=422, content={'mensagem': 'Informe os parâmetros de vibração válidos: arquivo, amostragem em Hz e rotação em rpm; para exemplos, envie apenas o id numérico.'})
    if request.url.path.startswith('/api/operacional'):
        return JSONResponse(
            status_code=422,
            content={
                'mensagem': (
                    'Envie parâmetros físicos válidos: tipo (L, M ou H), '
                    'temperaturas acima de -273,15 °C, rotação maior que 0 rpm, torque e desgaste não negativos.'
                )
            },
        )
    if request.url.path.startswith('/api/assistente'):
        return JSONResponse(
            status_code=422,
            content={
                'mensagem': (
                    'Envie uma pergunta válida (entre 2 e 600 caracteres) e, opcionalmente, '
                    'os campos contexto e historico.'
                )
            },
        )
    return JSONResponse(
        status_code=422,
        content={
            'mensagem': (
                'Envie apenas texto válido (entre 1 e 2.000 caracteres) e os campos opcionais '
                'area, equipamento, variaveis_motor e usar_ia; ajuste a descrição e tente novamente.'
            )
        },
    )


@app.get('/')
def inicio():
    mechub_index = ROOT / 'static' / 'mechub' / 'index.html'
    if mechub_index.is_file():
        return FileResponse(mechub_index)
    return FileResponse(ROOT / 'templates/index.html')


@app.get('/api/estado')
def estado(request: Request):
    analisador = request.app.state.analisador
    if analisador is None:
        return JSONResponse(
            status_code=503,
            content={
                'disponivel': False,
                'mensagem': request.app.state.erro_modelo,
                'assistente_ia': assistente_gemini.status_assistente(),
            },
        )
    return {
        'disponivel': True,
        'modelo': 'SVM linear calibrada + interpretação híbrida 0.3',
        'estrategia': 'hibrida_0.3',
        'categorias': [ROTULOS[c] for c in analisador.config['classes']],
        'mensagem': 'Modelo textual e camada semântica PT-BR carregados localmente.',
        'assistente_ia': assistente_gemini.status_assistente(),
    }


@app.get('/api/catalogo/equipamentos')
def catalogo_equipamentos():
    resumo_path = ROOT / 'resultados' / 'catalogo_resumo.json'
    resumo_fontes = {}
    if resumo_path.is_file():
        resumo_fontes = json.loads(resumo_path.read_text(encoding='utf-8')).get('fontes', {})
    return {
        'versao': '0.3',
        'areas': catalogo_para_interface(),
        'variaveis_motor': VARIAVEIS_MOTOR,
        'fontes': resumo_fontes,
    }


@app.post('/api/analisar')
def analisar(dados: Descricao, request: Request):
    analisador = request.app.state.analisador
    if analisador is None:
        return JSONResponse(
            status_code=503,
            content={'mensagem': request.app.state.erro_modelo or 'Modelo indisponível.'},
        )
    try:
        if dados.area is None and dados.equipamento is None and dados.variaveis_motor is None:
            resultado = analisador.analisar(dados.texto)
        else:
            resultado = analisador.analisar(
                dados.texto,
                area=dados.area,
                equipamento=dados.equipamento,
                variaveis_motor=dados.variaveis_motor,
            )
    except ValueError as erro:
        return JSONResponse(status_code=422, content={'mensagem': str(erro)})
    except Exception:
        return JSONResponse(
            status_code=500,
            content={'mensagem': 'Não foi possível concluir a análise. Tente novamente ou reinicie a aplicação.'},
        )

    resposta = dict(resultado)
    if not dados.usar_ia:
        resposta['assistente_ia'] = {
            'usado': False,
            'origem': 'local',
            'modelo': None,
            'interpretacao': None,
            'perguntas': None,
            'nota_origem': 'Explicação gerada localmente sem chamada a API externa.',
            'erro_fallback': None,
        }
    else:
        resposta['assistente_ia'] = assistente_gemini.enriquecer_interpretacao(dados.texto, resultado)
    return resposta


@app.post('/api/assistente/perguntar')
def perguntar_assistente(dados: PerguntaAssistente):
    pergunta_limpa = dados.pergunta.strip()
    if len(pergunta_limpa) < 2:
        return JSONResponse(
            status_code=422,
            content={'mensagem': 'Escreva uma pergunta com pelo menos 2 caracteres.'},
        )
    try:
        return assistente_gemini.responder_pergunta(
            pergunta_limpa,
            dados.contexto,
            dados.historico,
        )
    except Exception:
        return JSONResponse(
            status_code=500,
            content={'mensagem': 'Não foi possível responder à pergunta no momento. Tente novamente.'},
        )


@app.get('/api/operacional/estado')
def estado_operacional(request: Request):
    analisador = request.app.state.analisador_operacional
    if analisador is None:
        return JSONResponse(
            status_code=503,
            content={'disponivel': False, 'mensagem': request.app.state.erro_operacional},
        )
    chaves = analisador.config.get('classes') or (['Normal'] + list(analisador.config.get('modos', [])))
    return {
        'disponivel': True,
        'modelo': analisador.config['modelo'],
        'tipo_arquitetura': analisador.tipo_arquitetura,
        'dataset': analisador.config['dataset'],
        'sintetico': analisador.config['sintetico'],
        'classes': [ROTULOS_OPERACIONAIS[c] for c in chaves],
        'mensagem': 'Modelo operacional AI4I 2020 (sintético) carregado localmente.',
    }


@app.post('/api/operacional/analisar')
def analisar_operacional(dados: DadosOperacionais, request: Request):
    analisador = request.app.state.analisador_operacional
    if analisador is None:
        return JSONResponse(
            status_code=503,
            content={'mensagem': request.app.state.erro_operacional or 'Modelo operacional indisponível.'},
        )
    try:
        return analisador.analisar(
            tipo=dados.tipo,
            temperatura_ar_c=dados.temperatura_ar_c,
            temperatura_processo_c=dados.temperatura_processo_c,
            rotacao_rpm=dados.rotacao_rpm,
            torque_nm=dados.torque_nm,
            desgaste_min=dados.desgaste_min,
        )
    except ValueError as erro:
        return JSONResponse(status_code=422, content={'mensagem': str(erro)})
    except Exception:
        return JSONResponse(
            status_code=500,
            content={'mensagem': 'Não foi possível concluir a análise operacional. Tente novamente.'},
        )
