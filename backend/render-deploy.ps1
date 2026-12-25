param(
  [string]$RenderAccessToken,
  [string]$ServiceId
)

$headers = @{
  "Authorization" = "Bearer $RenderAccessToken"
  "Content-Type"  = "application/json"
}

$body = @{ clearCache = $true } | ConvertTo-Json

$uri = "https://api.render.com/v1/services/$ServiceId/deploys"

try {
  $response = Invoke-RestMethod -Method Post -Uri $uri -Headers $headers -Body $body -StatusCodeVariable "statusCode"
  Write-Output "Trigger status: $statusCode"
  Write-Output ($response | ConvertTo-Json -Depth 3)
} catch {
  Write-Output "Render deploy trigger failed: $_"
  if ($_.Exception.Response) {
    $reader = [System.IO.StreamReader]::new($_.Exception.Response.GetResponseBodyAsStream())
    Write-Output "Render body: $reader.ReadToEnd()"
  }
  exit 1
}
