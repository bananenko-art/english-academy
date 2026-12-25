# Windows PowerShell 5.1 / PowerShell 7. Run after saving and closing lessons.
[CmdletBinding()]
param(
    [switch] $CheckOnly,
    [switch] $NoLaunch,
    [switch] $Restart,
    [string] $InstallDir = (Join-Path ([Environment]::GetFolderPath('MyDocuments')) 'ChatGPT\English Academy')
)
$ErrorActionPreference = 'Stop'
$repo = 'https://github.com/bananenko-art/english-academy.git'
if (!$PSBoundParameters.ContainsKey('InstallDir') -and (Test-Path -LiteralPath "$PSScriptRoot\academy.py")) {
    $InstallDir = Split-Path -Parent $PSScriptRoot
}
$root = [IO.Path]::GetFullPath($InstallDir)
if (Test-Path -LiteralPath "$root\.git") { throw 'This is a Git checkout. Update that checkout with git pull --ff-only.' }
if ((Test-Path -LiteralPath $root) -and !(Test-Path -LiteralPath "$root\app\academy.py") -and
    (Get-ChildItem -LiteralPath $root -Force | Where-Object Name -ne 'Update-Academy.ps1')) {
    throw 'Choose an empty folder or an existing English Academy installation.'
}
$git = "$env:ProgramFiles\Git\cmd\git.exe"
if (!(Test-Path -LiteralPath $git)) { $git = (Get-Command git.exe -ErrorAction Stop).Source }
$work = Join-Path $env:TEMP ('Academy-' + [guid]::NewGuid().ToString('N'))
$src = Join-Path $work 'source'
$backup = Join-Path $work 'backup'
$null = New-Item -ItemType Directory -Path $backup
& $git clone --quiet --single-branch --depth 1 --branch main $repo $src
if ($LASTEXITCODE) { throw 'Git download failed. Check your GitHub access.' }
$commit = & $git -C $src rev-parse --short HEAD
if ($LASTEXITCODE) { throw 'Cannot identify the downloaded commit.' }
$launcher = Get-Item -LiteralPath (Join-Path $src 'Install English Academy.cmd') -ErrorAction SilentlyContinue
if (!$launcher -or $launcher.PSIsContainer -or !(Test-Path -LiteralPath "$src\app\academy.py")) { throw 'Unexpected project layout.' }
$legacyName = (-join [char[]](0x417,0x430,0x43f,0x443,0x441,0x442,0x438,0x442,0x44c)) + ' English Academy.cmd'
$legacy = Join-Path $root $legacyName
$retireLegacy = $false
if (Test-Path -LiteralPath $legacy -PathType Leaf) {
    $oldItem = Get-Item -LiteralPath $legacy
    if (!($oldItem.Attributes -band [IO.FileAttributes]::ReparsePoint) -and $oldItem.Length -lt 4096) {
        $sha = [Security.Cryptography.SHA256]::Create()
        try {
            $normalized = [IO.File]::ReadAllText($legacy).Replace("`r`n","`n")
            $hash = [BitConverter]::ToString($sha.ComputeHash([Text.Encoding]::UTF8.GetBytes($normalized))).Replace('-','')
            $retireLegacy = $hash -eq '09907302717AB73FF64FE897CE27AC4201B8D53A382293A4B667C67DB4A125C9'
        } finally { $sha.Dispose() }
    }
}
$python = "$root\app\runtime\python.exe"
if (Test-Path -LiteralPath $python) {
    $requirements = "$root\app\requirements.txt"
    if ((Test-Path -LiteralPath $requirements) -and
        (Get-Content -Raw -LiteralPath $requirements).Trim().Replace("`r","") -ne
        (Get-Content -Raw -LiteralPath "$src\app\requirements.txt").Trim().Replace("`r","")) {
        throw 'Python requirements changed. Use a new installation folder with Python 3.12.'
    }
} else {
    $python = "$root\.runtime\Scripts\python.exe"
    if ($CheckOnly) {
        if (!(Test-Path -LiteralPath $python)) { throw 'No local Python runtime. For a new installation, install Python 3.12 and run without -CheckOnly.' }
    } else {
        if (!(Test-Path -LiteralPath $python)) {
            & py.exe -3.12 -m venv "$root\.runtime"
            if ($LASTEXITCODE) { throw 'Install Python 3.12 x64 with the Windows Python launcher.' }
        }
        & $python -m pip install --disable-pip-version-check -r "$src\app\requirements.txt"
        if ($LASTEXITCODE) { throw 'Dependency installation failed.' }
    }
}
function Test-AcademyBuild([string] $Folder) {
    $result = & $python -B -c 'import sys; sys.path.insert(0,sys.argv[1]); import academy,office,ssl; ssl.create_default_context(); print(academy.VERSION,academy.BUILD)' "$Folder\app"
    if ($LASTEXITCODE -or !$result) { throw 'Academy startup check failed.' }
    return $result
}
$items = @($launcher) + @(Get-ChildItem -LiteralPath $src -File | Where-Object Extension -eq '.docx') +
    @(Get-ChildItem -LiteralPath "$src\app" -File -Recurse | Where-Object {
        # Test files and test folders stay in the repository.
        $_.FullName.Substring("$src\app".Length) -notmatch '\\tests([.-]|\\|$)' -and $_.FullName -notlike "$src\app\runtime\*" -and $_.Name -ne 'runtime-win-x64.zip'
    })
$changes = @()
# These files moved into the app folder or into the Word guide.
$retired = @('Launch English Academy.cmd','Transfer to another PC.txt','Getting started.docx','README.md','CLAUDE.md','Update-Academy.ps1') |
    Where-Object { Test-Path -LiteralPath (Join-Path $root $_) -PathType Leaf }
foreach ($item in $items) {
    if ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw 'Unexpected symlink in the download.' }
    $rel = $item.FullName.Substring($src.Length + 1)
    $dest = Join-Path $root $rel
    if (Test-Path -LiteralPath $dest -PathType Leaf) {
        if ((Get-FileHash -LiteralPath $dest).Hash -eq (Get-FileHash -LiteralPath $item.FullName).Hash) { continue }
        # The server hashes raw bytes. Keep installed line endings for unchanged text.
        if ($item.Extension -in '.py','.js','.css','.html','.md','.txt','.cmd','.ps1','.json','.svg') {
            $old = [IO.File]::ReadAllText($dest).Replace("`r`n","`n")
            $new = [IO.File]::ReadAllText($item.FullName).Replace("`r`n","`n")
            if ([string]::Equals($old,$new,[StringComparison]::Ordinal)) {
                Copy-Item -LiteralPath $dest -Destination $item.FullName -Force
                continue
            }
        }
        if (!$CheckOnly) {
            $copy = Join-Path $backup $rel
            $null = New-Item -ItemType Directory -Force -Path (Split-Path -Parent $copy)
            Copy-Item -LiteralPath $dest -Destination $copy
        }
    }
    $changes += $rel
}
$version = Test-AcademyBuild $src
$build = ($version -split ' ')[-1]
Write-Host "English Academy $version | main $commit | $root"
Write-Host "Files to install or update: $($changes.Count)"
if ($CheckOnly) { return }
$port = if ($env:ACADEMY_PORT) { [int]$env:ACADEMY_PORT } else { 18743 }
$url = "http://127.0.0.1:$port"
$listener = Get-NetTCPConnection -State Listen -LocalPort $port -ErrorAction SilentlyContinue |
    Where-Object LocalAddress -eq '127.0.0.1' | Select-Object -First 1
if ($listener) {
    $running = Invoke-RestMethod "$url/health" -TimeoutSec 5
    if ($running.app -ne 'english-academy') { throw 'Another application is using the Academy port.' }
    if ($running.build -ne $build) {
        $proc = Get-CimInstance Win32_Process -Filter "ProcessId=$($listener.OwningProcess)"
        $exe = Join-Path (Split-Path -Parent $python) 'pythonw.exe'
        if (!$Restart -or $proc.ExecutablePath -ne $exe -or !$proc.CommandLine.Contains(('"' + $root + '\app\academy.py"'))) {
            throw 'Save your lesson, restart Windows and run the installer before opening Academy.'
        }
        $server = Get-Process -Id $proc.ProcessId
        Stop-Process -InputObject $server -ErrorAction Stop
        if (!$server.WaitForExit(6000)) { throw 'The previous server is still running.' }
    }
}
if ($changes.Count) { Write-Host "Previous files: $backup" }
$written = @()
$legacyBackup = Join-Path $backup $legacyName
try {
    foreach ($rel in $changes) {
        $dest = Join-Path $root $rel
        $null = New-Item -ItemType Directory -Force -Path (Split-Path -Parent $dest)
        $written += $rel
        Copy-Item -LiteralPath (Join-Path $src $rel) -Destination $dest -Force
    }
    if ((Test-AcademyBuild $root) -ne $version) { throw 'Installed build differs from the downloaded build.' }
    foreach ($name in $retired) { Move-Item -LiteralPath (Join-Path $root $name) -Destination (Join-Path $backup $name) -Force }
    if ($retireLegacy) { Move-Item -LiteralPath $legacy -Destination $legacyBackup }
} catch {
    if (Test-Path -LiteralPath $legacyBackup) { Move-Item -LiteralPath $legacyBackup -Destination $legacy -ErrorAction Continue }
    foreach ($name in $retired) {
        if (!(Test-Path -LiteralPath (Join-Path $root $name))) { Move-Item -LiteralPath (Join-Path $backup $name) -Destination (Join-Path $root $name) -ErrorAction Continue }
    }
    foreach ($rel in $written) {
        $copy = Join-Path $backup $rel
        $destination = Join-Path $root $rel
        if (Test-Path -LiteralPath $copy) { Copy-Item -LiteralPath $copy -Destination $destination -Force -ErrorAction Continue }
        elseif (Test-Path -LiteralPath $destination -PathType Leaf) { Remove-Item -LiteralPath $destination -Force -ErrorAction Continue }
    }
    throw
}
if ($NoLaunch) { return }
& (Join-Path $root $launcher.Name)
for ($i=0; $i -lt 20; $i++) {
    Start-Sleep -Milliseconds 500
    try { $health = Invoke-RestMethod "$url/health" -TimeoutSec 2 } catch { continue }
    if ($health.app -eq 'english-academy' -and $health.build -eq $build) {
        Write-Host "Ready: $url | main $commit"
        return
    }
}
throw "Could not verify the running version. Check $url/health."
