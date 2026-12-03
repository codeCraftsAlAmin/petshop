import uuid

from sqlalchemy.ext.asyncio import AsyncSession

from app.models import AuditLog


def record(
    db: AsyncSession,
    actor_id: uuid.UUID | None,
    action: str,
    entity_type: str,
    entity_id: object,
    meta: dict | None = None,
    ip: str | None = None,
) -> None:
    """Adds an audit row to the current transaction, so it commits or rolls back with the change."""
    db.add(
        AuditLog(actor_id=actor_id, action=action, entity_type=entity_type, entity_id=str(entity_id), meta=meta, ip=ip)
    )
