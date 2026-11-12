#!/usr/bin/env zsh
# LynxHub Shell Integration for Zsh
# Emits OSC 633 sequences for prompt, command execution, exit codes, and CWD tracking.

if [[ -n "$LYNX_SHELL_INTEGRATION_LOADED" ]]; then
    return 0
fi
export LYNX_SHELL_INTEGRATION_LOADED=1

autoload -Uz add-zsh-hook

__lynx_has_run_command=0

__lynx_precmd() {
    local last_status="$?"
    if [[ "$__lynx_has_run_command" -eq 1 ]]; then
        builtin printf '\e]633;D;%s\a' "$last_status"
        __lynx_has_run_command=0
    fi
    builtin printf '\e]633;P;Cwd=%s\a' "$PWD"
}

__lynx_preexec() {
    __lynx_has_run_command=1
    builtin printf '\e]633;E;%s\a' "$1"
    builtin printf '\e]633;C\a'
}

add-zsh-hook precmd __lynx_precmd
add-zsh-hook preexec __lynx_preexec

if [[ -z "$PS1" ]]; then
    PS1="%n@%m %1~ %# "
fi
PS1="%{\e]633;A\a%}${PS1}%{\e]633;B\a%}"
