$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
Set-Location $root

$sshExe = "$env:WINDIR\System32\OpenSSH\ssh.exe"
$scpExe = "$env:WINDIR\System32\OpenSSH\scp.exe"
$userHost = 'ravancheck-deploy@62.60.191.124'
$remoteCandidate = '/opt/ravancheck-staging/.phase5d-candidate'
$archive = Join-Path $root '.image-export\ravancheck-phase5d-domain.tar'
$readyFile = "$archive.ready"

if (-not (Test-Path -LiteralPath $archive -PathType Leaf) -or -not (Test-Path -LiteralPath $readyFile -PathType Leaf)) {
  throw "Build/export archive or success marker is missing. Run phase5d-build-export.ps1 successfully first."
}
$expectedHashLine = [System.IO.File]::ReadAllText($readyFile).Trim()
if ($expectedHashLine -notmatch '^SHA256=([0-9a-f]{64})$') {
  throw 'Build/export success marker is malformed. Upload stopped before SSH.'
}
$expectedArchiveHash = $Matches[1]
$actualArchiveHash = (Get-FileHash -Algorithm SHA256 $archive).Hash.ToLowerInvariant()
if ($actualArchiveHash -ne $expectedArchiveHash) {
  throw 'Archive hash differs from the successful build/export marker. Upload stopped before SSH.'
}

$sshOptions = @(
  '-o', 'BatchMode=yes',
  '-o', 'StrictHostKeyChecking=yes',
  '-o', 'ForwardAgent=no',
  '-o', 'ConnectTimeout=15',
  '-p', '38222',
  $userHost
)
$scpOptions = @(
  '-o', 'BatchMode=yes',
  '-o', 'StrictHostKeyChecking=yes',
  '-o', 'ForwardAgent=no',
  '-o', 'ConnectTimeout=15',
  '-P', '38222'
)

& $sshExe @sshOptions "mkdir -p -m 0700 $remoteCandidate"
if ($LASTEXITCODE -ne 0) { throw 'Could not prepare the isolated candidate directory; no deployment command was run.' }

$files = @(
  [pscustomobject]@{
    Local  = $archive
    Remote = "$remoteCandidate/ravancheck-phase5d-domain.tar"
  },
  [pscustomobject]@{
    Local  = Join-Path $root 'compose.staging.yaml'
    Remote = "$remoteCandidate/compose.staging.yaml"
  },
  [pscustomobject]@{
    Local  = Join-Path $root 'deploy\nginx\staging.conf'
    Remote = "$remoteCandidate/staging.conf"
  }
)

foreach ($file in $files) {
  & $scpExe @scpOptions $file.Local "${userHost}:$($file.Remote)"
  if ($LASTEXITCODE -ne 0) { throw "Upload failed: $($file.Local). Docker load was not run." }

  $localHash = (Get-FileHash -Algorithm SHA256 $file.Local).Hash.ToLowerInvariant()
  $remoteHashLine = & $sshExe @sshOptions "sha256sum '$($file.Remote)'"
  if ($LASTEXITCODE -ne 0) { throw "Remote hash read failed: $($file.Remote). Docker load was not run." }
  $remoteHash = (($remoteHashLine -join ' ').Trim() -split '\s+')[0].ToLowerInvariant()
  if ($localHash -ne $remoteHash) {
    throw "SHA-256 mismatch for $($file.Remote). Docker load was not run."
  }
  Write-Host "SHA256 verified: $($file.Remote) $localHash"
}

$loadCommand = "docker load -i '$remoteCandidate/ravancheck-phase5d-domain.tar' && docker image inspect --format '{{.RepoTags}} {{.Id}}' ravancheck/backend:phase5d-domain ravancheck/frontend:phase5d-domain"
& $sshExe @sshOptions $loadCommand
if ($LASTEXITCODE -ne 0) { throw 'docker load or loaded-image verification failed. No Compose command was run.' }

Write-Host 'Upload/load complete. Candidate config remains isolated; no service, database, or volume was changed.'
