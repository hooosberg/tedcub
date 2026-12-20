<#
.SYNOPSIS
  Stages and SHA-256-verifies Windows bundled core capabilities (`vendor/agentlimb` and
  `vendor/cua-driver`) using the single-source-of-truth manifest at
  `packages/harness-pi/src/platform/capabilities-manifest.json`.

.DESCRIPTION
  Runs automatically during Windows portable packaging (`shells/windows/build-zip.ps1`)
  and GitHub Actions (`release-windows.yml`). Keeps macOS packaging completely untouched
  while guaranteeing Windows releases never ship missing or half-copied plugin bundles.
#>
param(
  [switch]$CheckOnly,
  [switch]$Force
)

$ErrorActionPreference = "Stop"
$ProgressPreference = "SilentlyContinue"
try {
  [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
} catch {}

$ShellDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$RootDir = (Resolve-Path (Join-Path $ShellDir "..\..")).Path
$ManifestPath = Join-Path $RootDir "packages\harness-pi\src\platform\capabilities-manifest.json"
$VendorDir = Join-Path $RootDir "vendor"

if (-not (Test-Path $ManifestPath)) {
  throw "[tedcub-win-vendor] Missing single-source manifest: $ManifestPath"
}

$Manifest = Get-Content $ManifestPath -Raw -Encoding UTF8 | ConvertFrom-Json

Add-Type -AssemblyName System.IO.Compression.FileSystem

function Get-FileSha256Lower([string]$FilePath) {
  $sha = [System.Security.Cryptography.SHA256]::Create()
  $stream = [System.IO.File]::OpenRead($FilePath)
  try {
    $hashBytes = $sha.ComputeHash($stream)
    return [System.BitConverter]::ToString($hashBytes).Replace("-", "").ToLowerInvariant()
  } finally {
    $stream.Dispose()
    $sha.Dispose()
  }
}

function Expand-ZipArchiveNative([string]$ZipPath, [string]$DestDir) {
  if (Test-Path $DestDir) {
    Remove-Item $DestDir -Recurse -Force
  }
  New-Item -ItemType Directory -Force -Path $DestDir | Out-Null
  [System.IO.Compression.ZipFile]::ExtractToDirectory($ZipPath, $DestDir)
}

function Invoke-VerifiedDownload([string]$Url, [string]$DestPath, [string]$ExpectedSha256, [string]$Label) {
  $destDir = Split-Path -Parent $DestPath
  if (-not (Test-Path $destDir)) {
    New-Item -ItemType Directory -Force -Path $destDir | Out-Null
  }
  $tmpPath = "$DestPath.tmp"
  if (Test-Path $tmpPath) { Remove-Item $tmpPath -Force }

  $maxAttempts = 3
  for ($attempt = 1; $attempt -le $maxAttempts; $attempt++) {
    try {
      Write-Host "[tedcub-win-vendor] Downloading $Label (attempt $attempt/$maxAttempts)..."
      $wc = New-Object System.Net.WebClient
      try {
        $wc.Headers.Add("User-Agent", "Tedcub-Windows-Packager")
        $wc.DownloadFile($Url, $tmpPath)
      } finally {
        $wc.Dispose()
      }
      $actualSha = Get-FileSha256Lower $tmpPath
      if ($actualSha -ne $ExpectedSha256.ToLowerInvariant()) {
        throw "SHA-256 mismatch for ${Label}: expected=$ExpectedSha256 actual=$actualSha"
      }
      if (Test-Path $DestPath) { Remove-Item $DestPath -Force }
      Move-Item -Path $tmpPath -Destination $DestPath -Force
      Write-Host "[tedcub-win-vendor] Verified $Label (sha256=$($actualSha.Substring(0, 12))...)"
      return
    } catch {
      if (Test-Path $tmpPath) { Remove-Item $tmpPath -Force -ErrorAction SilentlyContinue }
      if ($attempt -ge $maxAttempts) {
        throw "[tedcub-win-vendor] Failed to download/verify $Label after $maxAttempts attempts: $($_.Exception.Message)"
      }
      Write-Warning "[tedcub-win-vendor] Attempt $attempt failed ($($_.Exception.Message)); retrying in 3s..."
      Start-Sleep -Seconds 3
    }
  }
}

function Test-VendorFilesPresent([string]$BaseDir, [string[]]$RelPaths) {
  $missing = @()
  foreach ($rel in $RelPaths) {
    $full = Join-Path $BaseDir ($rel -replace "/", "\")
    if (-not (Test-Path $full)) {
      $missing += $rel
    }
  }
  return $missing
}

function Ensure-AgentLimbVendor {
  $cfg = $Manifest.agentlimb
  $dst = Join-Path $VendorDir "agentlimb"
  $vendorManifestPath = Join-Path $dst "tedcub-vendor-manifest.json"
  $required = @($cfg.requiredVendorFiles)

  if (-not $Force -and (Test-Path $vendorManifestPath)) {
    try {
      $existing = Get-Content $vendorManifestPath -Raw -Encoding UTF8 | ConvertFrom-Json
      $missing = Test-VendorFilesPresent $dst $required
      if ($missing.Count -eq 0 -and $existing.version -eq $cfg.version -and $existing.extensionZipSha256 -eq $cfg.archiveSha256) {
        Write-Host "[tedcub-win-vendor] vendor/agentlimb v$($cfg.version) already staged & verified."
        return
      }
    } catch {}
  }

  if ($CheckOnly) {
    $missing = Test-VendorFilesPresent $dst $required
    throw "[tedcub-win-vendor] vendor/agentlimb check failed (missing: $($missing -join ', '))"
  }

  $workDir = Join-Path ([System.IO.Path]::GetTempPath()) ("tedcub-stage-agentlimb-" + [Guid]::NewGuid().ToString("N").Substring(0, 8))
  $zipPath = Join-Path $workDir $cfg.archiveName
  $extractDir = Join-Path $workDir "unpacked"
  try {
    New-Item -ItemType Directory -Force -Path $extractDir | Out-Null
    Invoke-VerifiedDownload -Url $cfg.archiveUrl -DestPath $zipPath -ExpectedSha256 $cfg.archiveSha256 -Label "AgentLimb v$($cfg.version)"
    Expand-ZipArchiveNative -ZipPath $zipPath -DestDir $extractDir

    # Handle archives that may either unpack directly or inside a single top-level folder
    $srcRoot = $extractDir
    if (-not (Test-Path (Join-Path $srcRoot "host\mcp-server.mjs"))) {
      $hit = Get-ChildItem -Path $extractDir -Recurse -File -Filter "mcp-server.mjs" | Select-Object -First 1
      if ($hit) {
        $srcRoot = Split-Path -Parent (Split-Path -Parent $hit.FullName)
      }
    }
    if (-not (Test-Path (Join-Path $srcRoot "host\mcp-server.mjs"))) {
      throw "[tedcub-win-vendor] Unpacked AgentLimb archive missing host/mcp-server.mjs"
    }

    if (Test-Path $dst) { Remove-Item $dst -Recurse -Force }
    New-Item -ItemType Directory -Force -Path $dst | Out-Null

    # Copy lean zero-dep host + kernel runtime
    Copy-Item (Join-Path $srcRoot "host") (Join-Path $dst "host") -Recurse -Force
    if (Test-Path (Join-Path $srcRoot "kernel\control\host")) {
      New-Item -ItemType Directory -Force -Path (Join-Path $dst "kernel\control") | Out-Null
      Copy-Item (Join-Path $srcRoot "kernel\control\host") (Join-Path $dst "kernel\control\host") -Recurse -Force
    }
    if (Test-Path (Join-Path $srcRoot "kernel\shared")) {
      New-Item -ItemType Directory -Force -Path (Join-Path $dst "kernel") | Out-Null
      Copy-Item (Join-Path $srcRoot "kernel\shared") (Join-Path $dst "kernel\shared") -Recurse -Force
    }
    foreach ($f in @("package.json", "LICENSE", "manifest.json")) {
      $sf = Join-Path $srcRoot $f
      if (Test-Path $sf) {
        Copy-Item $sf (Join-Path $dst $f) -Force
      }
    }

    # Preserve dist zip + unpacked extension folder for zero-dep runtime sync to %APPDATA%\Tedcub\extensions\agentlimb-chrome
    New-Item -ItemType Directory -Force -Path (Join-Path $dst "dist") | Out-Null
    Copy-Item $zipPath (Join-Path $dst "dist\agentlimb-chrome.zip") -Force
    $extDst = Join-Path $dst "extension"
    New-Item -ItemType Directory -Force -Path $extDst | Out-Null
    Copy-Item (Join-Path $srcRoot "*") $extDst -Recurse -Force

    $vendorManifest = [ordered]@{
      name               = "agentlimb"
      version            = [string]$cfg.version
      bundled            = $true
      source             = [string]$cfg.archiveUrl
      syncedAt           = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ss.fffZ")
      extensionZipSha256 = [string]$cfg.archiveSha256
      hasExtensionDir    = (Test-Path (Join-Path $extDst "manifest.json"))
    }
    $vendorManifest | ConvertTo-Json -Depth 5 | Set-Content -Path $vendorManifestPath -Encoding UTF8

    $missingAfter = Test-VendorFilesPresent $dst $required
    if ($missingAfter.Count -gt 0) {
      throw "[tedcub-win-vendor] vendor/agentlimb incomplete after stage; missing: $($missingAfter -join ', ')"
    }
    Write-Host "[tedcub-win-vendor] Staged vendor/agentlimb v$($cfg.version) -> $dst"
  } finally {
    if (Test-Path $workDir) { Remove-Item $workDir -Recurse -Force -ErrorAction SilentlyContinue }
  }
}

function Ensure-CuaDriverVendor {
  $cfg = $Manifest.cuaDriver
  $win = $cfg.artifacts.win32
  $dst = Join-Path $VendorDir "cua-driver"
  $vendorManifestPath = Join-Path $dst "tedcub-vendor-manifest.json"
  $required = @($win.requiredVendorFiles)

  if (-not $Force -and (Test-Path $vendorManifestPath)) {
    try {
      $existing = Get-Content $vendorManifestPath -Raw -Encoding UTF8 | ConvertFrom-Json
      $missing = Test-VendorFilesPresent $dst $required
      if ($missing.Count -eq 0 -and $existing.version -eq $cfg.version -and $existing.archiveSha256 -eq $win.sha256) {
        Write-Host "[tedcub-win-vendor] vendor/cua-driver v$($cfg.version) (win32-x64) already staged & verified."
        return
      }
    } catch {}
  }

  if ($CheckOnly) {
    $missing = Test-VendorFilesPresent $dst $required
    throw "[tedcub-win-vendor] vendor/cua-driver check failed (missing: $($missing -join ', '))"
  }

  $workDir = Join-Path ([System.IO.Path]::GetTempPath()) ("tedcub-stage-cua-" + [Guid]::NewGuid().ToString("N").Substring(0, 8))
  $zipPath = Join-Path $workDir $win.filename
  $extractDir = Join-Path $workDir "unpacked"
  try {
    New-Item -ItemType Directory -Force -Path $extractDir | Out-Null
    Invoke-VerifiedDownload -Url $win.url -DestPath $zipPath -ExpectedSha256 $win.sha256 -Label "cua-driver v$($cfg.version) (windows-x86_64)"
    Expand-ZipArchiveNative -ZipPath $zipPath -DestDir $extractDir

    $exeHit = Get-ChildItem -Path $extractDir -Recurse -File -Filter $win.executable | Select-Object -First 1
    if (-not $exeHit) {
      throw "[tedcub-win-vendor] Unpacked cua-driver archive missing $($win.executable)"
    }
    $bundleRoot = Split-Path -Parent $exeHit.FullName

    if (Test-Path $dst) { Remove-Item $dst -Recurse -Force }
    New-Item -ItemType Directory -Force -Path $dst | Out-Null

    # Copy ALL companion files (cua-driver.exe, cua-driver-uia.exe, cua-cursor-theme.exe, cua_driver_sdk.dll, etc.)
    Copy-Item (Join-Path $bundleRoot "*") $dst -Recurse -Force

    $dstBin = Join-Path $dst $win.executable
    $binSha = Get-FileSha256Lower $dstBin
    $detectedVersion = [string]$cfg.version
    try {
      $verOut = (& $dstBin --version 2>&1 | Out-String).Trim()
      if ($verOut -match "(\d+\.\d+\.\d+)") {
        $detectedVersion = $Matches[1]
      }
    } catch {
      Write-Warning "[tedcub-win-vendor] cua-driver --version probe skipped: $($_.Exception.Message)"
    }

    $vendorManifest = [ordered]@{
      name           = "cua-driver"
      version        = $detectedVersion
      bundled        = $true
      platform       = "win32"
      arch           = "x64"
      source         = [string]$win.url
      archiveSha256  = [string]$win.sha256
      sha256         = $binSha
      companionFiles = @($win.companionFiles)
      syncedAt       = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ss.fffZ")
    }
    $vendorManifest | ConvertTo-Json -Depth 5 | Set-Content -Path $vendorManifestPath -Encoding UTF8

    $missingAfter = Test-VendorFilesPresent $dst $required
    if ($missingAfter.Count -gt 0) {
      throw "[tedcub-win-vendor] vendor/cua-driver incomplete after stage; missing: $($missingAfter -join ', ')"
    }
    $fileCount = (Get-ChildItem -Path $dst -File).Count
    Write-Host "[tedcub-win-vendor] Staged vendor/cua-driver v$detectedVersion ($fileCount files, exe sha256=$($binSha.Substring(0, 12))...) -> $dst"
  } finally {
    if (Test-Path $workDir) { Remove-Item $workDir -Recurse -Force -ErrorAction SilentlyContinue }
  }
}

Ensure-AgentLimbVendor
Ensure-CuaDriverVendor
Write-Host "[tedcub-win-vendor] OK: Windows core capabilities (agentlimb + cua-driver) staged & verified."
