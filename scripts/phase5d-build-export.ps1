$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
Set-Location $root

$backendTag = 'ravancheck/backend:phase5d-domain'
$frontendTag = 'ravancheck/frontend:phase5d-domain'
$nodeBase = 'public.ecr.aws/docker/library/node:26.15.1-bookworm-slim'
$archive = Join-Path $root '.image-export\ravancheck-phase5d-domain.tar'
$readyFile = "$archive.ready"
$temporaryArchive = "$archive.partial"
$exportComplete = $false

if ((Test-Path -LiteralPath $archive) -or (Test-Path -LiteralPath $readyFile)) {
  throw "Archive/ready marker already exists; refusing to overwrite or reuse it: $archive"
}

docker image inspect $backendTag *> $null
if ($LASTEXITCODE -ne 0) {
  throw "Previously built backend image $backendTag is unavailable. Stop; do not rebuild it here."
}

New-Item -ItemType Directory -Force (Split-Path -Parent $archive) | Out-Null
try {
  docker build --file frontend/Dockerfile --build-arg "NODE_BASE_IMAGE=$nodeBase" --build-arg 'VITE_SITE_URL=https://ravancheck.ir' --tag $frontendTag frontend
  if ($LASTEXITCODE -ne 0) {
    throw "Frontend build failed using the Phase 5C Node mirror $nodeBase. No image archive was exported."
  }

  docker image inspect --format '{{.Id}}' $backendTag $frontendTag
  if ($LASTEXITCODE -ne 0) { throw 'Target image tag verification failed before export.' }

  docker save --output $temporaryArchive $backendTag $frontendTag
  if ($LASTEXITCODE -ne 0) {
    throw 'Image export failed. No deployment archive was published.'
  }

  Move-Item -LiteralPath $temporaryArchive -Destination $archive
  $hash = (Get-FileHash -Algorithm SHA256 $archive).Hash.ToLowerInvariant()
  [System.IO.File]::WriteAllText($readyFile, "SHA256=$hash`n", [System.Text.UTF8Encoding]::new($false))
  $exportComplete = $true
  Write-Host "Archive: $archive"
  Write-Host "SHA256: $hash"
  Write-Host 'Build/export complete. Backend was reused unchanged; no upload or deployment was performed.'
}
finally {
  if (Test-Path -LiteralPath $temporaryArchive) {
    Remove-Item -LiteralPath $temporaryArchive -Force
  }
  if (-not $exportComplete) {
    Remove-Item -LiteralPath $archive -Force -ErrorAction SilentlyContinue
    Remove-Item -LiteralPath $readyFile -Force -ErrorAction SilentlyContinue
  }
}
