param(
    [Parameter(Mandatory = $true)]
    [string]$SourcePath,
    [Parameter(Mandatory = $false)]
    [string]$Slug = "",
    [Parameter(Mandatory = $false)]
    [string]$RecipesRoot = "D:\My Documents\Recipes"
)

$ErrorActionPreference = "Stop"

if (-not (Test-Path -LiteralPath $SourcePath)) {
    throw "Source file not found: $SourcePath"
}

$ext = [System.IO.Path]::GetExtension($SourcePath).ToLowerInvariant()

function Extract-DocxXmlText {
    param([string]$Path)
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $zip = [System.IO.Compression.ZipFile]::OpenRead($Path)
    try {
        $entry = $zip.GetEntry("word/document.xml")
        if (-not $entry) { return $null }
        $reader = New-Object System.IO.StreamReader($entry.Open(), [System.Text.Encoding]::UTF8)
        $xmlContent = $reader.ReadToEnd()
        $reader.Close()
        [xml]$xml = $xmlContent
        $ns = New-Object System.Xml.XmlNamespaceManager($xml.NameTable)
        $ns.AddNamespace("w", "http://schemas.openxmlformats.org/wordprocessingml/2006/main")
        $paragraphs = $xml.SelectNodes("//w:p", $ns)
        $lines = New-Object System.Collections.Generic.List[string]
        foreach ($p in $paragraphs) {
            $texts = $p.SelectNodes(".//w:t | .//w:tab | .//w:br", $ns)
            $sb = New-Object System.Text.StringBuilder
            foreach ($node in $texts) {
                if ($node.LocalName -eq "tab") { [void]$sb.Append("`t") }
                elseif ($node.LocalName -eq "br") { [void]$sb.Append("`n") }
                else { [void]$sb.Append($node.InnerText) }
            }
            $line = $sb.ToString().TrimEnd()
            if ($line.Length -gt 0) { $lines.Add($line) }
        }
        # Also collect external hyperlink URLs from document.xml.rels for source_url detection.
        $relsEntry = $zip.GetEntry("word/_rels/document.xml.rels")
        if ($relsEntry) {
            $rReader = New-Object System.IO.StreamReader($relsEntry.Open(), [System.Text.Encoding]::UTF8)
            [xml]$relsXml = $rReader.ReadToEnd()
            $rReader.Close()
            $urls = New-Object System.Collections.Generic.HashSet[string]
            foreach ($rel in $relsXml.Relationships.Relationship) {
                if ($rel.TargetMode -eq "External" -and $rel.Target -match "^https?://") {
                    [void]$urls.Add($rel.Target)
                }
            }
            if ($urls.Count -gt 0) {
                $lines.Add("")
                $lines.Add("[EMBEDDED_URLS]")
                foreach ($u in $urls) { $lines.Add($u) }
            }
        }
        return ($lines -join "`n")
    } finally {
        $zip.Dispose()
    }
}

function Extract-WordComText {
    param([string]$Path)
    $word = $null
    $doc = $null
    try {
        $word = New-Object -ComObject Word.Application
        $word.Visible = $false
        $word.DisplayAlerts = 0
        # Open(FileName, ConfirmConversions, ReadOnly)
        $doc = $word.Documents.Open($Path, $false, $true)
        $text = $doc.Content.Text
        # Word uses \r for paragraphs and \a for table cell markers.
        $text = $text -replace "\r\n", "`n" -replace "\r", "`n" -replace "\a", " "
        return $text.Trim()
    } finally {
        if ($doc) { $doc.Close($false) | Out-Null }
        if ($word) { $word.Quit() | Out-Null }
        [System.GC]::Collect()
        [System.GC]::WaitForPendingFinalizers()
    }
}

if ($ext -eq ".docx") {
    $text = Extract-DocxXmlText -Path $SourcePath
    if (-not $text -or $text.Trim().Length -lt 10) {
        $text = Extract-WordComText -Path $SourcePath
    }
    Write-Output $text
}
elseif ($ext -eq ".doc" -or $ext -eq ".rtf") {
    $text = Extract-WordComText -Path $SourcePath
    Write-Output $text
}
elseif ($ext -eq ".txt" -or $ext -eq ".md") {
    Get-Content -LiteralPath $SourcePath -Raw
}
elseif ($ext -eq ".heif" -or $ext -eq ".heic") {
    if (-not $Slug) {
        $Slug = ([System.IO.Path]::GetFileNameWithoutExtension($SourcePath).ToLowerInvariant() -replace "[^a-z0-9]+", "-").Trim("-")
    }
    $previewDir = Join-Path $RecipesRoot "_cookbook\previews"
    New-Item -ItemType Directory -Force -Path $previewDir | Out-Null
    $outFile = Join-Path $previewDir "$Slug.jpg"
    & ffmpeg -y -loglevel error -i $SourcePath -update 1 -frames:v 1 -q:v 3 $outFile
    if ($LASTEXITCODE -ne 0 -or -not (Test-Path -LiteralPath $outFile)) {
        throw "ffmpeg failed to convert HEIF image: $SourcePath"
    }
    Write-Output "PREVIEW_IMAGE=$outFile"
}
else {
    Write-Output "DIRECT_READ=$SourcePath"
}
