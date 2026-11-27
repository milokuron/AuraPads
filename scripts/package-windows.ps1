param(
    [Parameter(Mandatory)] [string] $NodeDirectory,
    [Parameter(Mandatory)] [string] $RarExecutable,
    [Parameter(Mandatory)] [string] $OutputDirectory
)
$ErrorActionPreference = 'Stop'
$source = Split-Path -Parent $PSScriptRoot
$node = (Resolve-Path -LiteralPath $NodeDirectory).Path
$rar = (Resolve-Path -LiteralPath $RarExecutable).Path
$build = Join-Path $source 'dist'
foreach ($file in @((Join-Path $build 'index.html'), (Join-Path $node 'node.exe'), (Join-Path $node 'LICENSE'))) {
    if (-not (Test-Path -LiteralPath $file -PathType Leaf)) { throw "Falta $file" }
}
$output = (New-Item -ItemType Directory -Force -Path $OutputDirectory).FullName
$archive = Join-Path $output 'AuraPads-Windows-x64.rar'
if (Test-Path -LiteralPath $archive) { throw "El destino ya existe: $archive" }
$stage = New-Item -ItemType Directory -Path (Join-Path $output ('package-' + [Guid]::NewGuid()))
$package = New-Item -ItemType Directory -Path (Join-Path $stage.FullName 'AuraPads')
$runtime = New-Item -ItemType Directory -Path (Join-Path $package.FullName 'runtime')
$scripts = New-Item -ItemType Directory -Path (Join-Path $package.FullName 'scripts')
Copy-Item -LiteralPath (Join-Path $node 'node.exe'), (Join-Path $node 'LICENSE') -Destination $runtime.FullName
Copy-Item -LiteralPath (Join-Path $source 'AuraPads.cmd'),(Join-Path $source 'README.md') -Destination $package.FullName
Copy-Item -LiteralPath $build,(Join-Path $source 'docs') -Destination $package.FullName -Recurse
Copy-Item -LiteralPath (Join-Path $PSScriptRoot 'serve.mjs'),(Join-Path $PSScriptRoot 'address.mjs') -Destination $scripts.FullName
Push-Location $stage.FullName
try {
    & $rar a -ma5 -r $archive 'AuraPads'
    if ($LASTEXITCODE -ne 0) { throw 'RAR no pudo crear el archivo.' }
    & $rar t $archive
    if ($LASTEXITCODE -ne 0) { throw 'La comprobación de RAR falló.' }
    Get-FileHash -LiteralPath $archive -Algorithm SHA256
} finally {
    Pop-Location
}
