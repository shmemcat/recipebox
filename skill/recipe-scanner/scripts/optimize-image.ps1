param(
    [Parameter(Mandatory = $true)]
    [string]$InputPath,
    [Parameter(Mandatory = $true)]
    [string]$Slug,
    [Parameter(Mandatory = $false)]
    [ValidateSet(0, 90, 180, 270)]
    [int]$Rotate = 0,
    [Parameter(Mandatory = $false)]
    [string]$Crop = "",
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

$filters = New-Object System.Collections.Generic.List[string]
if ($Rotate -eq 90) { $filters.Add("transpose=1") }
elseif ($Rotate -eq 180) { $filters.Add("transpose=1,transpose=1") }
elseif ($Rotate -eq 270) { $filters.Add("transpose=2") }

if ($Crop) {
    # Custom crop expression (e.g. "iw*0.62:iw*0.62:iw*0.20:ih*0.14") followed by center-square safety crop.
    $filters.Add("crop=$Crop")
}
$filters.Add("crop='min(iw,ih)':'min(iw,ih)'")
$filters.Add("scale=1024:1024:flags=lanczos")

$vf = $filters -join ","
& ffmpeg -y -loglevel error -i $InputPath -vf $vf -c:v libwebp -quality 85 -compression_level 6 $outFile

if ($LASTEXITCODE -ne 0 -or -not (Test-Path -LiteralPath $outFile)) {
    throw "ffmpeg failed to create WebP image: $outFile"
}

Write-Output $outFile
