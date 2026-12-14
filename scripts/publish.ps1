# Publish this repository to GitHub (public).
#
# The token is read from the GITHUB_TOKEN environment variable and is never
# written to a file or to the git history.
#
#   $env:GITHUB_TOKEN = "<your PAT with repo scope>"
#   pwsh -File scripts/publish.ps1 -Login <your-github-login> -Repo dsh-edu-three-podium
#
param(
  [Parameter(Mandatory = $true)][string]$Login,
  [string]$Repo = 'dsh-edu-three-podium',
  [string]$Git = "$PSScriptRoot\..\..\tools\PortableGit\cmd\git.exe",
  [string]$Branch = 'main'
)

$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)

if (-not $env:GITHUB_TOKEN) { throw 'Set $env:GITHUB_TOKEN to a PAT with repo scope first.' }
if (-not (Test-Path $Git)) {
  $Git = (Get-Command git -ErrorAction SilentlyContinue)?.Source
  if (-not $Git) { throw "git not found. Pass -Git <path to git.exe>." }
}

$root = Resolve-Path (Join-Path $PSScriptRoot '..')
Push-Location $root
try {
  $headers = @{
    Authorization          = "Bearer $($env:GITHUB_TOKEN)"
    'User-Agent'           = 'dsh-edu-three-podium'
    Accept                 = 'application/vnd.github+json'
  }

  Write-Output "checking whether $Login/$Repo exists..."
  $exists = $true
  try { Invoke-RestMethod -Uri "https://api.github.com/repos/$Login/$Repo" -Headers $headers | Out-Null }
  catch { $exists = $false }

  if (-not $exists) {
    Write-Output "creating $Login/$Repo ..."
    $body = @{
      name        = $Repo
      private     = $false
      description = 'Teacher lesson-preparation workbench for DeepSeek Harness: spec-pack driven skeletons with teaching plans, task books and lesson plans.'
    } | ConvertTo-Json
    Invoke-RestMethod -Method Post -Uri 'https://api.github.com/user/repos' -Headers $headers -Body $body -ContentType 'application/json' | Out-Null
  }

  & $Git remote remove origin 2>$null
  & $Git remote add origin "https://x-access-token:$($env:GITHUB_TOKEN)@github.com/$Login/$Repo.git"
  & $Git push -u origin $Branch
  if ($LASTEXITCODE -ne 0) { throw "push failed with exit code $LASTEXITCODE" }

  # Never leave the token in .git/config.
  & $Git remote set-url origin "https://github.com/$Login/$Repo.git"
  Write-Output "published: https://github.com/$Login/$Repo"
}
finally {
  Pop-Location
}
