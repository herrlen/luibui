"""SEC-8: the way back after a payment never leads to another site."""

import pytest

from luibui_api.routes.guthaben import lokaler_pfad


@pytest.mark.parametrize(
    "boese",
    [
        "//evil.example",
        "/\t/evil.example",
        "/\n/evil.example",
        "/\r/evil.example",
        "/ /evil.example",
        "/\\evil.example",
        "/\x0b/x",
        "/ /x",
        "https://evil.example",
        "evil.example",
        "",
    ],
)
def test_foreign_or_ambiguous_targets_become_the_start_page(boese: str) -> None:
    assert lokaler_pfad(boese) == "/"


@pytest.mark.parametrize("gut", ["/", "/guthaben", "/projekte/abc?x=1#y", "/a/%2F%2Fevil"])
def test_own_paths_stay(gut: str) -> None:
    assert lokaler_pfad(gut) == gut
