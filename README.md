# MecHub
### Do relato de manutenção à exploração de sinais mecânicos.

Uma aplicação de Engenharia Mecânica para organizar o que foi observado em campo, explorar condições de usinagem e visualizar sinais de vibração. A interface reúne três caminhos de análise em um só lugar.

![Exemplo de análise de um relato de manutenção](docs/imagens/atual_textual_classificado.png)
*Captura de uma versão da interface: o relato menciona vibração e nega superaquecimento.*

## Experimente este caso

> “O motor não está superaquecendo, mas está vibrando muito.”

1. Abra **Análise de relato** e selecione a área e o equipamento.
2. Descreva a ocorrência em português e solicite a análise.
3. Leia a ocorrência identificada, as hipóteses para inspeção e as perguntas de acompanhamento.
4. Complemente a investigação com medições na área de **Dados operacionais**.

Na captura, a saída destaca **vibração**, considerando a negação de superaquecimento. As hipóteses orientam uma verificação; a causa física exige inspeção.

## Três formas de explorar uma ocorrência

| Você tem… | Caminho na aplicação | O que pode consultar |
| --- | --- | --- |
| Uma descrição do problema | Análise de relato | Interpretação do texto e pontos a verificar |
| Medições de operação | Usinagem / Dados operacionais | Avaliação experimental das condições informadas |
| Um sinal de rolamento | Vibração | Visualizações no tempo e na frequência |

## Executar localmente

Requer **Python 3.12**. No PowerShell, na raiz do projeto:

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn services.app:app --host 127.0.0.1 --port 8000
```

Abra **http://127.0.0.1:8000**.

**Disponibilidade da demonstração:** os recursos de classificação dependem de artefatos locais compatíveis, que não acompanham esta distribuição. Clonar e iniciar o servidor não habilita todas as análises. As capturas documentam a aplicação em funcionamento e podem apresentar diferenças visuais entre versões.

## Por dentro do projeto

**Python · FastAPI · scikit-learn · NumPy · SciPy · React · TypeScript**

- `services/`: API e processamento das solicitações.
- `src/`: interface React.
- `templates/` e `static/`: interface e recursos servidos localmente.
- `docs/imagens/`: capturas da aplicação.

Projeto acadêmico de Engenharia Mecânica da **Universidade Federal de Sergipe (UFS)**. A análise é experimental e não substitui avaliação por profissional habilitado. O servidor deve ser utilizado em ambiente local.

## Licença e referências

Consulte a [licença](LICENSE). Recursos de terceiros mantêm seus próprios termos.

Referências: [MWO2KG/Echidna](https://github.com/nlp-tlp/mwo2kg-and-echidna) · [CWRU Bearing Data Center](https://engineering.case.edu/bearingdatacenter).
