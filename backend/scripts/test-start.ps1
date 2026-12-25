param(
  [Parameter(Mandatory = $true)]
  [string]$MongoConnectionString,

  [Parameter(Mandatory = $true)]
  [string]$JwtSecret,

  [int]$Port = 4000,

  [string]$TimeoutSeconds = '10'
)

$env:JWT_SECRET = $JwtSecret
$env:DATABASE_URL = $MongoConnectionString
$env:NODE_ENV = 'production'
$env:PORT = $Port.ToString()
$env:REDIS_URL = 'redis://localhost:6379'

Write-Host "Starting backend for $TimeoutSeconds seconds with:"
Write-Host "  DATABASE_URL = $MongoConnectionString"
Write-Host "  JWT_SECRET   = $JwtSecret"
Write-Host "  PORT         = $Port"

$proc = Start-Process -FilePath 'node' -ArgumentList 'dist/index.js' -NoNewWindow -PassThru -RedirectStandardError 'backend-start-test.err'
Start-Sleep -Seconds ([int]$TimeoutSeconds)
$proc | Stop-Process -Force -ErrorAction SilentlyContinue
