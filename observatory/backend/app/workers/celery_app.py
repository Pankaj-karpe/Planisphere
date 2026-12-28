"""
Celery app. JSON only: Celery's pickle serializer would let anyone who can write to Redis
run code on the worker, so it is switched off.
"""

from celery import Celery

from app.config import get_settings
from app.workers.schedules import SCHEDULE

_settings = get_settings()

celery_app = Celery("observatory", broker=_settings.redis_url.get_secret_value())
celery_app.conf.update(
    task_serializer="json",
    accept_content=["json"],
    result_serializer="json",
    task_ignore_result=True,
    timezone="UTC",
    enable_utc=True,
    broker_connection_retry_on_startup=True,
    worker_max_tasks_per_child=50,
    task_acks_late=True,
    beat_schedule=SCHEDULE,
    include=["app.workers.tasks.daily_wonder", "app.workers.tasks.embed_content"],
)
