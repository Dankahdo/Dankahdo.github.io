# Turns MISC/manga-shelf.txt (my hand-written list of the manga volumes I own)
# into js/data/manga-shelf.js, which fills the Manga Shelf floor of the Anime Log.
#
# Each line of the list is:  [title] [volumes] [thoughts]
# (see the top of MISC/manga-shelf.txt). Then from the site folder run:
#   powershell -ExecutionPolicy Bypass -File tools/manga-shelf-import.ps1
# (anilist-import.ps1 also runs this at the end, so the shelf stays in step
# with the manga list.)
#
# The physical shelf is a subset of the Manga list, so each line is looked up in
# the manga list (js/data/anilist.js) and takes its picture or cover, score,
# link and reading status from there; nothing new is downloaded or made. The
# title can be:
#   - the title exactly as on the Manga floor (capitals, spaces and punctuation
#     don't matter): "Chainsaw Man", "Kimetsu no Yaiba"
#   - the start of it, if only one manga starts that way: "Jojo no Kimyou na Bouken Part 7"
#   - the MyAnimeList ID (the number in the entry's link): "13" for ONE PIECE
# A line that matches nothing is still shown (with a "?" tile), and the script
# warns about it, so check the output for typos.
#
# VOLUMES
# "1-11", "1-3, 5, 7" or "all" are the volumes you own; the site shows the rest
# of the series as missing. How many volumes a finished series has comes from the
# AniList export (the Japanese edition). For a series still running, or an
# edition with a different count, write it after "of": "1-11 of 20", "all of 9".
# With no total, only the gaps between your volumes count as missing. A series
# with just one volume counts as owned even if the brackets are empty. Anything
# else ("Deluxe 1-3") is shown as written and not tracked.
#
# On the site the shelf keeps the order of the list. The status filter picks by
# your reading status, or by missing volumes / complete sets.
param(
  [string]$List = "MISC/manga-shelf.txt",
  [string]$Out = "js/data/manga-shelf.js",
  [string]$From = "js/data/anilist.js", # the manga list to look titles up in
  [string]$Export = "MISC/anilist exports/scrape_anilistmanga.xml" # how many volumes each series has
)
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$Images = "assets/shelf/source"
$PictureFolders = @() # no pictures of its own: it uses the manga list's
$SharedFolder = $null
. (Join-Path $PSScriptRoot "shelf-common.ps1")

$dot = [char]0xB7; $dash = [char]0x2014

# The manga list, indexed by MyAnimeList ID and by title key
$manga = @(Read-ShelfData $From "manga")
$byId = @{}
$byKey = @{}
foreach ($m in $manga) {
  if ($m.url -match "/manga/(\d+)$") { $byId[$Matches[1]] = $m }
  $k = Get-Key $m.title
  if (-not $byKey.ContainsKey($k)) { $byKey[$k] = $m }
}
function Find-Manga($name, $lineNo) {
  if ($name -match "^\d+$") {
    if ($byId.ContainsKey($name)) { return $byId[$name] }
    Write-Warning "line ${lineNo}: no manga with MyAnimeList ID $name on the Manga list"
    return $null
  }
  $k = Get-Key $name
  if ($byKey.ContainsKey($k)) { return $byKey[$k] }
  $starts = @($manga | Where-Object { (Get-Key $_.title).StartsWith($k) })
  if ($k -and $starts.Count -eq 1) { return $starts[0] }
  if ($starts.Count -gt 1) {
    $some = ($starts | Select-Object -First 5 | ForEach-Object { $_.title }) -join "; "
    Write-Warning "line ${lineNo}: '$name' could be $($starts.Count) manga ($some...). Write the full title or the ID."
  } else {
    Write-Warning "line ${lineNo}: '$name' isn't on the Manga list (check the spelling against the Manga floor, or use its MyAnimeList ID)"
  }
  $null
}

# MyAnimeList ID -> volumes in the finished series (the export has 0 for running ones)
$totals = @{}
$exportPath = Resolve-SitePath $Export
if (Test-Path $exportPath) {
  $xml = [xml][IO.File]::ReadAllText($exportPath, [Text.Encoding]::UTF8)
  foreach ($n in $xml.myanimelist.manga) { $totals[[string]$n.manga_mangadb_id] = [int]$n.manga_volumes }
} else { Write-Warning "Can't find $Export, so only totals written in the list (""1-11 of 20"") are known" }

# "1-3, 5" -> 1,2,3,5 ($null if it isn't a plain list of volume numbers)
function Expand-Volumes($text) {
  $nums = foreach ($part in ($text -split ",")) {
    if ($part -notmatch "^\s*(\d{1,4})\s*(?:-\s*(\d{1,4})\s*)?$") { return $null }
    $a = [int]$Matches[1]; $b = if ($Matches[2]) { [int]$Matches[2] } else { $a }
    if ($b -lt $a) { return $null }
    $a..$b
  }
  @($nums | Sort-Object -Unique)
}
# 1,2,3,5 -> "1-3, 5"
function Format-Volumes($nums) {
  $runs = New-Object Collections.ArrayList
  foreach ($n in $nums) {
    if ($runs.Count -and $runs[$runs.Count - 1][1] -eq $n - 1) { $runs[$runs.Count - 1][1] = $n }
    else { [void]$runs.Add(@($n, $n)) }
  }
  ($runs | ForEach-Object { if ($_[0] -eq $_[1]) { "$($_[0])" } else { "$($_[0])-$($_[1])" } }) -join ", "
}

$unlisted = @(); $noTotal = @()
$path = Resolve-SitePath $List
if (-not (Test-Path $path)) { throw "Can't find $List" }
$lineNo = 0
$seen = @{}
$entries = foreach ($line in [IO.File]::ReadAllLines($path, [Text.Encoding]::UTF8)) {
  $lineNo++
  $t = $line.Trim()
  if (-not $t -or $t.StartsWith("#")) { continue }
  # [title] [volumes] [thoughts]; thoughts may contain brackets, and may be left off
  $mt = [regex]::Match($t, "^\[([^\]]*)\]\s*\[([^\]]*)\]\s*(?:\[(.*)\])?\s*$")
  if (-not $mt.Success) {
    Write-Warning "line ${lineNo}: expected [title] [volumes] [thoughts], got: $t"
    continue
  }
  $name = $mt.Groups[1].Value.Trim()
  $vols = ($mt.Groups[2].Value -replace "\s+", " ").Trim()
  $thoughts = ($mt.Groups[3].Value -replace "\s+", " ").Trim()
  if (-not $name) {
    Write-Warning "line ${lineNo}: the title can't be empty: $t"
    continue
  }
  $m = Find-Manga $name $lineNo

  # Which volumes I own and which are missing (see VOLUMES at the top)
  $total = 0; $ownText = $vols
  if ($vols -match "^(?:(.*[^\s])\s*)?of\s*(\d{1,4})$") { $ownText = [string]$Matches[1]; $total = [int]$Matches[2] }
  elseif ($vols -match "^all\s+(\d{1,4})$") { $ownText = "all"; $total = [int]$Matches[1] }
  $written = $total -gt 0
  if (-not $written -and $m.url -match "/manga/(\d+)$") { $total = [int]$totals[$Matches[1]] }
  if (-not $ownText -and $total -eq 1) { $ownText = "1" }
  $own = $null
  if ($ownText -eq "all" -and $total) { $own = @(1..$total) }
  elseif ($ownText) { $own = Expand-Volumes $ownText }
  $volumes = $null
  if ($own) {
    $own = @($own)
    $last = $own[-1]
    if ($total -and $last -gt $total) {
      Write-Warning "line ${lineNo}: you own volume $last of '$name' but it should only have $total. Write how many your edition has, e.g. [$ownText of $last]"
      $total = 0
    }
    if (-not $total) { $noTotal += $name }
    $upTo = if ($total) { $total } else { $last }
    $gone = @(1..$upTo | Where-Object { $own -notcontains $_ })
    $volumes = [ordered]@{ own = Format-Volumes $own; have = $own.Count; lack = $gone.Count }
    if ($gone.Count) { $volumes.missing = Format-Volumes $gone }
    if ($total) { $volumes.total = $total }
  } elseif (-not $ownText) { $unlisted += $name }
  elseif ($ownText -match "^[\d\s,\-]+$" -or $ownText -eq "all") {
    Write-Warning "line ${lineNo}: can't work out the volumes '$vols' (write e.g. 1-3, 5 or all of 9)"
  }

  $e = [ordered]@{ title = if ($m) { $m.title } else { $name } }
  if ($m -and $seen.ContainsKey($m.title)) { Write-Warning "line ${lineNo}: '$($m.title)' is already on the list (line $($seen[$m.title]))" }
  if ($m) { $seen[$m.title] = $lineNo }
  if ($m.image) { $e.image = $m.image }
  if ($m.cover) { $e.cover = $true }
  $bits = @(if ($volumes) { "Own $(if ($own.Count -eq 1) { 'volume' } else { 'volumes' }) $($volumes.own)" } elseif ($ownText) { "Own $ownText" } else { "On my shelf" })
  if ($volumes.missing) { $bits += "Missing $($volumes.missing)" }
  elseif ($volumes.total) { $bits += "Complete set" }
  if ($m.status) { $bits += $m.status }
  if ($m.score) { $bits += "$([char]0x2605) $($m.score)/10" }
  $e.note = $bits -join " $dot "
  if ($thoughts) { $e.note += " $dash $thoughts" }
  if ($volumes) {
    $e.meta = if ($volumes.total) { "$($volumes.have)/$($volumes.total) vols" } else { "$($volumes.have) vols" }
    $e.volumes = $volumes
  } elseif ($ownText) { $e.meta = $ownText }
  if ($m.score) { $e.score = $m.score }
  $e.status = if ($m.status) { $m.status } else { "Not on the Manga list" }
  if ($m.url) { $e.url = $m.url }
  $e
}

# Registered as SHELF_DATA.mangaShelf (js/content.js: source: "mangaShelf")
Write-ShelfData $Out "tools/manga-shelf-import.ps1 from MISC/manga-shelf.txt" ([ordered]@{ mangaShelf = @($entries) })

# What's left to fill in before everything missing shows on the site
if ($unlisted) { Write-Host "No volumes written yet, so nothing is tracked for: $($unlisted -join '; ')" }
if ($noTotal) { Write-Host "Total unknown, so only gaps count as missing (write e.g. [1-11 of 20]): $($noTotal -join '; ')" }
