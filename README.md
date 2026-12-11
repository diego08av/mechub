# MecHub — Mecânica IA

Aplicação acadêmica de Engenharia Mecânica da Universidade Federal de Sergipe (UFS), com interface web para explorar ocorrências mecânicas, condições de usinagem e sinais de vibração.

## Funcionalidades

- Análise experimental de relatos de manutenção em português.
- Consulta de condições operacionais de usinagem.
- Visualização e análise exploratória de sinais de rolamentos.
- Interface em português e API local.

## Tecnologias

Python, FastAPI, scikit-learn, NumPy, SciPy, React e TypeScript.

## Execução local

Requer Python 3.12. Na raiz do projeto, no PowerShell:

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn services.app:app --host 127.0.0.1 --port 8000
```

Abra http://127.0.0.1:8000. A classificação depende dos artefatos locais compatíveis, que não acompanham este repositório. O código-fonte, isoladamente, não fornece todos os recursos necessários para uma demonstração completa.

A edição pública utiliza respostas locais. A integração conversacional externa e os relatórios de experimentos não acompanham esta cópia.

## Organização

| Pasta | Conteúdo |
| --- | --- |
| `services/` | API e processamento |
| `src/` | Interface React |
| `templates/` e `static/` | Interface e recursos locais |
| `docs/imagens/` | Capturas da aplicação |

## Limitações

Projeto experimental e educacional. Não substitui inspeção técnica, não determina causa física de falhas e não está preparado para exposição direta do servidor à internet. O módulo de vibração apresenta resultados exploratórios.

## Licença e referências

O código novo segue a [licença do repositório](LICENSE). Dados e recursos de terceiros mantêm seus próprios termos. Os conjuntos originais e os modelos locais não são redistribuídos aqui.

Referências: [MWO2KG/Echidna](https://github.com/nlp-tlp/mwo2kg-and-echidna) e [CWRU Bearing Data Center](https://engineering.case.edu/bearingdatacenter).

Esta edição reúne o código de execução da aplicação. Materiais de desenvolvimento interno e preparação dos modelos não fazem parte da distribuição pública.
