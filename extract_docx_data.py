from __future__ import annotations

import json
import re
from pathlib import Path

from docx import Document


SOURCE = Path("/Users/tsudatakuya/Downloads/金融生成AIベーシック.docx")
OUT = Path("questions-data.js")

HEADING_RE = re.compile(r"^(\d+)\s*[-ー−]\s*(\d+)\s*(.*)")
CHOICE_RE = re.compile(r"^([123１２３])[\)）]")
ANSWER_RE = re.compile(r"正解(?:\s*は)?[　\s）)]*([123１２３１-３])")
CHAPTERS = {
    "1": "生成AIの基本",
    "2": "生成AIを理解する",
    "3": "生成AIを理解するII",
    "4": "生成AIを活用する",
}


def clean(text: str) -> str:
    text = text.replace("\u3000", " ")
    text = re.sub(r"\s+", " ", text)
    return text.strip()


def normalize_digit(value: str | None) -> str:
    if not value:
        return ""
    return value.translate(str.maketrans("１２３", "123"))


def first_sentence(text: str, limit: int = 90) -> str:
    text = clean(text)
    if len(text) <= limit:
        return text
    cut = re.search(r"[。.!?]", text[: limit + 20])
    if cut:
        return text[: cut.end()]
    return text[:limit] + "..."


def parse_segment(lines: list[str]) -> dict:
    prompt_parts: list[str] = []
    choices: list[dict] = []
    explanation_parts: list[str] = []
    links: list[str] = []
    answer = ""
    state = "prompt"

    for raw in lines:
        line = clean(raw)
        if not line:
            continue
        if line.startswith("http"):
            links.append(line)
            state = "explanation"
            continue
        if "解答" in line or "解説" in line:
            state = "explanation"
            continue

        answer_match = ANSWER_RE.search(line)
        if answer_match:
            answer = normalize_digit(answer_match.group(1))
            state = "done"
            continue

        choice_match = CHOICE_RE.match(line)
        if choice_match and state in {"prompt", "choices"}:
            state = "choices"
            choices.append(
                {
                    "number": normalize_digit(choice_match.group(1)),
                    "text": clean(CHOICE_RE.sub("", line, count=1)),
                }
            )
            continue

        if state == "prompt":
            prompt_parts.append(line)
        elif state in {"explanation", "done"}:
            explanation_parts.append(line)

    prompt = clean(" ".join(prompt_parts))
    prompt = re.sub(r"^[《＜<][問間][^》＞>]*[》＞>]\s*", "", prompt)

    if not answer:
        wants_wrong = "不適切" in prompt
        wants_right = "適切" in prompt and not wants_wrong
        for line in explanation_parts:
            match = re.match(r"^([123１２３])[\)）]\s*(不?適切)である", line)
            if match and ((wants_wrong and match.group(2) == "不適切") or (wants_right and match.group(2) == "適切")):
                answer = normalize_digit(match.group(1))
                break

    return {
        "prompt": prompt,
        "choices": choices,
        "answer": answer,
        "explanation": explanation_parts,
        "links": links,
        "summary": first_sentence(" ".join(explanation_parts), 110),
    }


def main() -> None:
    document = Document(str(SOURCE))
    paragraphs = [p.text for p in document.paragraphs]

    all_headings: list[tuple[int, str, str, str]] = []
    seen: set[str] = set()
    primary_headings: list[tuple[int, str, str, str]] = []

    for index, paragraph in enumerate(paragraphs):
        text = clean(paragraph)
        match = HEADING_RE.match(text)
        if index <= 150 or not match:
            continue
        chapter, number, title_tail = match.groups()
        key = f"{chapter}-{number}"
        title = clean(f"{key} {title_tail}")
        all_headings.append((index, key, chapter, title))
        if key not in seen:
            seen.add(key)
            primary_headings.append((index, key, chapter, title))

    all_start_indexes = sorted(index for index, _, _, _ in all_headings)
    questions = []

    for index, key, chapter, title in primary_headings:
        next_indexes = [candidate for candidate in all_start_indexes if candidate > index]
        end = next_indexes[0] if next_indexes else len(paragraphs)
        parsed = parse_segment(paragraphs[index + 1 : end])
        if not parsed["prompt"] or not parsed["choices"]:
            continue
        questions.append(
            {
                "id": key,
                "chapter": chapter,
                "chapterTitle": CHAPTERS.get(chapter, f"第{chapter}章"),
                "title": title,
                **parsed,
            }
        )

    payload = {
        "source": SOURCE.name,
        "generatedFrom": str(SOURCE),
        "count": len(questions),
        "questions": questions,
    }

    OUT.write_text(
        "window.STUDY_DATA = "
        + json.dumps(payload, ensure_ascii=False, indent=2)
        + ";\n",
        encoding="utf-8",
    )
    print(f"Wrote {len(questions)} questions to {OUT}")


if __name__ == "__main__":
    main()
