from app.services.stories.dedupe import is_near_duplicate, normalize_url, url_hash


def test_url_variants_hash_the_same():
    a = url_hash("https://www.nasa.gov/news/webb/?utm=1#top")
    assert a == url_hash("http://WWW.nasa.gov/news/webb")
    assert a != url_hash("https://www.nasa.gov/news/other")
    assert normalize_url("https://x.org/a/") == "x.org/a"


def test_near_duplicate_titles():
    seen = ["Webb finds early galaxy cluster"]
    assert is_near_duplicate("Webb finds early galaxy cluster!", seen)
    assert not is_near_duplicate("Hubble studies a nearby nebula", seen)
    assert not is_near_duplicate("", seen)
