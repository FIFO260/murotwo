"""Matching euro amounts the way the app prints them (Intl sk-SK): "−12,50 €", "1 234,50 €".

The app's formatter puts non-breaking spaces in thousands and before "€", and may use a real minus sign. The
scenarios are written with ordinary characters ("-12,50 €", "+5,00 €") so they stay readable; these keywords
compare both sides with spacing, the sign character and an explicit "+" normalised away.
"""

import re

__all__ = ["accessible_name_pattern", "should_match_money", "normalise_money"]

_SPACES = re.compile(r"[\s  ]+")


def normalise_money(text: str) -> str:
    text = _SPACES.sub(" ", text).replace("−", "-").strip()
    return re.sub(r"(?<![\d,])\+(?=\d)", "", text)


def _regex_char(char: str) -> str:
    if char == " ":
        return r"\s"
    if char == "-":
        return "[-−]"
    return re.escape(char)


def _regex(text: str) -> str:
    return "".join(_regex_char(char) for char in text)


def accessible_name_pattern(prefix: str, amount: str) -> str:
    """A Playwright /regex/ for an accessible name "<prefix> <amount>", tolerant of how the amount is spaced."""
    return f"/^{_regex(prefix)}\\s{_regex(normalise_money(amount))}$/"


def should_match_money(text: str, amount: str) -> None:
    """Fails unless `text` contains `amount` (both normalised)."""
    if normalise_money(amount) not in normalise_money(text):
        raise AssertionError(f"{normalise_money(amount)!r} not found in {normalise_money(text)!r}")
