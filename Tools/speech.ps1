$ErrorActionPreference = 'Stop'
$root = Join-Path $PSScriptRoot '..\Source\stt'
New-Item $root -ItemType Directory -Force | Out-Null
function Get-VerifiedFile($name, $url, $hash) {
    $file = Join-Path $root $name
    if ((Test-Path $file) -and (Get-FileHash $file).Hash -eq $hash) { return }
    curl.exe --fail --location --silent --show-error --retry 4 --proto '=https' -o "$file.part" $url
    if ($LASTEXITCODE -ne 0 -or (Get-FileHash "$file.part").Hash -ne $hash) { throw "Unverified download for $name" }
    Move-Item "$file.part" $file -Force
}
Get-VerifiedFile 'ggml-base.en.bin' 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/ggml-base.en.bin' 'A03779C86DF3323075F5E796CB2CE5029F00EC8869EEE3FDFB897AFE36C6D002'
Get-VerifiedFile 'ggml-silero-v6.2.0.bin' 'https://huggingface.co/ggml-org/whisper-vad/resolve/main/ggml-silero-v6.2.0.bin' '2AA269B785EEB53A82983A20501DDF7C1D9C48E33AB63A41391AC6C9F7FB6987'
Get-VerifiedFile 'whisper.zip' 'https://github.com/ggml-org/whisper.cpp/releases/download/b5907/whisper-bin-x64.zip' 'ECCA07B277D943E9B9F4712856A144B857271A6B333104E511E1988E80DB582B'
Expand-Archive (Join-Path $root 'whisper.zip') -DestinationPath (Join-Path $root 'b5907') -Force
if (!(Test-Path (Join-Path $root 'b5907\Release\whisper-cli.exe'))) { throw 'Missing speech executable' }
