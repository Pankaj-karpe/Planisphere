"""
Import every model here. Alembic only "sees" tables whose classes have been
imported, so a model missing from this file would be missed by migrations.
"""

from app.models.agent_usage import AgentUsage
from app.models.catalog_entry import CatalogEntry
from app.models.concept import Concept
from app.models.edge import ConceptEdge
from app.models.equipment import Equipment
from app.models.meteor_shower import MeteorShower
from app.models.object import AstroObject, ObjectType
from app.models.observation_log import ObservationLog
from app.models.source import ConceptSource
from app.models.story import Story
from app.models.story_tag import StoryTag
from app.models.user import User
from app.models.user_concept_progress import UserConceptProgress

__all__ = [
    "AgentUsage",
    "AstroObject",
    "CatalogEntry",
    "Concept",
    "ConceptEdge",
    "ConceptSource",
    "Equipment",
    "MeteorShower",
    "ObjectType",
    "ObservationLog",
    "Story",
    "StoryTag",
    "User",
    "UserConceptProgress",
]
