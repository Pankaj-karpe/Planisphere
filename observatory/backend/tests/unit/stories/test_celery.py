from app.workers.celery_app import celery_app


def test_json_only_serialization():
    assert celery_app.conf.task_serializer == "json"
    assert list(celery_app.conf.accept_content) == ["json"]


def test_schedule_points_at_registered_names():
    import app.workers.tasks.daily_wonder  # noqa: F401
    import app.workers.tasks.embed_content  # noqa: F401

    names = {e["task"] for e in celery_app.conf.beat_schedule.values()}
    assert names == {"stories.daily_wonder", "stories.embed_content"}
    assert names <= set(celery_app.tasks)
