[CmdletBinding()]
param(
  [Parameter(Mandatory = $true)][string]$ArchivePath,
  [Parameter(Mandatory = $true)][string]$IdentityPath,
  [string]$AgeExe = "$PSScriptRoot/../.local-private-backups/phase5c/age-win/age/age.exe",
  [string]$PostgresImage = "public.ecr.aws/docker/library/postgres:16.16-bookworm"
)

$ErrorActionPreference = "Stop"
$agePath = (Resolve-Path -LiteralPath $AgeExe).Path
$archive = (Resolve-Path -LiteralPath $ArchivePath).Path
$identity = (Resolve-Path -LiteralPath $IdentityPath).Path
$suffix = [guid]::NewGuid().ToString("N").Substring(0, 12)
$container = "ravancheck-restore-$suffix"
$restoreToken = [guid]::NewGuid().ToString("N")
$restoreLabel = "ravancheck.restore.token"
$work = Join-Path ([System.IO.Path]::GetTempPath()) "ravancheck-restore-$suffix"
New-Item -ItemType Directory -Path $work | Out-Null
try {
  $workAcl = Get-Acl -LiteralPath $work
  $workAcl.SetAccessRuleProtection($true, $false)
  foreach ($entry in @($workAcl.Access)) { [void]$workAcl.RemoveAccessRuleSpecific($entry) }
  foreach ($principal in @([System.Security.Principal.WindowsIdentity]::GetCurrent().Name, "NT AUTHORITY\SYSTEM", "BUILTIN\Administrators")) {
    $rule = New-Object System.Security.AccessControl.FileSystemAccessRule(
      $principal, 'FullControl', 'ContainerInherit,ObjectInherit', 'None', 'Allow'
    )
    $workAcl.AddAccessRule($rule)
  }
  Set-Acl -LiteralPath $work -AclObject $workAcl
  if (!(Get-Acl -LiteralPath $work).AreAccessRulesProtected) { throw "Restore workspace ACL is not protected." }
  $tarball = Join-Path $work "database.tar.gz"
  $dump = Join-Path $work "database.dump"
  & $agePath -d -i $identity -o $tarball $archive
  if ($LASTEXITCODE -ne 0) { throw "age decryption failed." }

  $members = @(& tar -tzf $tarball)
  if ($LASTEXITCODE -ne 0 -or $members.Count -ne 1 -or $members[0] -ne "database.dump") {
    throw "Encrypted archive contents do not match the database-only backup format."
  }
  & tar -xzf $tarball -C $work
  if ($LASTEXITCODE -ne 0 -or !(Test-Path -LiteralPath $dump)) { throw "Backup archive extraction failed." }

  & docker run -d --name $container --network none --label "${restoreLabel}=$restoreToken" `
    --tmpfs "/var/lib/postgresql/data:rw,noexec,nosuid,size=2g" `
    -e POSTGRES_PASSWORD=restore-only -e POSTGRES_USER=restore -e POSTGRES_DB=restore $PostgresImage | Out-Null
  if ($LASTEXITCODE -ne 0) { throw "Could not start disposable PostgreSQL container." }

  $inspectJson = & docker inspect $container
  if ($LASTEXITCODE -ne 0) { throw "Could not inspect disposable PostgreSQL container." }
  $inspect = @(($inspectJson -join [Environment]::NewLine) | ConvertFrom-Json)[0]
  if ($inspect.Config.Image -ne $PostgresImage) { throw "Disposable PostgreSQL image identity mismatch." }
  if ($inspect.HostConfig.NetworkMode -ne 'none') { throw "Disposable PostgreSQL is not isolated from networks." }
  $labelProperties = @($inspect.Config.Labels.PSObject.Properties | Where-Object { $_.Name -eq $restoreLabel })
  if ($labelProperties.Count -ne 1 -or $labelProperties[0].Value -ne $restoreToken) { throw "Disposable container ownership label mismatch." }
  $persistentMounts = @($inspect.Mounts | Where-Object { $_.Type -eq 'volume' -or $_.Type -eq 'bind' })
  if ($persistentMounts.Count -ne 0) { throw "Disposable PostgreSQL unexpectedly has a persistent volume or bind mount." }
  $tmpfsProperties = @($inspect.HostConfig.Tmpfs.PSObject.Properties | Where-Object { $_.Name -eq '/var/lib/postgresql/data' })
  if ($tmpfsProperties.Count -ne 1 -or $tmpfsProperties[0].Value -notmatch '(^|,)noexec(,|$)' -or
      $tmpfsProperties[0].Value -notmatch '(^|,)nosuid(,|$)') {
    throw "Disposable PostgreSQL data directory is not backed by the expected restricted tmpfs."
  }

  $ready = $false
  $consecutiveReady = 0
  for ($i = 0; $i -lt 60; $i++) {
    & docker exec $container pg_isready -U restore -d restore *> $null
    if ($LASTEXITCODE -eq 0) {
      $consecutiveReady++
      if ($consecutiveReady -ge 5) { $ready = $true; break }
    } else {
      $consecutiveReady = 0
    }
    Start-Sleep -Seconds 2
  }
  if (!$ready) { throw "Disposable PostgreSQL did not become ready." }
  & docker cp $dump "${container}:/tmp/database.dump" | Out-Null
  if ($LASTEXITCODE -ne 0) { throw "Could not copy dump into isolated container." }
  & docker exec $container pg_restore -U restore -d restore --no-owner --no-acl /tmp/database.dump
  if ($LASTEXITCODE -ne 0) { throw "pg_restore failed." }
  $migrationCount = (& docker exec $container psql -U restore -d restore -Atc "SELECT count(*) FROM django_migrations;").Trim()
  if ($LASTEXITCODE -ne 0 -or $migrationCount -notmatch '^\d+$' -or [int]$migrationCount -lt 1) {
    throw "Restored database integrity check failed."
  }
  $invalidIndexCount = (& docker exec $container psql -U restore -d restore -Atc "SELECT count(*) FROM pg_index WHERE NOT indisvalid;").Trim()
  if ($LASTEXITCODE -ne 0 -or $invalidIndexCount -notmatch '^\d+$' -or [int]$invalidIndexCount -ne 0) {
    throw "Restored database contains invalid indexes or the integrity query failed."
  }
  Write-Output "PASS: encrypted archive decrypted; PostgreSQL 16 restored in isolated tmpfs; django_migrations=$migrationCount; invalid_indexes=$invalidIndexCount."
  Write-Output "The live staging database and media volumes were not changed."
}
catch {
  Write-Output "Isolated restore failed; disposable PostgreSQL diagnostics follow."
  & docker logs --tail 80 $container 2>&1 | Select-Object -Last 50
  throw
}
finally {
  $safeToRemoveContainer = $false
  $existing = & docker inspect $container 2>$null
  if ($LASTEXITCODE -eq 0) {
    try {
      $owned = @(($existing -join [Environment]::NewLine) | ConvertFrom-Json)[0]
      $ownedLabel = @($owned.Config.Labels.PSObject.Properties | Where-Object { $_.Name -eq $restoreLabel })
      $safeToRemoveContainer = ($ownedLabel.Count -eq 1 -and $ownedLabel[0].Value -eq $restoreToken)
    } catch { $safeToRemoveContainer = $false }
  }
  if ($safeToRemoveContainer) { & docker rm -f $container *> $null }
  $resolvedWork = [System.IO.Path]::GetFullPath($work)
  $resolvedTemp = [System.IO.Path]::GetFullPath([System.IO.Path]::GetTempPath()).TrimEnd('\') + '\'
  if ($resolvedWork.StartsWith($resolvedTemp, [System.StringComparison]::OrdinalIgnoreCase) -and
      (Split-Path -Leaf $resolvedWork) -eq "ravancheck-restore-$suffix" -and
      (Test-Path -LiteralPath $resolvedWork)) {
    Remove-Item -LiteralPath $resolvedWork -Recurse -Force -ErrorAction Stop
  } else {
    Write-Error "Refusing to remove unexpected restore workspace path: $resolvedWork"
  }
}
