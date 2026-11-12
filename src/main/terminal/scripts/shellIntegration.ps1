<#
.SYNOPSIS
LynxHub Shell Integration for PowerShell
Emits OSC 633 sequences for prompt, command execution, exit codes, and CWD tracking.
#>

if ($env:LYNX_SHELL_INTEGRATION_LOADED) {
    return
}
$env:LYNX_SHELL_INTEGRATION_LOADED = '1'

# Save original prompt
if (Test-Path function:global:prompt) {
    $Script:OriginalPrompt = $function:global:prompt
} else {
    $Script:OriginalPrompt = { "PS $($executionContext.SessionState.Path.CurrentLocation)$('>' * ($nestedPromptLevel + 1)) " }
}

$Global:__LynxState = @{
    HasRunCommand = $false
    Executing     = $false
    LastHistoryId = -1
}

function global:prompt {
    # 1. Capture success/failure of last command IMMEDIATELY before any cmdlet overwrites $?
    $LastSuccess = $global:?
    $LastExit = $global:LASTEXITCODE
    Set-StrictMode -Off
    $LastHistoryEntry = Get-History -Count 1
    $Escape = [char]0x1b
    $Bel = [char]0x07

    $Result = ""

    # Report exit code of previous command if one ran
    if ($Global:__LynxState.HasRunCommand) {
        $Global:__LynxState.HasRunCommand = $false

        # If history ID did not advance, the running command was cancelled/interrupted (e.g. Ctrl+C)
        if ($LastHistoryEntry -and $Global:__LynxState.LastHistoryId -ne -1 -and $LastHistoryEntry.Id -eq $Global:__LynxState.LastHistoryId) {
            # Cancelled: emit OSC 633;D without exit code
            $Result += "$Escape]633;D$Bel"
        } else {
            $Code = if ($LastSuccess) { 0 } else { if ($null -ne $LastExit -and $LastExit -ne 0) { $LastExit } else { 1 } }
            $Result += "$Escape]633;D;$Code$Bel"
        }
    }

    # Report CWD
    try {
        $Cwd = $executionContext.SessionState.Path.CurrentLocation.ProviderPath
        $Result += "$Escape]633;P;Cwd=$Cwd$Bel"
    } catch {}

    # Prompt start
    $Result += "$Escape]633;A$Bel"

    # Render original prompt
    try {
        $Result += & $Script:OriginalPrompt
    } catch {
        $Result += "PS > "
    }

    # Command start (ready for user input)
    $Result += "$Escape]633;B$Bel"

    $Global:__LynxState.Executing = $false
    $Global:__LynxState.LastHistoryId = if ($LastHistoryEntry) { $LastHistoryEntry.Id } else { -1 }

    return $Result
}

# Ensure PSReadLine is loaded if available
if (-not (Get-Module -Name 'PSReadLine')) {
    Import-Module PSReadLine -ErrorAction SilentlyContinue
}

# Hook PSConsoleHostReadLine
if (Get-Command -Name 'PSConsoleHostReadLine' -ErrorAction SilentlyContinue) {
    $Script:OriginalReadLine = $function:global:PSConsoleHostReadLine
} else {
    $Script:OriginalReadLine = $null
}

function global:PSConsoleHostReadLine {
    $Escape = [char]0x1b
    $Bel = [char]0x07

    try {
        if ($Script:OriginalReadLine) {
            $line = & $Script:OriginalReadLine
        } else {
            $line = [Microsoft.PowerShell.PSConsoleReadLine]::ReadLine($host.Runspace, $ExecutionContext)
        }

        if ($null -ne $line -and $line.Trim().Length -gt 0) {
            $Global:__LynxState.HasRunCommand = $true
            $Global:__LynxState.Executing = $true
            [Console]::Write("$Escape]633;E;$line$Bel")
            [Console]::Write("$Escape]633;C$Bel")
        } elseif ($null -ne $line) {
            [Console]::Write("$Escape]633;D$Bel")
        }
        return $line
    } catch [System.Management.Automation.PipelineStoppedException] {
        [Console]::Write("$Escape]633;D$Bel")
        throw $_
    } catch {
        throw $_
    }
}
