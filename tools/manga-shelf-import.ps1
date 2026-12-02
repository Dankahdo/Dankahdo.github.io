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
# On the site the shelf keeps the order of the list. The badge in the corner of
# the info bar shows the volumes you own, and the status filter picks by your
# reading status.
param(
  [string]$List = "MISC/manga-shelf.txt",
  [string]$Out = "js/data/manga-shelf.js",
  [string]$From = "js/data/anilist.js" # the manga list to look titles up in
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
  # "1-11" -> "Vol. 1-11"; anything already worded ("all 27", "Vol. 3") is shown as written
  $volText = if (-not $vols) { "" } elseif ($vols -match "^[\d\s,\-]+$") { "Vol. $vols" } else { $vols }

  $m = Find-Manga $name $lineNo
  $e = [ordered]@{ title = if ($m) { $m.title } else { $name } }
  if ($m -and $seen.ContainsKey($m.title)) { Write-Warning "line ${lineNo}: '$($m.title)' is already on the list (line $($seen[$m.title]))" }
  if ($m) { $seen[$m.title] = $lineNo }
  if ($m.image) { $e.image = $m.image }
  if ($m.cover) { $e.cover = $true }
  $bits = @(if ($volText) { "Own $($volText -replace '^Vol\. ', 'volumes ')" } else { "On my shelf" })
  if ($m.status) { $bits += $m.status }
  if ($m.score) { $bits += "$([char]0x2605) $($m.score)/10" }
  $e.note = $bits -join " $dot "
  if ($thoughts) { $e.note += " $dash $thoughts" }
  if ($volText) { $e.meta = $volText }
  if ($m.score) { $e.score = $m.score }
  $e.status = if ($m.status) { $m.status } else { "Not on the Manga list" }
  if ($m.url) { $e.url = $m.url }
  $e
}

# Registered as SHELF_DATA.mangaShelf (js/content.js: source: "mangaShelf")
Write-ShelfData $Out "tools/manga-shelf-import.ps1 from MISC/manga-shelf.txt" ([ordered]@{ mangaShelf = @($entries) })
