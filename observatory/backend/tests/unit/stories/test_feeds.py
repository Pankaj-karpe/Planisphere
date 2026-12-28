from datetime import UTC, datetime

import pytest

from app.services.stories.arxiv_client import ARXIV
from app.services.stories.feeds import FEEDS, FeedError, clean_text, parse_feed

NOW = datetime(2026, 12, 24, tzinfo=UTC)
NASA = FEEDS[0]

RSS = (
    '<?xml version="1.0"?><rss version="2.0"><channel>'
    "<item>"
    "<title><![CDATA[Webb sees <b>early</b> galaxy]]></title>"
    "<link>https://www.nasa.gov/news/webb</link>"
    "<description><![CDATA[<p>Hello &amp; welcome</p>]]></description>"
    "<pubDate>Mon, 21 Dec 2026 10:00:00 GMT</pubDate>"
    "</item>"
    "<item>"
    "<title>Evil</title>"
    "<link>https://evil.example/x</link>"
    "<description>x</description>"
    "</item>"
    "<item>"
    "<title>Plain http</title>"
    "<link>http://www.nasa.gov/news/http</link>"
    "<description>y</description>"
    "</item>"
    "</channel></rss>"
)


ATOM = """<?xml version="1.0"?><feed xmlns="http://www.w3.org/2005/Atom">
<entry><id>http://arxiv.org/abs/2612.00001v1</id><title>A  pulsar
 paper</title><summary>We study pulsars.</summary><published>2026-12-20T00:00:00Z</published>
<link href="http://arxiv.org/abs/2612.00001v1" rel="alternate"/></entry></feed>"""


def test_rss_is_parsed_and_cleaned():
    items = parse_feed(RSS, NASA, NOW)
    assert [i.title for i in items] == ["Webb sees early galaxy", "Plain http"]
    assert items[0].text == "Hello & welcome"
    assert items[0].url == "https://www.nasa.gov/news/webb"


def test_foreign_links_are_dropped_and_http_is_upgraded():
    items = parse_feed(RSS, NASA, NOW)
    assert all(i.url.startswith("https://www.nasa.gov") for i in items)


def test_atom_from_arxiv():
    (item,) = parse_feed(ATOM, ARXIV, NOW)
    assert item.url == "https://arxiv.org/abs/2612.00001v1"
    assert item.title == "A pulsar paper"
    assert item.published.year == 2026


def test_entity_bomb_is_refused():
    bomb = '<?xml version="1.0"?><!DOCTYPE x [<!ENTITY a "aaaa"><!ENTITY b "&a;&a;&a;&a;">]><rss><channel>&b;</channel></rss>'  # noqa: E501
    with pytest.raises(FeedError):
        parse_feed(bomb, NASA, NOW)


def test_garbage_is_refused():
    with pytest.raises(FeedError):
        parse_feed("not xml at all", NASA, NOW)


def test_clean_text_removes_tags_and_control_characters():
    assert clean_text("<script>x</script>a\x00b &lt;i&gt;", 50) == "x a b <i>"
    assert len(clean_text("a" * 5000, 100)) == 100
