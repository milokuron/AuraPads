param(
    [Parameter(Mandatory)] [string] $JavaHome,
    [Parameter(Mandatory)] [string] $AndroidJar,
    [Parameter(Mandatory)] [string] $BuildTools,
    [Parameter(Mandatory)] [string] $KeyStore,
    [Parameter(Mandatory)] [string] $OutputDirectory,
    [string] $KeyAlias = 'aurapads'
)
$ErrorActionPreference = 'Stop'
if (-not $env:AURAPADS_SIGNING_PASSWORD) { throw 'Configura AURAPADS_SIGNING_PASSWORD en la sesión.' }
$source = Split-Path -Parent $PSScriptRoot
$main = Join-Path $source 'android/app/src/main'
$dist = Join-Path $source 'dist'
if (-not (Test-Path -LiteralPath (Join-Path $dist 'index.html'))) { throw 'Ejecuta pnpm build.' }
$android = (Resolve-Path -LiteralPath $AndroidJar).Path
$tools = (Resolve-Path -LiteralPath $BuildTools).Path
$env:JAVA_HOME = (Resolve-Path -LiteralPath $JavaHome).Path
$key = (Resolve-Path -LiteralPath $KeyStore).Path
$output = (New-Item -ItemType Directory -Force -Path $OutputDirectory).FullName
$apk = Join-Path $output 'AuraPads-Android.apk'
if (Test-Path -LiteralPath $apk) { throw "El destino ya existe: $apk" }
$stage = (New-Item -ItemType Directory -Path (Join-Path $output ('android-build-' + [Guid]::NewGuid()))).FullName
$classes = (New-Item -ItemType Directory -Path (Join-Path $stage 'classes')).FullName
$dex = (New-Item -ItemType Directory -Path (Join-Path $stage 'dex')).FullName
$resources = Join-Path $stage 'resources.zip'
$manifest = Join-Path $stage 'AndroidManifest.xml'
$compiled = Join-Path $stage 'classes.jar'
$unsigned = Join-Path $stage 'unsigned.apk'
$aligned = Join-Path $stage 'aligned.apk'

function Invoke-BuildTool([string] $Executable, [string[]] $Arguments) {
    & $Executable @Arguments
    if ($LASTEXITCODE -ne 0) { throw "Falló $Executable ($LASTEXITCODE)." }
}

[xml] $manifestDocument = Get-Content -LiteralPath (Join-Path $main 'AndroidManifest.xml') -Raw
$manifestDocument.DocumentElement.SetAttribute('package', 'app.aurapads.mobile')
$manifestDocument.Save($manifest)
Invoke-BuildTool (Join-Path $tools 'aapt2.exe') @('compile','--dir',(Join-Path $main 'res'),'-o',$resources)
Invoke-BuildTool (Join-Path $tools 'aapt2.exe') @(
    'link','-I',$android,'--manifest',$manifest,'-A',$dist,
    '--min-sdk-version','24','--target-sdk-version','35',
    '--version-code','1','--version-name','1.0.0','-o',$unsigned,$resources
)
$java = @(Get-ChildItem -LiteralPath (Join-Path $main 'java') -Filter '*.java' -File -Recurse |
    Select-Object -ExpandProperty FullName)
Invoke-BuildTool (Join-Path $env:JAVA_HOME 'bin/javac.exe') (@('--release','8','-encoding','UTF-8','-classpath',$android,'-d',$classes) + $java)
Invoke-BuildTool (Join-Path $env:JAVA_HOME 'bin/jar.exe') @('cf',$compiled,'-C',$classes,'.')
Invoke-BuildTool (Join-Path $tools 'd8.bat') @('--lib',$android,'--min-api','24','--output',$dex,$compiled)
Invoke-BuildTool (Join-Path $env:JAVA_HOME 'bin/jar.exe') @('uf',$unsigned,'-C',$dex,'classes.dex')
Invoke-BuildTool (Join-Path $tools 'zipalign.exe') @('-f','4',$unsigned,$aligned)
Invoke-BuildTool (Join-Path $tools 'apksigner.bat') @(
    'sign','--ks',$key,'--ks-key-alias',$KeyAlias,'--ks-pass','env:AURAPADS_SIGNING_PASSWORD',
    '--key-pass','env:AURAPADS_SIGNING_PASSWORD','--out',$apk,$aligned
)
Invoke-BuildTool (Join-Path $tools 'apksigner.bat') @('verify','--verbose','--print-certs',$apk)
Get-FileHash -LiteralPath $apk -Algorithm SHA256
