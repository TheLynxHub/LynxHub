#!/usr/bin/env bash
# LynxHub Shell Integration for Bash
# Emits OSC 633 sequences for prompt, command execution, exit codes, and CWD tracking.

if [ -n "$LYNX_SHELL_INTEGRATION_LOADED" ]; then
    return 0 2>/dev/null || exit 0
fi
export LYNX_SHELL_INTEGRATION_LOADED=1

# Source original ~/.bashrc if it exists
if [ -f "$HOME/.bashrc" ]; then
    . "$HOME/.bashrc"
fi

__lynx_has_run_command=0
__lynx_in_command_execution=0

__lynx_prompt_command() {
    local last_status="$?"

    # If a command was executing, emit CommandFinished with exit code
    if [ "$__lynx_has_run_command" -eq 1 ]; then
        builtin printf '\e]633;D;%s\a' "$last_status"
        __lynx_has_run_command=0
    fi

    # Emit CWD
    builtin printf '\e]633;P;Cwd=%s\a' "$PWD"

    __lynx_in_command_execution=0
}

__lynx_preexec() {
    # Ignore commands inside prompt or internal lynx commands
    if [ "$__lynx_in_command_execution" -eq 1 ] || [ "$1" = "$PROMPT_COMMAND" ] || [[ "$1" =~ __lynx_ ]]; then
        return
    fi
    __lynx_in_command_execution=1
    __lynx_has_run_command=1

    local cmd="$1"
    builtin printf '\e]633;E;%s\a' "$cmd"
    builtin printf '\e]633;C\a'
}

# Hook PROMPT_COMMAND
if [ -n "$PROMPT_COMMAND" ]; then
    PROMPT_COMMAND="__lynx_prompt_command; $PROMPT_COMMAND"
else
    PROMPT_COMMAND="__lynx_prompt_command"
fi

# Wrap PS1 with OSC 633;A (PromptStart) and OSC 633;B (CommandStart)
__lynx_prompt_start="\[\e]633;A\a\]"
__lynx_command_start="\[\e]633;B\a\]"

if [ -z "$PS1" ]; then
    PS1="[\u@\h \W]\$ "
fi
PS1="${__lynx_prompt_start}${PS1}${__lynx_command_start}"

# Trap DEBUG for preexec command tracking
trap '__lynx_preexec "$BASH_COMMAND"' DEBUG
