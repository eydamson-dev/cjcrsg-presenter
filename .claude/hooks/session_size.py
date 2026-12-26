#!/usr/bin/env python3
"""Runs briefly after each step: reminds Claude once when the conversation passes 200,000 tokens.

It reminds again at every further 50,000, and starts over when the conversation gets small again.
"""
import json
import os
import re
import sys
import time

# the owner's private notes: on a computer without them, the script does nothing
VAULT = os.environ.get("SESSION_VAULT") or os.path.expanduser("~/Documents/Obsidian/Engineering")
NOTE = os.path.join(VAULT, "Projects/CJCRSG-Presenter.md")
LIMIT = int(os.environ.get("SESSION_LIMIT") or 200_000)
AGAIN = 50_000
STATE = os.environ.get("SESSION_STATE") or os.path.expanduser("~/.cache/claude-session-size")


def size_in(lines):
    """Tokens of the last request, 0 right after the conversation was summarized, None when not found."""
    for line in reversed(lines):
        if b'"compact_boundary"' not in line and b'"usage"' not in line:
            continue
        try:
            entry = json.loads(line)
        except ValueError:
            continue
        if entry.get("subtype") == "compact_boundary":
            return 0
        if entry.get("type") != "assistant" or entry.get("isSidechain"):
            continue
        usage = (entry.get("message") or {}).get("usage") or {}
        total = sum(
            usage.get(key) or 0
            for key in ("input_tokens", "cache_creation_input_tokens", "cache_read_input_tokens", "output_tokens")
        )
        if total:
            return total
    return None


def conversation_size(path):
    """Reads only the end of the file, which can be over 100 MB."""
    total = os.path.getsize(path)
    for part in (512 * 1024, 8 * 1024 * 1024, 64 * 1024 * 1024):
        with open(path, "rb") as file:
            file.seek(max(0, total - part))
            lines = file.read().split(b"\n")
        size = size_in(lines if part >= total else lines[1:])
        if size is not None or part >= total:
            return size or 0
    return 0


def forget_old():
    for name in os.listdir(STATE):
        path = os.path.join(STATE, name)
        if time.time() - os.path.getmtime(path) > 14 * 86400:
            os.remove(path)


def main():
    data = json.load(sys.stdin)
    path = data.get("transcript_path")
    if data.get("agent_id") or not path or not os.path.exists(path) or not os.path.isdir(VAULT):
        return
    size = conversation_size(path)
    mark = os.path.join(STATE, re.sub(r"[^\w-]", "", data.get("session_id") or "unknown"))
    if size < LIMIT:
        if os.path.exists(mark):
            os.remove(mark)
        return
    level = (size - LIMIT) // AGAIN + 1
    try:
        with open(mark) as file:
            if int(file.read() or 0) >= level:
                return
    except (OSError, ValueError):
        pass
    os.makedirs(STATE, exist_ok=True)
    forget_old()
    with open(mark, "w") as file:
        file.write(str(level))
    text = (
        f"This conversation is now about {size // 1000},000 tokens (limit {LIMIT // 1000},000). Finish the step you are on."
        " If only a little work is left, finish it here. Otherwise update the \"## Unfinished\" list in"
        f" {NOTE}. Then, if the user is here: tell them the conversation is getting long, and offer to continue in a new"
        " session (with start_session where you have it; else ask them to open one and say \"continue\")."
        " If the user is away and asked you to finish the job: commit your work, start the next session yourself with"
        " start_session, as \"Sessions and unfinished work\" in AGENTS.md says, and stop here. Without start_session, or if"
        " the start is refused, keep working."
    )
    print(json.dumps({"hookSpecificOutput": {"hookEventName": data["hook_event_name"], "additionalContext": text}}))


if __name__ == "__main__":
    try:
        main()
    except Exception as error:  # never get in the way of a session
        print(f"session_size.py failed: {error}", file=sys.stderr)
