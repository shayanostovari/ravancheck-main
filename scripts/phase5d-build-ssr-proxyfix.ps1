$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
Set-Location $root

$frontendTag = 'ravancheck/frontend:phase5d-domain-ssr-proxyfix'
$nodeBase = 'public.ecr.aws/docker/library/node:26.15.1-bookworm-slim'
$archive = Join-Path $root '.image-export\ravancheck-phase5d-frontend-ssr-proxyfix.tar'
$readyFile = "$archive.ready"
$partialArchive = "$archive.partial"
$exportComplete = $false

if ((Test-Path -LiteralPath $archive) -or (Test-Path -LiteralPath $readyFile)) {
  throw "Frontend export already exists; refusing to overwrite: $archive"
}

New-Item -ItemType Directory -Force (Split-Path -Parent $archive) | Out-Null
try {
  docker build --file frontend/Dockerfile --build-arg "NODE_BASE_IMAGE=$nodeBase" --build-arg 'VITE_SITE_URL=https://ravancheck.ir' --tag $frontendTag frontend
  if ($LASTEXITCODE -ne 0) { throw "Targeted frontend build failed using $nodeBase." }

  docker image inspect --format '{{.Id}}' $frontendTag
  if ($LASTEXITCODE -ne 0) { throw 'Target frontend image verification failed before export.' }

  docker save --output $partialArchive $frontendTag
  if ($LASTEXITCODE -ne 0) { throw 'Frontend-only image export failed.' }
  Move-Item -LiteralPath $partialArchive -Destination $archive
  $hash = (Get-FileHash -Algorithm SHA256 $archive).Hash.ToLowerInvariant()
  [System.IO.File]::WriteAllText($readyFile, "SHA256=$hash" + [Environment]::NewLine, [System.Text.UTF8Encoding]::new($false))
  $exportComplete = $true
  Write-Host "Frontend-only archive: $archive"
  Write-Host "SHA256: $hash"
  Write-Host 'Only the frontend image was built/exported. Backend image and running services were not changed.'
}
finally {
  if (Test-Path -LiteralPath $partialArchive) { Remove-Item -LiteralPath $partialArchive -Force }
  if (-not $exportComplete) {
    Remove-Item -LiteralPath $archive -Force -ErrorAction SilentlyContinue
    Remove-Item -LiteralPath $readyFile -Force -ErrorAction SilentlyContinue
  }
}
