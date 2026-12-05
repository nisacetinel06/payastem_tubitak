param(
  [ValidateSet('install', 'dev', 'build', 'test', 'seed-admin')]
  [string]$Task = 'dev'
)

$projectRoot = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$portableNode = Join-Path $projectRoot '.tools\unpacked\node-v26.14.0-win-x64'

if (Test-Path (Join-Path $portableNode 'node.exe')) {
  # Bu çalışma alanına indirilen taşınabilir Node.js'i ve npm'i kullan.
  $env:PATH = "$portableNode;$env:PATH"
  $npm = Join-Path $portableNode 'npm.cmd'
} else {
  $npmCommand = Get-Command npm.cmd -ErrorAction SilentlyContinue
  if (-not $npmCommand) {
    throw 'Node.js/npm bulunamadı. Node.js LTS kurun veya proje içindeki .tools klasörünü geri yükleyin.'
  }
  $npm = $npmCommand.Source
}

Push-Location $projectRoot
try {
  if ($Task -eq 'install') {
    & $npm install
    if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    $npmMajor = [int]((& $npm --version).Split('.')[0])
    if ($npmMajor -ge 11) {
      # npm 11, esbuild'in gerekli ikili kurulum betiğini ayrıca onaylatır.
      & $npm install-scripts approve esbuild
      if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
    }
  } else {
    & $npm run $Task
  }
  exit $LASTEXITCODE
} finally {
  Pop-Location
}
