"""Lexical retrieval over the bundled policy corpus.

A deterministic TF-IDF scorer with tag expansion — no embedding service and no
model call. Every excerpt returned is copied verbatim from a corpus section, so
the verifier can always trace a citation back to real text.
"""

from __future__ import annotations

import math
import re
from typing import Any

from app.corpus import case_type_meta
from app.engine.extraction import LEXICON

STOPWORDS = set(LEXICON["stopwords"])
SYNONYMS: dict[str, list[str]] = LEXICON["synonyms"]


def stem(word: str) -> str:
    if len(word) > 5 and word.endswith("ies"):
        return word[:-3] + "y"
    if len(word) > 5 and word.endswith("ing"):
        return word[:-3]
    if len(word) > 4 and word.endswith("ed"):
        return word[:-2]
    if len(word) > 4 and word.endswith("es"):
        return word[:-2]
    if len(word) > 3 and word.endswith("s"):
        return word[:-1]
    return word


def tokenize(text: str) -> list[str]:
    words = re.sub(r"[^a-z0-9%]+", " ", text.lower()).split()
    return [stem(w) for w in words if len(w) > 2 and w not in STOPWORDS]


def expand(items: list[str]) -> list[str]:
    out = set(items)
    for token in items:
        for synonym in SYNONYMS.get(token, []):
            out.update(tokenize(synonym))
    return list(out)


def query_for_case(case: dict[str, Any]) -> dict[str, str]:
    meta = case_type_meta().get(case.get("type", ""), {})
    facts = case.get("declaredFacts") or {}
    fact_text = " ".join(f'{key.replace("_", " ")} {value}' for key, value in facts.items())
    doc_text = " ".join(
        f'{doc.get("name", "")} {(doc.get("text") or "")[:900]}' for doc in (case.get("documents") or [])
    )
    return {
        "title": f'{case.get("title", "")} {meta.get("label", case.get("type", ""))} {case.get("description", "")}',
        "body": " ".join(
            [tag.get("label", "") for tag in (case.get("tags") or [])]
            + [doc.get("name", "") for doc in (case.get("documents") or [])]
            + [fact_text]
        ),
        "facts": doc_text,
    }


def retrieve_policies(case: dict[str, Any], policies: list[dict[str, Any]], limit: int = 6) -> list[dict[str, Any]]:
    sections = []
    for policy in policies:
        for section in policy.get("sections", []):
            corpus_text = " ".join(
                [
                    policy.get("title", ""),
                    policy.get("summary", ""),
                    section.get("heading", ""),
                    section.get("text", ""),
                    " ".join(section.get("tags") or []),
                ]
            )
            sections.append((policy, section, expand(tokenize(corpus_text))))
    if not sections:
        return []

    document_frequency: dict[str, int] = {}
    for _, _, doc_tokens in sections:
        for token in set(doc_tokens):
            document_frequency[token] = document_frequency.get(token, 0) + 1

    def idf(term: str) -> float:
        return math.log((len(sections) + 1) / (document_frequency.get(term, 0) + 0.5)) + 1

    query = query_for_case(case)
    weights: dict[str, float] = {}
    for token in expand(tokenize(query["title"])):
        weights[token] = max(weights.get(token, 0), 3)
    for token in expand(tokenize(query["body"])):
        weights[token] = max(weights.get(token, 0), 2)
    for token in expand(tokenize(query["facts"])):
        weights[token] = max(weights.get(token, 0), 0.7)

    scored = []
    for policy, section, doc_tokens in sections:
        counts: dict[str, int] = {}
        for token in doc_tokens:
            counts[token] = counts.get(token, 0) + 1
        score = 0.0
        matched: set[str] = set()
        for term, weight in weights.items():
            tf = counts.get(term)
            if not tf:
                continue
            score += weight * idf(term) * (1 + math.log(tf))
            matched.add(term)
        tag_tokens = {t for tag in section.get("tags") or [] for t in tokenize(tag)}
        score += len([t for t in weights if t in tag_tokens]) * 0.8
        scored.append(
            {
                "policyCode": policy["code"],
                "policyTitle": policy["title"],
                "sectionId": section["id"],
                "sectionTitle": section["heading"],
                "excerpt": section["text"],
                "score": score,
                "matchedTerms": list(matched)[:6],
            }
        )

    scored.sort(key=lambda hit: hit["score"], reverse=True)
    top = [hit for hit in scored if hit["score"] > 0][:limit]
    if not top:
        return []
    best = top[0]["score"]
    for hit in top:
        # Calibrated display score; explicitly a lexical relevance indicator.
        hit["score"] = round(0.56 + 0.42 * math.sqrt(hit["score"] / best), 2)
    return top
