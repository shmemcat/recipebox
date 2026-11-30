param(
    [Parameter(Mandatory = $true)]
    [string]$InputPath,
    [Parameter(Mandatory = $true)]
    [string]$Slug,
    [Parameter(Mandatory = $false)]
    [string]$RecipesRoot = "D:\My Documents\Recipes"
)

$ErrorActionPreference = "Stop"

if (-not (Test-Path -LiteralPath $InputPath)) {
    throw "Input image not found: $InputPath"
}

$imagesDir = Join-Path $RecipesRoot "_cookbook\images"
New-Item -ItemType Directory -Force -Path $imagesDir | Out-Null
$outFile = Join-Path $imagesDir "$Slug.webp"

# Center-crop to square and scale to 1024x1024 crisp WebP.
$vf = "crop='min(iw,ih)':'min(iw,ih)',scale=1024:1024:flags=lanczos"
& ffmpeg -y -loglevel error -i $InputPath -vf $vf -c:v libwebp -quality 84 -compression_level 6 $outFile

if ($LASTEXITCODE -ne 0 -or -not (Test-Path -LiteralPath $outFile)) {
    throw "ffmpeg failed to create WebP image: $outFile"
}

Write-Output $outFile
