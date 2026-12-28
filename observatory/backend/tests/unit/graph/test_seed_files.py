import pytest

from scripts.seed_graph import (
    EdgeSeed,
    load_edges,
    load_nodes,
    load_sources,
    read_content,
    unsafe_markdown,
    validate,
)


def test_real_seed_files_are_valid():
    validate(load_nodes(), load_edges(), load_sources())


def test_graph_has_about_forty_nodes():
    assert 35 <= len(load_nodes()) <= 60


def test_every_content_file_is_safe_and_parses():
    for node in load_nodes():
        read_content(node)  # raises on unsafe or malformed pages


def test_validation_catches_a_prerequisite_loop():
    nodes, sources = load_nodes(), load_sources()
    loop = [
        EdgeSeed("gravity", "binary-systems", "requires"),
        EdgeSeed("binary-systems", "gravity", "requires"),
    ]
    with pytest.raises(ValueError):
        validate(nodes, loop, sources)


def test_validation_catches_unknown_concepts_and_types():
    nodes, sources = load_nodes(), load_sources()
    with pytest.raises(ValueError):
        validate(nodes, [EdgeSeed("gravity", "nope", "requires")], sources)
    with pytest.raises(ValueError):
        validate(nodes, [EdgeSeed("gravity", "binary-systems", "likes")], sources)


@pytest.mark.parametrize(
    "text",
    ["<script>alert(1)</script>", "<IMG src=x onerror=1>", "[x](javascript:alert(1))"],
)
def test_unsafe_markdown_is_detected(text):
    assert unsafe_markdown(text)


def test_plain_markdown_is_fine():
    assert not unsafe_markdown("## Title\n\nA star at 5 < 6 magnitudes is *dim*.")
