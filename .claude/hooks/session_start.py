#!/usr/bin/env python3
"""Runs when a session starts and after a conversation is summarized.

Gives Claude the "## Unfinished" list of the project's vault note. Prints nothing when nothing is unfinished.
"""
import json
import os
import re
import sys

# the owner's private notes: on a computer without them, the script does nothing
VAULT = os.environ.get("SESSION_VAULT") or os.path.expanduser("~/Documents/Obsidian/Engineering")
NOTE = os.path.join(VAULT, "Projects/CJCRSG-Presenter.md")
MAX = 6000


def unfinished(text):
    found = re.search(r"^## Unfinished[ \t]*\n(.*?)(?=^## |\Z)", text, re.M | re.S)
    if not found:
        return ""
    body = re.sub(r"<!--.*?-->", "", found.group(1), flags=re.S).strip()
    return body if re.search(r"^\s*[-*] |^### ", body, re.M) else ""


def main():
    data = json.loads(sys.stdin.read() or "{}")
    if data.get("agent_id") or not os.path.isdir(VAULT):
        return
    try:
        with open(NOTE, encoding="utf-8") as file:
            body = unfinished(file.read())
    except OSError as error:
        print(f"The unfinished work list could not be read ({error}). Tell the user.")
        return
    if not body:
        return
    if len(body) > MAX:
        body = body[:MAX] + f"\n(cut here: read the rest in {NOTE})"
    print(f"Unfinished work from earlier sessions, from {NOTE}:\n\n{body}\n")
    if data.get("source") == "compact":
        print(
            "- This conversation was just summarized. Go on with the work you were doing; do not start another item.\n"
            "- The summary can miss things: trust this list for the owner's decisions and what failed, and check the"
            " branch and files. If the list is behind on your work, update it now."
        )
        return
    print(
        '- If the user says "continue" or similar, pick this up. If there is more than one item, ask which.\n'
        "- If the user asks for something else, do that, and say in one line at the end of your first answer what is"
        " still unfinished.\n"
        "- If the request is already about one of these items, just do it.\n"
        "- Check the state of the branch and files before relying on an item: it may be out of date."
    )


if __name__ == "__main__":
    try:
        main()
    except Exception as error:  # never get in the way of a session
        print(f"session_start.py failed: {error}", file=sys.stderr)
