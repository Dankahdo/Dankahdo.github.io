# Shared code for the shelf import scripts (anilist-import.ps1,
# letterboxd-import.ps1, models-import.ps1, games-import.ps1,
# manga-shelf-import.ps1): picture matching, lookup caches, Wikipedia picture
# lookups (Find-WikiImages) and writing the data file (Write-ShelfData). Not run
# on its own: each script dot-sources it after setting these:
#   $root            the site folder
#   $Images          the folder holding the picture folders (assets/shelf/source)
#   $PictureFolders  this script's picture folders, e.g. "anime","manga","shared"
#   $SharedFolder    the folder that applies to every list ("shared"), or $null
#   $Rebuild         re-make every texture, even unchanged ones
#
# File names say which entries a picture is for (capitals, spaces and punctuation
# don't matter):
#   21.jpg                 an entry ID (MyAnimeList ID for anime/manga)
#   Sousou no Frieren.png  the entry with exactly that title
#   Dragon Ball+.png       every entry whose title starts with "Dragon Ball"
#   A & B.png              several names in one file
# The most specific match wins (ID > title > longer "+" > shorter "+"), and a
# list's own folder beats the shared one. Add ".cutout" before the extension to
# remove a plain white background. Each picture becomes one texture in $TexDir
# named "<folder>-<name>.png", shared by every entry it matches.

$TexDir = "assets/shelf/entries" # where generated entry textures go (all in one folder)
function Resolve-SitePath($p) { if ([IO.Path]::IsPathRooted($p)) { $p } else { Join-Path $root $p } }

# Lower-case letters and digits only, so "Sousou no Frieren!" matches "sousou-no-frieren.jpg"
function Get-Key($s) { ([string]$s).ToLowerInvariant() -replace "[^\p{L}\p{N}]", "" }

# Read every picture's file name into a rule: which list it covers and which names it matches
$rules = @(foreach ($folder in $PictureFolders) {
  $dir = Join-Path (Resolve-SitePath $Images) $folder
  if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Path $dir | Out-Null; continue }
  Get-ChildItem $dir -File | Where-Object { $_.Extension -match "^\.(png|jpe?g|gif|bmp|webp)$" } | ForEach-Object {
    $base = $_.BaseName -replace "\.cutout$", ""
    $patterns = foreach ($part in ($base -split "\s+&\s+")) {
      $prefix = $part.TrimEnd().EndsWith("+")
      $key = Get-Key $part
      if (-not $key) { continue }
      if ($prefix) { @{ Type = "prefix"; Key = $key } }
      else {
        if ($folder -ne $SharedFolder -and $key -match "^\d+$") { @{ Type = "id"; Key = $key } }
        @{ Type = "title"; Key = $key }
      }
    }
    [pscustomobject]@{
      File = $_; Folder = $folder; Patterns = @($patterns); Used = $false; Entries = @(); Made = $false
      Cutout = $_.BaseName -match "\.cutout$"
      # Texture file name, e.g. "Dragon Ball+.png" -> "dragon-ball-all"
      Name = (($base -replace "\+", " all ").ToLowerInvariant() -replace "[^\p{L}\p{N}]+", "-").Trim("-")
    }
  }
})

# The most specific picture for an entry of list $kind, or $null
function Find-Picture($kind, $id, $title) {
  $titleKey = Get-Key $title
  $best = $null; $bestScore = 0
  foreach ($r in $rules) {
    if ($r.Folder -ne $kind -and $r.Folder -ne $SharedFolder) { continue }
    foreach ($p in $r.Patterns) {
      $s = switch ($p.Type) {
        "id" { if ($id -and "$id" -ne "0" -and $p.Key -eq (Get-Key $id)) { 30000 } else { 0 } }
        "title" { if ($p.Key -eq $titleKey) { 20000 } else { 0 } }
        "prefix" { if ($titleKey.StartsWith($p.Key)) { 10000 + $p.Key.Length * 2 } else { 0 } }
      }
      if ($s -and $r.Folder -eq $kind) { $s += 1 } # the list's own folder beats the shared one
      if ($s -gt $bestScore) { $best = $r; $bestScore = $s }
    }
  }
  $best
}

# Make (or reuse) a picture's PS1 texture; returns its site-relative path
$textures = @{}
function Get-Texture($rule) {
  $file = "$($rule.Folder)-$($rule.Name)$(if ($rule.Cutout) { '.cutout' }).png"
  $rel = "$TexDir/$file"
  if ($textures.ContainsKey($rel)) { return $rel }
  $textures[$rel] = $true
  $out = Resolve-SitePath $rel
  $dir = Split-Path $out
  if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Path $dir | Out-Null }
  if ($Rebuild -or -not (Test-Path $out) -or (Get-Item $out).LastWriteTime -lt $rule.File.LastWriteTime) {
    $white = if ($rule.Cutout) { 244 } else { 256 } # 256 = keep the background
    & (Join-Path $PSScriptRoot "ps1-texture.ps1") -In $rule.File.FullName -Out $out -WhiteThreshold $white 6>$null | Out-Null
    $rule.Made = $true
  }
  $rel
}

# Give an entry its picture if one matches; returns $true if it did
function Set-Picture($entry, $kind, $id, $title) {
  $pic = Find-Picture $kind $id $title
  if (-not $pic) { return $false }
  $entry.image = Get-Texture $pic
  $pic.Used = $true
  $pic.Entries += "$kind`: $title"
  $true
}

# ---------- Galleries: several photos for one entry ----------
# A FOLDER inside a picture folder, named after an entry (capitals, spaces and
# punctuation don't matter), holds that entry's photos, in file-name order:
#   assets/shelf/source/models/God Gundam/01 Front.jpg, 02 Back view.jpg, ...
# Each photo becomes a PS1 texture (the tile and the gallery's side frames) and a
# sharper copy at most $GalleryMax px (the photo in focus), in $GalleryDir. The
# words after a file's number are its caption ("02 Back view.jpg" -> "Back view").
# ".cutout" removes a white background from the texture, as for single pictures.
$GalleryDir = "assets/shelf/gallery"
$GalleryMax = 1200
$galleries = @(foreach ($folder in $PictureFolders) {
  $dir = Join-Path (Resolve-SitePath $Images) $folder
  if (-not (Test-Path $dir)) { continue }
  foreach ($d in Get-ChildItem $dir -Directory) {
    $files = @(Get-ChildItem $d.FullName -File | Where-Object { $_.Extension -match "^\.(png|jpe?g|gif|bmp|webp)$" } | Sort-Object Name)
    if (-not $files.Count) { continue }
    [pscustomobject]@{
      Folder = $folder; Dir = $d; Key = Get-Key $d.Name; Files = $files; Used = $false; Entries = @(); Made = 0
      Name = ($d.Name.ToLowerInvariant() -replace "[^\p{L}\p{N}]+", "-").Trim("-")
    }
  }
})
$sharps = @{}

# The sharper copy of a gallery photo: scaled down to $GalleryMax on its long side
# (never up), PNG if the original can be transparent, else JPEG. Skipped when the
# copy is newer than the photo. Returns $true if it made a new one.
function Save-SharpCopy($file, $rel) {
  $out = Resolve-SitePath $rel
  if (-not $Rebuild -and (Test-Path $out) -and (Get-Item $out).LastWriteTime -ge $file.LastWriteTime) { return $false }
  Add-Type -AssemblyName System.Drawing
  $dir = Split-Path $out
  if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Path $dir | Out-Null }
  $src = [System.Drawing.Image]::FromFile($file.FullName)
  try {
    $k = [Math]::Min(1.0, $GalleryMax / [Math]::Max($src.Width, $src.Height))
    $w = [Math]::Max(1, [int][Math]::Round($src.Width * $k)); $h = [Math]::Max(1, [int][Math]::Round($src.Height * $k))
    $bmp = New-Object System.Drawing.Bitmap $w, $h, ([System.Drawing.Imaging.PixelFormat]::Format32bppArgb)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
    $g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality
    $g.DrawImage($src, 0, 0, $w, $h)
    $g.Dispose()
    if ($rel -like "*.jpg") {
      $codec = [System.Drawing.Imaging.ImageCodecInfo]::GetImageEncoders() | Where-Object { $_.MimeType -eq "image/jpeg" }
      $params = New-Object System.Drawing.Imaging.EncoderParameters 1
      $params.Param[0] = New-Object System.Drawing.Imaging.EncoderParameter ([System.Drawing.Imaging.Encoder]::Quality), 86L
      $bmp.Save($out, $codec, $params)
    } else {
      $bmp.Save($out, [System.Drawing.Imaging.ImageFormat]::Png)
    }
    $bmp.Dispose()
  } finally { $src.Dispose() }
  $true
}

# Give an entry its gallery if a folder matches its title; returns $true if it did.
# The entry's tile picture is the first photo, unless it already has a picture.
function Set-Gallery($entry, $kind, $title) {
  $key = Get-Key $title
  $gal = $galleries | Where-Object { $_.Folder -eq $kind -and $_.Key -eq $key } | Select-Object -First 1
  if (-not $gal) { return $false }
  $gal.Used = $true
  $gal.Entries += "$kind`: $title"
  $i = 0
  $entry.gallery = @(foreach ($f in $gal.Files) {
    $i++
    $nn = "{0:D2}" -f $i
    $rule = [pscustomobject]@{ Folder = $kind; Name = "$($gal.Name)-$nn"; Cutout = $f.BaseName -match "\.cutout$"; File = $f; Made = $false }
    $tex = Get-Texture $rule
    $ext = if ($f.Extension -match "^\.jpe?g$") { "jpg" } else { "png" }
    $rel = "$GalleryDir/$kind-$($gal.Name)-$nn.$ext"
    $sharps[$rel] = $true
    $made = $rule.Made
    $src = $rel
    try { if (Save-SharpCopy $f $rel) { $made = $true } }
    catch {
      Write-Warning "couldn't make a sharp copy of $kind/$($gal.Dir.Name)/$($f.Name) (WebP?); the gallery shows its texture instead"
      $src = $tex
    }
    if ($made) { $gal.Made++ }
    $photo = [ordered]@{ tex = $tex; src = $src }
    $caption = (($f.BaseName -replace "\.cutout$", "") -replace "^[\d\s._-]+", "").Trim()
    if ($caption) { $photo.caption = $caption }
    $photo
  })
  if (-not $entry.Contains("image")) { $entry.image = $entry.gallery[0].tex }
  $true
}

# Say what each picture did, then delete this script's textures that nothing uses any more
function Complete-Pictures {
  $where = ($PictureFolders | ForEach-Object { "$Images/$_" }) -join ", "
  Write-Host ""
  Write-Host "Pictures ($($rules.Count) in $where):"
  if (-not $rules.Count) { Write-Host "  none yet (see the top of this script for how to add some)" }
  if ($galleries.Count) { Write-Host "Galleries ($($galleries.Count) folders):" }
  foreach ($g in $galleries) {
    if (-not $g.Used) {
      Write-Warning "$($g.Folder)/$($g.Dir.Name)/ doesn't match any entry (name the folder exactly like the entry)"
      continue
    }
    Write-Host "  $($g.Folder)/$($g.Dir.Name)/  ->  $($g.Files.Count) photos for $($g.Entries -join ', ') ($(if ($g.Made) { "$($g.Made) new" } else { 'unchanged' }))"
  }
  # Sharp copies nothing uses any more (a photo or a whole gallery removed)
  $mine = "^(" + (($PictureFolders | ForEach-Object { [regex]::Escape($_) }) -join "|") + ")-"
  $galFull = Resolve-SitePath $GalleryDir
  if ($PictureFolders.Count -and (Test-Path $galFull)) {
    Get-ChildItem $galFull -File |
      Where-Object { $_.Name -match $mine -and -not $sharps.ContainsKey("$GalleryDir/$($_.Name)") } |
      ForEach-Object {
        Remove-Item -LiteralPath $_.FullName
        Write-Host "  removed unused gallery photo: $GalleryDir/$($_.Name)"
      }
  }
  foreach ($r in $rules) {
    if (-not $r.Used) {
      Write-Warning "$($r.Folder)/$($r.File.Name) doesn't match any entry (check the name, or end it with + to match titles that start with it)"
      continue
    }
    $state = if ($r.Made) { "NEW texture" } else { "texture unchanged" }
    $n = $r.Entries.Count
    Write-Host "  $($r.Folder)/$($r.File.Name)  ->  $n $(if ($n -eq 1) { 'entry' } else { 'entries' }) ($state)"
    $r.Entries | Select-Object -First 4 | ForEach-Object { Write-Host "      $_" }
    if ($n -gt 4) { Write-Host "      ...and $($n - 4) more" }
  }
  $texFull = Resolve-SitePath $TexDir
  if (-not (Test-Path $texFull)) { return }
  $mine = "^(" + (($PictureFolders | ForEach-Object { [regex]::Escape($_) }) -join "|") + ")-"
  Get-ChildItem $texFull -File -Filter *.png |
    Where-Object { $_.Name -match $mine -and -not $textures.ContainsKey("$TexDir/$($_.Name)") } |
    ForEach-Object {
      Remove-Item -LiteralPath $_.FullName
      Write-Host "  removed unused texture: $TexDir/$($_.Name)"
    }
}

# Read and write small JSON caches (lookup results), e.g. covers and posters
function Read-Cache($path) {
  $map = @{}
  $full = Resolve-SitePath $path
  if (Test-Path $full) {
    (Get-Content $full -Raw -Encoding UTF8 | ConvertFrom-Json).PSObject.Properties | ForEach-Object { $map[$_.Name] = $_.Value }
  }
  $map
}
function Save-Cache($path, $map) {
  $sorted = [ordered]@{}
  $map.Keys | Sort-Object | ForEach-Object { $sorted[$_] = $map[$_] }
  [IO.File]::WriteAllText((Resolve-SitePath $path), ($sorted | ConvertTo-Json -Compress), (New-Object Text.UTF8Encoding($false)))
}

# Write a js/data/*.js file. Each list is registered by name in window.SHELF_DATA,
# and js/content.js picks it up with `source: "<name>"`, so a new importer only
# has to choose a name. $Lists is an ordered hashtable: name -> entries.
#   Write-ShelfData "js/data/models.js" "tools/models-import.ps1 from MISC/model-kits.txt" ([ordered]@{ models = $entries })
function Write-ShelfData($Out, $From, $Lists) {
  $parts = foreach ($name in $Lists.Keys) {
    $rows = @($Lists[$name] | ForEach-Object { "    " + (ConvertTo-Json $_ -Compress -Depth 6) }) -join ",`r`n"
    "  ${name}: [`r`n$rows`r`n  ],"
  }
  # These files are published, so the header names only the script, never the
  # private source it read (e.g. "from MISC/model-kits.txt" stays out)
  $script = ($From -split "\s+from\s+")[0]
  $js = "// Generated by $script. Don't edit by hand:`r`n" +
    "// change its source list and run the script again instead.`r`n" +
    "window.SHELF_DATA = Object.assign(window.SHELF_DATA || {}, {`r`n" +
    ($parts -join "`r`n") + "`r`n});`r`n"
  $full = Resolve-SitePath $Out
  $dir = Split-Path -Parent $full
  if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Path $dir | Out-Null }
  [IO.File]::WriteAllText($full, $js, (New-Object Text.UTF8Encoding($false)))
  foreach ($name in $Lists.Keys) { Write-Host "${name}: $(@($Lists[$name]).Count) entries" }
  Write-Host "Wrote $Out"
}

# Read one list back out of a js/data/ file written by Write-ShelfData, e.g. to
# build a list from another one (manga-shelf-import.ps1 uses the manga list).
# Relies on Write-ShelfData's layout: one entry per line inside "  name: [ ... ],".
function Read-ShelfData($Path, $Name) {
  $full = Resolve-SitePath $Path
  if (-not (Test-Path $full)) { throw "Can't find $Path (run its import script first)" }
  $inside = $false
  $found = $false
  foreach ($line in [IO.File]::ReadAllLines($full, [Text.Encoding]::UTF8)) {
    if ($line -match "^  ${Name}: \[\s*$") { $inside = $true; $found = $true; continue }
    if ($inside -and $line -match "^  \],?\s*$") { break }
    if ($inside -and $line.Trim()) { $line.Trim().TrimEnd(",") | ConvertFrom-Json }
  }
  if (-not $found) { throw "$Path has no list named '$Name'" }
}

# ---------- Pictures from Wikipedia (movie posters, game box art) ----------
# The site links to Wikipedia's image server; nothing is downloaded into the
# project, and only titles are sent. Results are cached, so later runs only look
# up new titles.

# Every call goes through Wikipedia's API and waits ~1s afterwards (Wikipedia's
# limit), and longer when asked to slow down.
function Invoke-Wikipedia($params) {
  $url = "https://en.wikipedia.org/w/api.php?action=query&format=json&formatversion=2&redirects=1" +
    "&prop=pageimages|description|pageprops&ppprop=disambiguation&piprop=thumbnail&pithumbsize=220&pilicense=any&$params"
  for ($try = 1; $try -le 4; $try++) {
    try {
      $res = Invoke-RestMethod -Uri $url -UserAgent "shelf-importer/1.0 (personal website build script)"
      Start-Sleep -Milliseconds 1100
      return $res
    } catch {
      $code = [int]$_.Exception.Response.StatusCode
      if ($code -ne 429 -or $try -eq 4) { return $null }
      $wait = 15 * $try
      Write-Host "  Wikipedia asked us to slow down; waiting $wait s..."
      Start-Sleep -Seconds $wait
    }
  }
}

# Title comparison for Wikipedia pages: like Get-Key, minus a trailing "(...)",
# ignoring accents ("Pokemon" matches a page spelled with an accented e), and
# with Roman numerals as numbers ("Slay the Spire 2" matches "Slay the Spire II")
$romans = @{ II = 2; III = 3; IV = 4; V = 5; VI = 6; VII = 7; VIII = 8; IX = 9; X = 10; XI = 11; XII = 12; XIII = 13; XIV = 14; XV = 15; XVI = 16 }
function Get-TitleKey($s) {
  $plain = ([string]$s).Normalize([Text.NormalizationForm]::FormD) -replace "\p{Mn}", ""
  $plain = [regex]::Replace($plain, "\b(XVI|XIV|XV|XIII|XII|XI|X|IX|VIII|VII|VI|V|IV|III|II)\b", { param($m) [string]$romans[$m.Value] })
  Get-Key (($plain -replace "&", " and ") -replace "\s*\([^)]*\)\s*$", "")
}

# Is this Wikipedia page really this item? Checked for every candidate, so a
# different film/game that merely shares a year or a word can't win.
#   $f      the item: .Name and .Year (Year may be empty). If it has .Wiki (an
#           article the user named), only the page checks apply, not the title ones.
#   $Kinds  regex the page's short description or article name must match, e.g.
#           "film|series" (descriptions can be just a genre, "First-person shooter",
#           while the article is "Doom (2016 video game)")
function Test-WikiPage($page, $f, $Kinds) {
  if (-not $page -or $page.missing -or $page.invalid -or -not $page.thumbnail) { return $false }
  if ($page.pageprops -and $null -ne $page.pageprops.disambiguation) { return $false }
  if ($f.Wiki) { return $true }
  $d = [string]$page.description
  if ($d -notmatch $Kinds -and $page.title -notmatch $Kinds) { return $false }
  # A year in the description or the article name ("Doom (1993 video game)") must
  # be this item's (a year either side allows for festival vs release)
  $years = [regex]::Matches("$d $($page.title)", "\b(19|20)\d\d\b") | ForEach-Object { [int]$_.Value }
  if ($years -and $f.Year -and -not ($years | Where-Object { [Math]::Abs($_ - [int]$f.Year) -le 1 })) { return $false }
  # The page title (without "(2026 film)" etc.) must be the item's title, or one
  # must start with the other, or the item is the part after the page title's
  # colon ("Tears of the Kingdom" -> "The Legend of Zelda: Tears of the Kingdom").
  # "Starts with" doesn't count when the rest is a number: that's a different
  # entry in a series ("Slay the Spire 2" is not "Slay the Spire").
  $a = Get-TitleKey $page.title; $b = Get-TitleKey $f.Name
  if (-not $a -or -not $b) { return $false }
  if ($a -eq $b) { return $true }
  $sub = if ($page.title -match ":\s*([^:]+)$") { Get-TitleKey $Matches[1] } else { "" }
  if ($sub -and $sub -eq $b) { return $true }
  $sequel = { param($rest) $rest -match "^\d" -or $rest -match "^[ivx]+$" }
  ($a.Length -ge 4 -and $b.StartsWith($a) -and -not (& $sequel $b.Substring($a.Length))) -or
    ($b.Length -ge 4 -and $a.StartsWith($b) -and -not (& $sequel $a.Substring($b.Length)))
}

# Look up a picture for each item. Returns a hashtable: item Key -> @{ img = URL;
# page = Wikipedia article } (img "-" = none found). Cached in $Cache.
#   $Items       objects with .Key (cache key), .Name and .Year
#   $Kinds       see Test-WikiPage
#   $Candidates  { param($f) ... } the likely article names, most specific first
#   $Searches    { param($f, $clean) ... } search queries for items not found by name
#   $Refresh     look everything up again
function Find-WikiImages($Items, $Cache, $Kinds, [scriptblock]$Candidates, [scriptblock]$Searches, [switch]$Refresh) {
  $found = @{}
  if (-not $Refresh) {
    (Read-Cache $Cache).GetEnumerator() | Where-Object { $_.Value -isnot [string] } | ForEach-Object { $found[$_.Key] = $_.Value }
  }
  $missing = @($Items | Where-Object { -not $found.ContainsKey($_.Key) })
  if (-not $missing.Count) { return $found }
  [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
  $dir = Split-Path -Parent (Resolve-SitePath $Cache)
  if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Path $dir | Out-Null }
  $names = { param($f) @(& $Candidates $f | Where-Object { $_ -notmatch "[\[\]{}|#<>]" } | Select-Object -Unique) } # not allowed in Wikipedia titles
  Write-Host "Looking up $($missing.Count) pictures on Wikipedia..."

  # 1. Ask for the likely article names directly, many items per request
  $queue = [Collections.ArrayList]@($missing)
  $done = 0
  while ($queue.Count) {
    $batch = @(); $titles = @()
    while ($queue.Count -and ($titles.Count + (& $names $queue[0]).Count) -le 50) {
      $f = $queue[0]; $queue.RemoveAt(0)
      $batch += $f; $titles += & $names $f
    }
    if (-not $batch) { $f = $queue[0]; $queue.RemoveAt(0); continue }
    $res = Invoke-Wikipedia ("titles=" + [uri]::EscapeDataString(($titles | Select-Object -Unique) -join "|"))
    if (-not $res) { Write-Warning "Wikipedia didn't answer; those will be tried again next run"; continue }
    # Follow Wikipedia's spelling fixes and redirects from each name we asked for to its page
    $map = @{}
    foreach ($x in @($res.query.normalized) + @($res.query.redirects)) { if ($x) { $map[$x.from] = $x.to } }
    $pages = @{}; foreach ($pg in $res.query.pages) { $pages[$pg.title] = $pg }
    foreach ($f in $batch) {
      foreach ($t in & $names $f) {
        $hop = 0; while ($map.ContainsKey($t) -and $hop++ -lt 5) { $t = $map[$t] }
        $pg = $pages[$t]
        if (Test-WikiPage $pg $f $Kinds) { $found[$f.Key] = @{ img = $pg.thumbnail.source; page = $pg.title }; break }
      }
    }
    $done += $batch.Count
    Write-Host "  $done/$($missing.Count) checked by name"
    Save-Cache $Cache $found
  }

  # 2. Search for the rest, with the same checks
  $rest = @($missing | Where-Object { -not $found.ContainsKey($_.Key) })
  if ($rest.Count) { Write-Host "Searching for $($rest.Count) more..." }
  foreach ($f in $rest) {
    $clean = (($f.Name -replace "[^\p{L}\p{N}'&:]+", " ") -replace "\s+", " ").Trim()
    $hit = $null; $answered = $false
    foreach ($q in @(& $Searches $f $clean) | Select-Object -Unique) {
      $res = Invoke-Wikipedia ("generator=search&gsrnamespace=0&gsrlimit=5&gsrsearch=" + [uri]::EscapeDataString($q))
      if (-not $res) { continue }
      $answered = $true
      # An exact title match beats a partial one ranked higher by the search
      $ok = @(@($res.query.pages | Sort-Object index) | Where-Object { Test-WikiPage $_ $f $Kinds })
      $hit = @($ok | Where-Object { (Get-TitleKey $_.title) -eq (Get-TitleKey $f.Name) }) + $ok | Select-Object -First 1
      if ($hit) { break }
    }
    if (-not $answered) { Write-Warning "Wikipedia didn't answer for $($f.Key); it'll be tried again next run"; continue }
    $found[$f.Key] = if ($hit) { @{ img = $hit.thumbnail.source; page = $hit.title } } else { @{ img = "-"; page = "" } }
  }
  Save-Cache $Cache $found
  $found
}

# Write a text file listing which Wikipedia article each item's picture came
# from, to check by eye, and say which items have none.
#   $Noun  "poster" / "cover"; $Fix  where the user's own pictures go
function Write-WikiMatches($Items, $Found, $File, $Script, $Noun, $Fix) {
  $lines = foreach ($f in ($Items | Sort-Object Name)) {
    $v = $Found[$f.Key]
    $where = if (-not $v) { "(not looked up yet)" } elseif ($v.img -eq "-") { "NO $($Noun.ToUpper()) FOUND - add your own picture" } else { "Wikipedia: $($v.page)" }
    "$($f.Key)  ->  $where"
  }
  $full = Resolve-SitePath $File
  $dir = Split-Path -Parent $full
  if (-not (Test-Path $dir)) { New-Item -ItemType Directory -Path $dir | Out-Null }
  $title = $Noun.Substring(0, 1).ToUpper() + $Noun.Substring(1)
  [IO.File]::WriteAllLines($full, @("Which Wikipedia article each $Noun came from (written by $Script).",
    "If one is wrong, add your own picture to $Fix.", "") + $lines, (New-Object Text.UTF8Encoding($false)))
  foreach ($f in @($Items | Where-Object { $v = $Found[$_.Key]; $v -and $v.img -eq "-" })) { Write-Host "  no $Noun found for $($f.Key) (add your own picture to $Fix)" }
  Write-Host "$title matches listed in $File"
}
