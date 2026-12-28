"""
Shared column types, so every table agrees on them.

TIMESTAMPTZ: always store time WITH a timezone (in UTC). A timezone-less
timestamp is how "9 PM" silently becomes "9 PM in the wrong place".

pgvector note: the `vector` extension is enabled in the first migration, but the
Python Vector column type (package `pgvector`) is only added in Section 11,
when we actually store embeddings.
"""

from sqlalchemy import DateTime

TIMESTAMPTZ = DateTime(timezone=True)
