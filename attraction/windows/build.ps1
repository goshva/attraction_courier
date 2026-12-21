$ErrorActionPreference = 'Stop'
Push-Location "$PSScriptRoot\.."
try {
    $compiler = "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe"
    New-Item -ItemType Directory -Force windows\build | Out-Null
    bun build server.ts --compile --asset=public --no-compile-autoload-dotenv --no-compile-autoload-bunfig --outfile windows\build\engine.exe
    if ($LASTEXITCODE) { throw 'Bun build failed' }
    & $compiler /nologo /target:winexe /codepage:65001 /out:windows\build\Attraction.exe windows\App.cs
    if ($LASTEXITCODE) { throw 'Launcher build failed' }
    & $compiler /nologo /target:winexe /codepage:65001 /define:SETUP /resource:windows\build\engine.exe,engine.exe /resource:windows\build\Attraction.exe,Attraction.exe /out:setup.exe windows\App.cs
    if ($LASTEXITCODE) { throw 'Setup build failed' }
} finally { Pop-Location }
