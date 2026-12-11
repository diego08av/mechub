$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
$projectPython = Join-Path $PSScriptRoot '.venv\Scripts\python.exe'
if (-not (Test-Path -LiteralPath $projectPython)) {
    Write-Host 'Ambiente Python não encontrado. Siga a instalação no README.md.'
    exit 1
}
Write-Host 'Mecânica IA: abra http://127.0.0.1:8000 no navegador.'
Write-Host 'Para encerrar, pressione Ctrl+C.'
& $projectPython -m uvicorn services.app:app --host 127.0.0.1 --port 8000
