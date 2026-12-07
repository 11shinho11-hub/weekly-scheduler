#!/usr/bin/env python3
"""피클 미니앱 index.html -> 공개 배포용 standalone index.html 로 변환한다.

개인정보(DEFAULT_*)를 모두 비우고 PWA 메타태그/서비스워커 등록을 넣는다.
사용법: python3 build_standalone.py
"""
import pathlib
import re

ROOT = pathlib.Path(__file__).resolve().parent
SRC = ROOT.parent / "mini-apps" / "weekly-scheduler" / "index.html"
DST = ROOT / "index.html"

PRIVACY_DEFAULTS = {
    "DEFAULT_TOP": 'const DEFAULT_TOP = "";',
    "DEFAULT_BOTTOM": 'const DEFAULT_BOTTOM = "";',
    "DEFAULT_DAYS": "const DEFAULT_DAYS = {};",
    "DEFAULT_MONTHLY": "const DEFAULT_MONTHLY = [];",
    "DEFAULT_SUBS": "const DEFAULT_SUBS = [];",
    "DEFAULT_EVENTS": "const DEFAULT_EVENTS = [];",
}

PWA_HEAD = """<title>주간스케줄</title>
<meta name="robots" content="noindex, nofollow">
<meta name="theme-color" content="#FFFFFF">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="default">
<meta name="apple-mobile-web-app-title" content="주간스케줄">
<meta name="mobile-web-app-capable" content="yes">
<link rel="manifest" href="manifest.json">
<link rel="apple-touch-icon" href="icon-180.png">
<link rel="icon" type="image/svg+xml" href="icon.svg">"""

SW_SCRIPT = """<script>
if ("serviceWorker" in navigator) {
  window.addEventListener("load", function () {
    navigator.serviceWorker.register("sw.js").catch(function () {});
  });
}
</script>
</body>"""


def blank_const(text: str, name: str, replacement: str) -> str:
    """`const NAME = ...;` 선언문 전체를 replacement로 바꾼다.

    문자열 안의 괄호·세미콜론은 건너뛰며 괄호 깊이를 추적해 문장 끝(`;`)을 찾는다.
    """
    marker = f"const {name} ="
    start = text.index(marker)
    line_start = text.rfind("\n", 0, start) + 1
    indent = text[line_start:start]

    depth = 0
    quote = None
    i = start
    end = -1
    while i < len(text):
        ch = text[i]
        if quote:
            if ch == "\\":
                i += 2
                continue
            if ch == quote:
                quote = None
        elif ch in "\"'`":
            quote = ch
        elif ch in "[{(":
            depth += 1
        elif ch in "]})":
            depth -= 1
        elif ch == ";" and depth <= 0:
            end = i + 1
            break
        i += 1
    assert end != -1, name
    return text[:line_start] + indent + replacement + text[end:]


def main() -> None:
    src = SRC.read_text(encoding="utf-8")

    for name, repl in PRIVACY_DEFAULTS.items():
        src = blank_const(src, name, repl)

    # PWA head tags (기존 타이틀 줄을 통째로 교체)
    assert "<title>주간스케줄</title>" in src
    src = src.replace("<title>주간스케줄</title>", PWA_HEAD, 1)

    # Service worker registration before </body>
    assert src.count("</body>") == 1
    src = src.replace("</body>", SW_SCRIPT, 1)

    DST.write_text(src, encoding="utf-8")
    print(f"built {DST} ({len(src)} chars)")


if __name__ == "__main__":
    main()
