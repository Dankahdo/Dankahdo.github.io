# Turns MISC/model-kits.txt (my hand-written list of model kits) into
# js/data/models.js, which fills the Model Kits floor of "What's on my shelf".
#
# Each line of the list is:  [build grade] [name] [date] [thoughts]
# (see the top of MISC/model-kits.txt). Then from the site folder run:
#   powershell -ExecutionPolicy Bypass -File tools/models-import.ps1
#
# On the site:
#   - newest kits first, then ones without a date (in progress / backlog)
#   - the build grade is the big 3D block on kits without a picture, and the
#     status filter lets visitors pick a grade
#   - the info bar shows the full grade name, the date and your thoughts
#
# PICTURES
# Put pictures in assets/shelf/source/models/, named after the kit
# ("Zaku II.png", "Strike Freedom.cutout.png" to remove a white background,
# "RX-78-2+.png" for every kit whose name starts with "RX-78-2"). Same rules as
# the anime and movie pictures.
#
# GALLERIES
# For several photos of one kit, make a FOLDER named after it instead:
#   assets/shelf/source/models/God Gundam/01 Front.jpg, 02 Back view.jpg, ...
# The site shows them in a full-screen gallery (GALLERY button on the info bar),
# in file-name order; the words after the number are the caption. The first
# photo is the tile picture unless the kit also has a single picture.
param(
  [string]$List = "MISC/model-kits.txt",
  [string]$Out = "js/data/models.js",
  [string]$Images = "assets/shelf/source",
  [switch]$Rebuild # re-make every picture texture, even unchanged ones
)
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$PictureFolders = @("models")
$SharedFolder = $null
. (Join-Path $PSScriptRoot "shelf-common.ps1")

$dot = [char]0xB7; $dash = [char]0x2014

# Full names for the usual grades; anything else is shown as written
$grades = @{
  "HG" = "High Grade 1/144"; "RG" = "Real Grade 1/144"; "MG" = "Master Grade 1/100"
  "PG" = "Perfect Grade 1/60"; "EG" = "Entry Grade 1/144"; "SD" = "Super Deformed"
  "FM" = "Full Mechanics 1/100"; "RE/100" = "Reborn-One Hundred 1/100"; "MGEX" = "Master Grade EX 1/100"
  "MGSD" = "Master Grade SD"; "PGU" = "Perfect Grade Unleashed 1/60"; "PG UNLEASHED" = "Perfect Grade Unleashed 1/60"
  "HIRM" = "High-Resolution Model 1/100"; "MEGA SIZE" = "Mega Size 1/48"; "HGUC" = "High Grade Universal Century 1/144"
}

$path = Resolve-SitePath $List
if (-not (Test-Path $path)) { throw "Can't find $List" }
$lineNo = 0
$kits = foreach ($line in [IO.File]::ReadAllLines($path, [Text.Encoding]::UTF8)) {
  $lineNo++
  $t = $line.Trim()
  if (-not $t -or $t.StartsWith("#")) { continue }
  # [grade] [name] [date] [thoughts]; thoughts may contain brackets, and may be left off
  $m = [regex]::Match($t, "^\[([^\]]*)\]\s*\[([^\]]*)\]\s*\[([^\]]*)\]\s*(?:\[(.*)\])?\s*$")
  if (-not $m.Success) {
    Write-Warning "line ${lineNo}: expected [grade] [name] [date] [thoughts], got: $t"
    continue
  }
  $grade = $m.Groups[1].Value.Trim()
  $name = $m.Groups[2].Value.Trim()
  $date = $m.Groups[3].Value.Trim()
  $thoughts = ($m.Groups[4].Value -replace "\s+", " ").Trim()
  if (-not $grade -or -not $name) {
    Write-Warning "line ${lineNo}: the grade and the name can't be empty: $t"
    continue
  }
  $parsed = [datetime]::MinValue
  $hasDate = $date -and [datetime]::TryParse($date, [ref]$parsed)
  if ($date -and -not $hasDate) { Write-Warning "line ${lineNo}: couldn't read the date '$date' (it's shown as written, but sorted last)" }

  $full = $grades[$grade.ToUpperInvariant()]
  $bits = @(if ($full) { $full } else { $grade })
  if ($date) { $bits += "built $date" } else { $bits += "in progress / backlog" }
  $note = $bits -join " $dot "
  if ($thoughts) { $note += " $dash $thoughts" }

  $e = [ordered]@{ title = $name }
  [void](Set-Picture $e "models" $null $name)
  [void](Set-Gallery $e "models" $name) # a folder of photos named after the kit
  $e.note = $note
  $e.meta = $grade
  # The big 3D block on kits without a picture: long grades shortened to fit a tile
  # ("PG Unleashed" -> "PGU", "Mega Size" -> "MS")
  $e.badge = if ($grade.Length -le 6) { $grade } else { (($grade -split "[\s/-]+" | Where-Object { $_ } | ForEach-Object { if ($_ -cmatch "^[A-Z0-9]+$") { $_ } else { $_.Substring(0, 1).ToUpper() } }) -join "") }
  if ($e.badge.Length -gt 6) { $e.badge = $e.badge.Substring(0, 6) }
  $e.status = $grade # so the status filter picks by grade
  [pscustomobject]@{ Entry = $e; HasDate = [bool]$hasDate; Date = $parsed; Line = $lineNo }
}
$kits = @($kits)

# Newest first, then kits without a (readable) date in the order they're listed
$kits = $kits | Sort-Object @{ e = { $_.HasDate }; Descending = $true }, @{ e = { $_.Date }; Descending = $true }, @{ e = { $_.Line } }

# Registered as SHELF_DATA.models (js/content.js: source: "models")
Write-ShelfData $Out "tools/models-import.ps1 from MISC/model-kits.txt" ([ordered]@{ models = @($kits | ForEach-Object { $_.Entry }) })

Complete-Pictures
