from celery.schedules import crontab

SCHEDULE = {
    "daily-wonder": {"task": "stories.daily_wonder", "schedule": crontab(hour=5, minute=30)},
    "embed-new-stories": {"task": "stories.embed_content", "schedule": crontab(minute=15)},
}
