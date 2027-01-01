# Installs the newest CJCRSG Presenter on Windows, or updates it. Paste this in PowerShell:
#   irm https://raw.githubusercontent.com/eydamson-dev/cjcrsg-presenter/main/install.ps1 | iex
# The newest test version:
#   & ([scriptblock]::Create((irm https://raw.githubusercontent.com/eydamson-dev/cjcrsg-presenter/main/install.ps1))) -Beta
# One version: the same with -Version 1.7.0 in place of -Beta.
# Keep this file in plain ASCII, and working in the PowerShell 5.1 that comes with Windows.
param([switch]$Beta, [string]$Version)

# in a block of its own, so that the settings below do not stay in the window of the user. "exit" would close that window
& {
    param([bool]$Beta, [string]$Asked)
    $ErrorActionPreference = "Stop"
    # the progress bar makes downloads very slow in PowerShell 5.1
    $ProgressPreference = "SilentlyContinue"
    $repo = "eydamson-dev/cjcrsg-presenter"
    $name = "CJCRSG Presenter"
    $folder = Join-Path ([IO.Path]::GetTempPath()) ("cjcrsg-presenter-" + [Guid]::NewGuid())

    try {
        if (-not [Environment]::Is64BitOperatingSystem) { throw "There is no version for a 32-bit Windows." }
        # the installer closes the app by itself, and that must not happen during a service
        if (Get-Process -Name $name -ErrorAction SilentlyContinue) { throw "$name is open. Close it, then run this again." }

        [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12
        try { $list = Invoke-RestMethod -UseBasicParsing "https://api.github.com/repos/$repo/releases?per_page=100" }
        catch { throw "Could not reach GitHub. Check the internet and try again." }

        # test versions count only with -Beta, or when there is no normal version yet
        $releases = @($list | Where-Object { $_.tag_name -and -not $_.draft })
        if ($Asked) {
            $release = $releases | Where-Object { $_.tag_name -eq "v$Asked" } | Select-Object -First 1
            if (-not $release) { throw "There is no version $Asked. See https://github.com/$repo/releases" }
        } else {
            $release = $releases | Where-Object { $Beta -or -not $_.prerelease } | Select-Object -First 1
            if (-not $release) { $release = $releases | Select-Object -First 1 }
        }
        if (-not $release) { throw "There is no version to install yet." }
        $version = $release.tag_name -replace "^v", ""
        $file = $release.assets | Where-Object { $_.name -like "*-x64.exe" } | Select-Object -First 1
        if (-not $file) { throw "Version $version has no installer for Windows." }

        Write-Host "Installing $name $version"
        Write-Host ("Downloading {0} ({1:N0} MB)..." -f $file.name, ($file.size / 1MB))
        New-Item -ItemType Directory -Path $folder | Out-Null
        $installer = Join-Path $folder $file.name
        try { Invoke-WebRequest -UseBasicParsing $file.browser_download_url -OutFile $installer }
        catch { throw "Could not download the installer. Check the internet and try again." }
        if ($file.digest -and $file.digest -ne ("sha256:" + (Get-FileHash $installer -Algorithm SHA256).Hash)) { throw "The downloaded file is not complete. Try again." }

        Write-Host "Installing, this can take a minute..."
        $process = Start-Process -FilePath $installer -ArgumentList "/S" -Wait -PassThru
        if ($process.ExitCode -ne 0) { throw "The installer stopped with code $($process.ExitCode)." }
        Write-Host "Done. Open $name from the Start menu." -ForegroundColor Green
    } catch {
        Write-Host $_.Exception.Message -ForegroundColor Red
    } finally {
        if (Test-Path $folder) { Remove-Item $folder -Recurse -Force -ErrorAction SilentlyContinue }
    }
} $Beta.IsPresent ($Version -replace "^v", "")
