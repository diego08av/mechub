# MecHub
### Do relato de manutenção à exploração de sinais mecânicos.

Uma aplicação de Engenharia Mecânica para organizar o que foi observado em campo, explorar condições de usinagem e visualizar sinais de vibração. A interface reúne três caminhos de análise em um só lugar.

![Exemplo de análise de um relato de manutenção](docs/imagens/atual_textual_classificado.png)
*Captura de uma versão da interface: o relato menciona vibração e nega superaquecimento.*

<details>
<summary>Navegar pelo README</summary>

- [Experimente este caso](#experimente-este-caso)
- [Três formas de explorar uma ocorrência](#três-formas-de-explorar-uma-ocorrência)
- [Como a análise percorre a aplicação](#como-a-análise-percorre-a-aplicação)
- [Explorar a API](#explorar-a-api)
- [Interface, API e processamento](#interface-api-e-processamento)
- [Dúvidas frequentes](#dúvidas-frequentes)
- [Executar localmente](#executar-localmente)
- [Por dentro do projeto](#por-dentro-do-projeto)
- [Licença e referências](#licença-e-referências)

</details>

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

## Como a análise percorre a aplicação

```mermaid
flowchart LR
    A["Escolher módulo"] --> B{"Qual informação você tem?"}
    B --> C["Relato em português"]
    B --> D["Medições de usinagem"]
    B --> E["Arquivo de vibração"]
    C --> F["API local"]
    D --> F
    E --> F
    F --> G["Resultados e visualizações"]
    G --> H["Interpretar e verificar em campo"]
```

### 1. Relatos: dar contexto ao que aconteceu

O ponto de partida é uma descrição do que foi observado. A área e o equipamento ajudam a contextualizar a ocorrência. Um relato útil identifica o componente, descreve o comportamento e distingue o que foi observado do que está sendo apenas suspeitado.

| Entrada de exemplo | O que observar na leitura |
| --- | --- |
| “O motor não está superaquecendo, mas está vibrando muito.” | A negação deve ser considerada; vibração é a ocorrência afirmada |
| “A bomba apresenta ruído durante a operação.” | O texto descreve um sintoma; a causa ainda precisa ser investigada |
| Um relato sem informação suficiente | Verifique se a interpretação tem contexto para ser utilizada |

O primeiro caso está documentado na captura acima. Os outros são sugestões de entrada para explorar a aplicação, sem uma resposta fixa prometida.

**Como ler o resultado:** comece pela ocorrência identificada, leia a interpretação e só então consulte as hipóteses e perguntas. Uma hipótese apresentada pela ferramenta não comprova que determinado componente falhou.

### 2. Usinagem: sair do texto e entrar nas grandezas

O formulário operacional recebe:

| Campo | Unidade ou formato | Exemplo ilustrativo |
| --- | --- | --- |
| Tipo de produto | Uma letra, conforme as opções da interface | L |
| Temperatura do ar | °C | 25 |
| Temperatura do processo | °C | 35 |
| Rotação | rpm | 1500 |
| Torque | N·m | 40 |
| Desgaste acumulado | min | 100 |

Esses valores exemplificam o preenchimento; não representam uma condição universal de operação segura.

As grandezas também permitem uma leitura física. Para **1500 rpm** e **40 N·m**, por exemplo:

```text
Velocidade angular = 2 × π × 1500 / 60 ≈ 157,08 rad/s
Potência mecânica = torque × velocidade angular ≈ 6,28 kW
Diferença entre temperaturas informadas = 35 − 25 = 10 °C
```

Esse cálculo ilustra a relação entre as entradas. A conclusão do módulo depende dos recursos locais disponíveis e do contexto do processo.

### 3. Vibração: relacionar sinal, amostragem e rotação

A interface permite selecionar exemplos disponíveis ou enviar arquivos **CSV/MAT**. No envio, informe a frequência de amostragem em **Hz**, a rotação em **rpm** e o canal quando necessário. A disponibilidade de exemplos e análises depende dos arquivos presentes na instalação.

A frequência de amostragem descreve como o sinal foi adquirido; a rotação descreve o movimento da máquina. São informações diferentes. Utilizar valores incorretos compromete a interpretação dos gráficos.

O módulo reúne visualizações temporais e espectrais. Um pico no espectro é uma observação para investigação, não uma confirmação isolada da causa de falha.

## Explorar a API

Com o servidor iniciado, a documentação interativa do FastAPI fica em **http://127.0.0.1:8000/docs**.

| Recurso | Método e endereço |
| --- | --- |
| Disponibilidade da análise textual | `GET /api/estado` |
| Catálogo de áreas e equipamentos | `GET /api/catalogo/equipamentos` |
| Análise de relato | `POST /api/analisar` |
| Disponibilidade operacional | `GET /api/operacional/estado` |
| Análise operacional | `POST /api/operacional/analisar` |
| Disponibilidade da vibração | `GET /api/vibracao/estado` |

Exemplo de chamada no PowerShell:

```powershell
$corpo = @{
    texto = "O motor não está superaquecendo, mas está vibrando muito."
} | ConvertTo-Json

Invoke-RestMethod -Method Post `
    -Uri "http://127.0.0.1:8000/api/analisar" `
    -ContentType "application/json; charset=utf-8" `
    -Body ([Text.Encoding]::UTF8.GetBytes($corpo))
```

A chamada mostra o contrato de entrada. Se os artefatos necessários não estiverem instalados, o serviço pode responder **503** com uma mensagem de indisponibilidade. Entradas inválidas recebem **422**.

## Interface, API e processamento

```text
Navegador
   └─ Interface React / recursos estáticos
       └─ API FastAPI
           ├─ Relatos e contexto mecânico
           ├─ Condições operacionais
           └─ Processamento de vibração
```

Os módulos possuem verificações de disponibilidade próprias. Assim, iniciar o servidor e ter um módulo pronto para analisar são etapas distintas.

## Dúvidas frequentes

**A página abriu, mas a análise não funciona.**  
Consulte o estado do módulo na API e a mensagem apresentada na interface. Esta distribuição não inclui todos os artefatos necessários à execução completa.

**Preciso iniciar um servidor React separado?**  
Para a execução local descrita aqui, o FastAPI serve a interface já incluída no repositório. O código em `src/` documenta a implementação da interface.

**Posso usar o resultado como laudo?**  
A proposta é exploração acadêmica e apoio à interpretação. A ferramenta não emite laudo nem comprova uma causa física.

## Executar localmente

Requer **Python 3.12**. Primeiro obtenha o código:

```powershell
git clone https://github.com/diego08av/mechub.git
cd mechub
```

No PowerShell, na raiz do projeto:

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
