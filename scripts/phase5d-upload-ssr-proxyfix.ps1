$ErrorActionPreference = 'Stop'
$root = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
Set-Location $root

$sshExe = "$env:WINDIR\System32\OpenSSH\ssh.exe"
$scpExe = "$env:WINDIR\System32\OpenSSH\scp.exe"
$userHost = 'ravancheck-deploy@62.60.191.124'
$remoteCandidate = '/opt/ravancheck-staging/.phase5d-candidate'
$archive = Join-Path $root '.image-export\ravancheck-phase5d-frontend-ssr-proxyfix.tar'
$readyFile = "$archive.ready"
$frontendTag = 'ravancheck/frontend:phase5d-domain-ssr-proxyfix'

if (-not (Test-Path -LiteralPath $archive -PathType Leaf) -or -not (Test-Path -LiteralPath $readyFile -PathType Leaf)) {
  throw 'Frontend-only build/export archive or marker is missing. Run phase5d-build-ssr-proxyfix.ps1 first.'
}
$ready = [System.IO.File]::ReadAllText($readyFile).Trim()
if ($ready -notmatch '^SHA256=([0-9a-f]{64})$') { throw 'Frontend export marker is malformed.' }
$expectedTarHash = $Matches[1]
if ((Get-FileHash -Algorithm SHA256 $archive).Hash.ToLowerInvariant() -ne $expectedTarHash) {
  throw 'Frontend archive hash differs from its export marker; upload stopped.'
}

$sshOptions = @('-o','BatchMode=yes','-o','StrictHostKeyChecking=yes','-o','ForwardAgent=no','-o','ConnectTimeout=15','-p','38222',$userHost)
$scpOptions = @('-o','BatchMode=yes','-o','StrictHostKeyChecking=yes','-o','ForwardAgent=no','-o','ConnectTimeout=15','-P','38222')
$remoteArchive = "$remoteCandidate/ravancheck-phase5d-frontend-ssr-proxyfix.tar"
$files = @(
  [pscustomobject]@{ Local = $archive; Remote = $remoteArchive },
  [pscustomobject]@{ Local = (Join-Path $root 'compose.staging.yaml'); Remote = "$remoteCandidate/compose.staging.yaml" }
)

foreach ($file in $files) {
  & $scpExe @scpOptions $file.Local "${userHost}:$($file.Remote)"
  if ($LASTEXITCODE -ne 0) { throw "Transfer failed: $($file.Local). No image load or service command was run." }
  $localHash = (Get-FileHash -Algorithm SHA256 $file.Local).Hash.ToLowerInvariant()
  $remoteHashLine = & $sshExe @sshOptions "sha256sum '$($file.Remote)'"
  if ($LASTEXITCODE -ne 0) { throw "Remote hash read failed: $($file.Remote)." }
  $remoteHash = (($remoteHashLine -join ' ').Trim() -split '\s+')[0].ToLowerInvariant()
  if ($localHash -ne $remoteHash) { throw "SHA-256 mismatch for $($file.Remote)." }
  Write-Host "SHA256 verified: $($file.Remote) $localHash"
}

$remoteCommand = "docker load -i '$remoteArchive' && docker image inspect --format '{{.RepoTags}} {{.Id}}' '$frontendTag'"
& $sshExe @sshOptions $remoteCommand
if ($LASTEXITCODE -ne 0) { throw 'Frontend-only docker load/image verification failed. No Compose activation was run.' }
Write-Host 'Only the corrected Compose file and targeted frontend image were transferred/loaded. No running service, database, volume, firewall, or port was changed.'
