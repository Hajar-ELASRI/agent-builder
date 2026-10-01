"""Basic text measurement tool."""

import re

from langchain.tools import tool


@tool
def text_statistics(text: str) -> dict[str, int]:
    """Count characters, words, sentences, and lines in a text."""
    return {
        "characters": len(text),
        "words": len(re.findall(r"\b[\w'-]+\b", text, flags=re.UNICODE)),
        "sentences": len(re.findall(r"[^.!?\s][^.!?]*[.!?](?:\s|$)", text.strip())),
        "lines": len(text.splitlines()) if text else 0,
    }

