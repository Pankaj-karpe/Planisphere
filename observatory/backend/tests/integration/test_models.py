import pytest
from sqlalchemy import delete, func, select
from sqlalchemy.exc import IntegrityError

from app.models import AstroObject, CatalogEntry, MeteorShower, ObjectType, User


def make_object(**overrides) -> AstroObject:
    values = {
        "slug": "test-object",
        "name": "Orion Nebula",
        "object_type": ObjectType.DEEP_SKY.value,
        "ra_deg": 83.82,
        "dec_deg": -5.39,
        "magnitude": 4.0,
        "constellation": "Ori",
    }
    values.update(overrides)
    return AstroObject(**values)


async def test_insert_and_read_object(db_session):
    obj = make_object()
    db_session.add(obj)
    await db_session.flush()

    assert obj.id is not None
    assert obj.created_at is not None  # filled in by the database
    assert obj.attributes == {}


async def test_deleting_object_cascades_to_catalog_entries(db_session):
    obj = make_object()
    db_session.add(obj)
    await db_session.flush()
    db_session.add_all(
        [
            CatalogEntry(object_id=obj.id, catalog="TEST", designation="1"),
            CatalogEntry(object_id=obj.id, catalog="TEST", designation="2"),
        ]
    )
    await db_session.flush()

    await db_session.execute(delete(AstroObject).where(AstroObject.id == obj.id))
    count = await db_session.scalar(
        select(func.count()).select_from(CatalogEntry).where(CatalogEntry.object_id == obj.id)
    )
    assert count == 0


@pytest.mark.parametrize(
    "overrides",
    [
        {"dec_deg": 91.0},
        {"ra_deg": 360.0},
        {"dec_deg": None},  # RA without Dec
        {"slug": "Bad Slug!"},
        {"object_type": "banana"},
        {"magnitude": float("nan")},
        {"size_major_arcmin": -1.0},
    ],
)
async def test_object_constraints_reject_bad_data(db_session, overrides):
    db_session.add(make_object(**overrides))
    with pytest.raises(IntegrityError):
        await db_session.flush()


async def test_duplicate_catalog_designation_rejected(db_session):
    first, second = make_object(), make_object(slug="test-other", name="Other")
    db_session.add_all([first, second])
    await db_session.flush()
    db_session.add_all(
        [
            CatalogEntry(object_id=first.id, catalog="TEST", designation="1"),
            CatalogEntry(object_id=second.id, catalog="TEST", designation="1"),
        ]
    )
    with pytest.raises(IntegrityError):
        await db_session.flush()


async def test_user_email_must_be_lowercase(db_session):
    db_session.add(User(email="Someone@Example.com", password_hash="x"))
    with pytest.raises(IntegrityError):
        await db_session.flush()


async def test_user_defaults(db_session):
    user = User(email="someone@example.com", password_hash="x")
    db_session.add(user)
    await db_session.flush()
    assert user.role == "user"
    assert user.is_active is True
    assert user.id is not None


async def test_meteor_shower_month_out_of_range_rejected(db_session):
    db_session.add(
        MeteorShower(
            slug="bad",
            name="Bad",
            start_month=13,
            start_day=1,
            peak_month=1,
            peak_day=1,
            end_month=1,
            end_day=2,
            radiant_ra_deg=10.0,
            radiant_dec_deg=10.0,
        )
    )
    with pytest.raises(IntegrityError):
        await db_session.flush()
