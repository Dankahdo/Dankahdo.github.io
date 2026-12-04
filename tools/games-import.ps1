# Turns MISC/games.txt (my hand-written list of games) into js/data/games.js,
# which fills each console's floor under Games on "What's on my shelf".
#
# Each line of the list is:  [console] [title] [status] [score] [thoughts]
# (see the top of MISC/games.txt). Then from the site folder run:
#   powershell -ExecutionPolicy Bypass -File tools/games-import.ps1
#
# CONSOLES
# Each console is its own list, named "games" + its code, which js/content.js
# shows with source: "gamesPS2" etc. The codes (and other ways to write them):
#   PS1   (PSX, PlayStation)      PS2  (PlayStation 2)     PS3 (PlayStation 3)
#   360   (Xbox 360, X360)        SNES (Super Nintendo)    GB  (Game Boy)
#   DS    (NDS, Nintendo DS)      Steam (PC)
# Any other console still gets a list ("[Switch]" -> gamesSwitch); add a node
# with that source under Games in js/content.js to show it (the script reminds you).
#
# On the site, each console's games are sorted by status (playing, beaten,
# on hold, backlog, dropped), then by score. Your score is the 3D number, and
# the status filter picks by status.
#
# BOX ART
# Your own pictures go in assets/shelf/source/games/, named after the game
# ("Shadow of the Colossus.png", "Final Fantasy+.png" for every title starting
# with it, ".cutout" to remove a white background; same rules as the anime
# pictures). Console games without one use that console's North American box
# from the libretro-thumbnails collections on GitHub (MISC/games/boxart-matches.txt
# lists which); anything else uses its cover from Wikipedia, looked up by title
# (and year, if you wrote one). The site links to those image servers; nothing is
# downloaded into the project, and only the titles are sent to Wikipedia. Lookups
# are remembered in MISC/games/covers.json and boxart-<console>.txt, and
# MISC/games/cover-matches.txt lists which article each Wikipedia cover came from.
# Use -NoCovers to skip this, -RefreshCovers to look everything up again.
param(
  [string]$List = "MISC/games.txt",
  [string]$Out = "js/data/games.js",
  [string]$Images = "assets/shelf/source",
  [string]$CoverCache = "MISC/games/covers.json",
  [switch]$Rebuild,       # re-make every picture texture, even unchanged ones
  [switch]$NoCovers,      # don't use Wikipedia covers
  [switch]$RefreshCovers  # look every cover up again
)
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$PictureFolders = @("games")
$SharedFolder = $null
. (Join-Path $PSScriptRoot "shelf-common.ps1")

$star = [char]0x2605; $dot = [char]0xB7; $dash = [char]0x2014

# Console codes, in the order of the Games floor, and other ways to write them
$consoles = [ordered]@{
  "PS1" = @("ps1", "psx", "ps", "playstation", "playstation1")
  "PS2" = @("ps2", "playstation2")
  "PS3" = @("ps3", "playstation3")
  "360" = @("360", "xbox360", "x360")
  "SNES" = @("snes", "supernintendo", "supernes")
  "GB" = @("gb", "gameboy")
  "DS" = @("ds", "nds", "nintendods")
  "Steam" = @("steam", "pc")
}
$alias = @{}
foreach ($c in $consoles.Keys) { foreach ($a in $consoles[$c]) { $alias[$a] = $c } }
function Get-ListName($code) { "games" + ($code -replace "[^A-Za-z0-9]", "") }

# Statuses sort in this order; anything else sorts with "on hold"
$rank = @{
  "playing" = 0; "current" = 0; "favorite" = 0; "multiplayer" = 0
  "beaten" = 1; "complete" = 1; "completed" = 1; "finished" = 1; "100%" = 1; "platinum" = 1; "platinumed" = 1
  "on hold" = 2; "paused" = 2
  "backlog" = 3; "plan to play" = 3; "wishlist" = 3; "unplayed" = 3; "unfinished" = 3
  "dropped" = 4; "abandoned" = 4
}

$path = Resolve-SitePath $List
if (-not (Test-Path $path)) { throw "Can't find $List" }
$lineNo = 0
$games = foreach ($line in [IO.File]::ReadAllLines($path, [Text.Encoding]::UTF8)) {
  $lineNo++
  $t = $line.Trim()
  if (-not $t -or $t.StartsWith("#")) { continue }
  # [console] [title] [status] [score] [thoughts]; status/score may be empty ([]),
  # thoughts may contain brackets, and may be left off
  $m = [regex]::Match($t, "^\[([^\]]*)\]\s*\[([^\]]*)\]\s*\[([^\]]*)\]\s*\[([^\]]*)\]\s*(?:\[(.*)\])?\s*$")
  if (-not $m.Success) {
    Write-Warning "line ${lineNo}: expected [console] [title] [status] [score] [thoughts], got: $t"
    continue
  }
  $con = $m.Groups[1].Value.Trim()
  $title = ($m.Groups[2].Value -replace "\s+", " ").Trim()
  $status = $m.Groups[3].Value.Trim()
  $scoreText = $m.Groups[4].Value.Trim()
  $thoughts = ($m.Groups[5].Value -replace "\s+", " ").Trim()
  if (-not $con -or -not $title) {
    Write-Warning "line ${lineNo}: the console and the title can't be empty: $t"
    continue
  }
  $code = $alias[(Get-Key $con)]
  if (-not $code) { $code = $con }

  # "Kingdom Hearts HD 1.5 + 2.5 Remix {Kingdom Hearts HD 1.5 Remix}": use that
  # exact Wikipedia article for the cover (when the automatic match is wrong)
  $wiki = ""
  if ($title -match "^(.*\S)\s*\{([^}]+)\}$") { $title = $Matches[1]; $wiki = $Matches[2].Trim() }

  # "Doom (1993)": the year picks the right Wikipedia article and goes in the
  # info bar; the tile shows just "Doom"
  $year = ""
  if ($title -match "^(.*\S)\s*\(((?:19|20)\d\d)\)$") { $title = $Matches[1]; $year = $Matches[2] }

  # "8", "8/10" or "8.5"
  $score = 0
  if ($scoreText) {
    $s = 0.0
    if ($scoreText -match "^(\d+(?:\.\d+)?)(?:\s*/\s*10)?$" -and [double]::TryParse($Matches[1], [Globalization.NumberStyles]::Float, [Globalization.CultureInfo]::InvariantCulture, [ref]$s) -and $s -le 10) {
      $score = $s
    } else {
      Write-Warning "line ${lineNo}: the score '$scoreText' should be a number from 0 to 10 (left out)"
    }
  }

  $r = $rank[$status.ToLowerInvariant()]
  [pscustomobject]@{
    Key = if ($wiki) { "$title {$wiki}" } elseif ($year) { "$title ($year)" } else { $title }
    Name = $title; Year = $year; Wiki = $wiki; Console = $code; Status = $status; Score = $score; Thoughts = $thoughts
    Rank = if ($null -ne $r) { $r } else { 2 }; Line = $lineNo
  }
}
$games = @($games)

# ---------- Covers from Wikipedia (Find-WikiImages in shelf-common.ps1) ----------
$covers = @{}
if (-not $NoCovers -and $games.Count) {
  $unique = @($games | Group-Object Key | ForEach-Object { $_.Group[0] })
  # The page must be about a game ("2005 video game", "videogame", or "1996 video
  # games" for paired releases like Pokemon Red/Blue), not a series, franchise,
  # character, console or company
  $covers = Find-WikiImages $unique $CoverCache "^(?!.*\b(franchise|series|character|console|company|developer|publisher)\b).*games?\b" `
    { param($f) $n = $f.Name; $y = $f.Year; if ($f.Wiki) { $f.Wiki } else { @(if ($y) { "$n ($y video game)" }) + @("$n (video game)", $n) } } `
    { param($f, $clean) if ($f.Wiki) { $f.Wiki } else { "$($f.Name) $($f.Year) video game".Replace("  ", " "), "$clean video game" } } `
    -Refresh:$RefreshCovers
  Write-WikiMatches $unique $covers (Join-Path (Split-Path $CoverCache) "cover-matches.txt") "tools/games-import.ps1" "cover" "$Images/games (named after the game)"
}

# ---------- Box art for the right console (libretro-thumbnails) ----------
# Wikipedia shows one box per game, often another console's (a GameCube or PC
# box on the PS2 floor). The libretro-thumbnails collections on GitHub have each
# console's own boxes, named like "Jak 3 (USA) (En,Fr).png", so a console game
# uses its North American box from there when one matches, and Wikipedia's
# otherwise. Each console's file list is fetched once into MISC/games/boxart-<code>.txt.
$boxRepos = @{
  "PS1" = "Sony_-_PlayStation"; "PS2" = "Sony_-_PlayStation_2"; "PS3" = "Sony_-_PlayStation_3"
  "360" = "Microsoft_-_Xbox_360"; "SNES" = "Nintendo_-_Super_Nintendo_Entertainment_System"
  "GB" = "Nintendo_-_Game_Boy"; "DS" = "Nintendo_-_Nintendo_DS"
}
# "Incredible Hulk, The - Ultimate Destruction (USA)" and "The Incredible Hulk:
# Ultimate Destruction" both become "theincrediblehulkultimatedestruction"
function Get-BoxKey($s) {
  $s = [string]$s -replace "\.png$", "" -replace "\s*\([^)]*\)", "" # (USA), (En,Fr), (Rev 1)
  $s = $s -replace "^(.*?), (The|A|An)\b", '$2 $1'                  # "Hulk, The - X" -> "The Hulk - X"
  $s = $s.Normalize([Text.NormalizationForm]::FormD) -replace "\p{Mn}", "" # accents dropped
  $s.ToLowerInvariant() -replace "[^\p{L}\p{N}]", ""
}
$boxArt = @{}
$boxLines = @()
if (-not $NoCovers -and $games.Count) {
  $dir = Split-Path (Resolve-SitePath $CoverCache)
  foreach ($code in @($games | ForEach-Object Console | Sort-Object -Unique)) {
    $repo = $boxRepos[$code]
    if (-not $repo) { continue }
    $listFile = Join-Path $dir "boxart-$code.txt"
    if ($RefreshCovers -or -not (Test-Path $listFile)) {
      Write-Host "Fetching the $code box art list..."
      try {
        # GitHub sometimes answers a big tree with a 500 on the first try
        $tree = $null
        foreach ($try in 1..3) {
          try { $tree = Invoke-RestMethod "https://api.github.com/repos/libretro-thumbnails/$repo/git/trees/HEAD?recursive=1" -UserAgent "shelf-games-import"; break }
          catch { if ($try -eq 3) { throw }; Start-Sleep -Seconds 5 }
        }
        $names = @($tree.tree | Where-Object { $_.path -like "Named_Boxarts/*.png" } | ForEach-Object { $_.path.Substring(14) })
        [IO.File]::WriteAllLines($listFile, [string[]]$names, (New-Object Text.UTF8Encoding $false))
      } catch { Write-Warning "couldn't fetch the $code box art list ($($_.Exception.Message)); using Wikipedia covers"; continue }
    }
    # Skip demos and prototypes; prefer the USA box, then a worldwide one, then any
    $index = @{}
    foreach ($n in [IO.File]::ReadAllLines($listFile, [Text.Encoding]::UTF8)) {
      if ($n -match "\((Demo|Beta|Proto|Sample|Kiosk)[^)]*\)") { continue }
      $rankNo = if ($n -match "\(USA") { 0 } elseif ($n -match "\(World") { 1 } elseif ($n -match "\(Canada") { 2 } else { 3 }
      # Licensed games often carry the licensor first ("Nickelodeon SpongeBob
      # SquarePants - ...", "Disney-Pixar Finding Nemo"): file them under both names
      $short = $n -replace "^(Nickelodeon|Disney-Pixar|Disney's|Disney|DreamWorks|Walt Disney Pictures Presents|Cartoon Network) ", ""
      foreach ($k in @(Get-BoxKey $n) + @(if ($short -ne $n) { Get-BoxKey $short })) {
        $best = $index[$k]
        if (-not $best -or $rankNo -lt $best.Rank -or ($rankNo -eq $best.Rank -and $n.Length -lt $best.Name.Length)) {
          $index[$k] = @{ Rank = $rankNo; Name = $n }
        }
      }
    }
    foreach ($g in @($games | Where-Object { $_.Console -eq $code })) {
      # The title, else the Wikipedia article it was matched to (forced or found)
      $page = $covers[$g.Key].page
      $hit = $null
      foreach ($cand in @($g.Name, $g.Wiki, $page)) {
        if ($cand -and -not $hit) { $hit = $index[(Get-BoxKey ($cand -replace "\s*\(video game\)$", ""))] }
      }
      if ($hit) {
        $boxArt[$g.Key] = "https://raw.githubusercontent.com/libretro-thumbnails/$repo/HEAD/Named_Boxarts/" + [uri]::EscapeDataString($hit.Name).Replace("%2C", ",")
        $boxLines += "[$code] $($g.Key)  ->  $($hit.Name)"
      } else {
        $boxLines += "[$code] $($g.Key)  ->  no $code box art, using Wikipedia's cover"
      }
    }
  }
  $boxFile = Join-Path $dir "boxart-matches.txt"
  [IO.File]::WriteAllLines($boxFile, [string[]](@("# Written by tools/games-import.ps1: which libretro-thumbnails box each game uses.") + ($boxLines | Sort-Object)), (New-Object Text.UTF8Encoding $false))
  Write-Host "  $($boxArt.Count) games use their own console's box (see MISC\games\boxart-matches.txt)"
}

# ---------- Build each console's list ----------
$lists = [ordered]@{}
foreach ($c in $consoles.Keys) { $lists[(Get-ListName $c)] = @() } # every known console, even empty
$byConsole = $games | Sort-Object @{ e = { $_.Rank } }, @{ e = { $_.Score }; Descending = $true }, @{ e = { $_.Line } } | Group-Object Console
foreach ($grp in $byConsole) {
  $name = Get-ListName $grp.Name
  if (-not $lists.Contains($name)) {
    Write-Warning "console '$($grp.Name)' isn't one of the usual ones; its games are in the list '$name'. To show them, add a console under Games in js/content.js with source: `"$name`"."
  }
  $lists[$name] = @(foreach ($g in $grp.Group) {
    $e = [ordered]@{ title = $g.Name }
    if (-not (Set-Picture $e "games" $null $g.Name)) {
      $p = $covers[$g.Key]
      if ($boxArt[$g.Key]) { $e.image = $boxArt[$g.Key]; $e.cover = $true }
      elseif ($p -and $p.img -ne "-") { $e.image = $p.img; $e.cover = $true }
    }
    $bits = @()
    if ($g.Status) { $bits += $g.Status }
    if ($g.Year) { $bits += $g.Year }
    if ($g.Score) { $bits += "$star $($g.Score)/10" }
    $e.note = $bits -join " $dot "
    if ($g.Thoughts) { $e.note = (@($e.note, $g.Thoughts) | Where-Object { $_ }) -join " $dash " }
    $e.meta = if ($g.Score) { "$star $($g.Score)/10" } elseif ($g.Status) { $g.Status } else { $g.Console }
    if ($g.Score) { $e.score = $g.Score }
    if ($g.Status) { $e.status = $g.Status }
    $e
  })
}

# Registered as SHELF_DATA.gamesPS1, .gamesPS2, ... (js/content.js: source: "gamesPS1" etc.)
Write-ShelfData $Out "tools/games-import.ps1 from MISC/games.txt" $lists
$withCover = @($lists.Values | ForEach-Object { $_ } | Where-Object { $_.image }).Count
Write-Host "  ($($games.Count) games, $withCover with a picture)"

Complete-Pictures
