#!/usr/bin/env python3
"""Fail-closed source guard for the shared Quick Check keyboard focus return."""
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "assets/js/quiz-widget.js"
HANDLER = "retryEl.onclick = () => {"
END = "} else if (attempts) reveal(false);"
EXPECTED = re.compile(
    r"\brender\s*\(\s*\)\s*;\s*"
    r"(?:\/\/[^\r\n]*(?:\r?\n)\s*)*"
    r"questionEl\.tabIndex\s*=\s*-1\s*;\s*"
    r"questionEl\.focus\s*\(\s*\{\s*preventScroll\s*:\s*true\s*\}\s*\)\s*;"
)
LOCATOR = re.compile(
    r"const\s+questionEl\s*=\s*document\.querySelector\s*\(\s*"
    r"ids\.question\s*\|\|\s*['\"]#quizQuestion['\"]\s*\)"
)

def issues(text: str) -> list[str]:
    problems: list[str] = []
    if len(LOCATOR.findall(text)) != 1:
        problems.append("original_quiz_question_locator")
    if text.count(HANDLER) != 1 or text.count(END) != 1:
        problems.append("single_retry_handler")
        return problems
    handler = text.split(HANDLER, 1)[1].split(END, 1)[0]
    if not re.search(r"\bif\s*\(\s*finished\s*\)\s*\{", handler):
        problems.append("successful_next_question_branch")
    if handler.count("render();") != 1:
        problems.append("single_completed_branch_render")
    if not EXPECTED.search(handler):
        problems.append("focus_immediately_after_new_question_render")
    if handler.count("questionEl.focus(") != 1:
        problems.append("single_question_focus")
    return problems

def main() -> None:
    text = SOURCE.read_text(encoding="utf-8")
    bad = issues(text)
    if bad:
        raise SystemExit(f"Quiz keyboard focus regression: {bad}")
    changes = {
        "missing_focus": ("questionEl.focus({preventScroll: true});", ""),
        "wrong_focus_target": ("questionEl.focus({preventScroll: true});", "optionsEl.focus({preventScroll: true});"),
        "missing_programmatic_tabindex": ("questionEl.tabIndex = -1;", ""),
        "tabindex_becomes_tab_stop": ("questionEl.tabIndex = -1;", "questionEl.tabIndex = 0;"),
        "focus_before_render": (
            "render();\n        // The Next button becomes hidden during render; return keyboard focus to the new question.\n        questionEl.tabIndex = -1;\n        questionEl.focus({preventScroll: true});",
            "questionEl.tabIndex = -1;\n        questionEl.focus({preventScroll: true});\n        render();"
        ),
        "scroll_jumps_on_focus": ("questionEl.focus({preventScroll: true});", "questionEl.focus();"),
        "wrong_branch": ("} else if (attempts) reveal(false);", "} else if (attempts) { questionEl.focus({preventScroll: true}); reveal(false); }")
    }
    missed = []
    for name, (before, after) in changes.items():
        if text.count(before) != 1:
            raise SystemExit(f"Cannot construct mutation {name}: original fragment count {text.count(before)}")
        variant = text.replace(before, after, 1)
        if not issues(variant):
            missed.append(name)
    if missed:
        raise SystemExit(f"Focus mutation guard failed: {missed}")
    print(f"QUIZ_KEYBOARD_FOCUS_GATE_PASS source 1/1, mutations {len(changes)}/{len(changes)} detected")

if __name__ == "__main__":
    main()
