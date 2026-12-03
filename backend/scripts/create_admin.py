"""Create (or promote) the shop owner's admin account.

    ADMIN_EMAIL=owner@example.com ADMIN_PASSWORD='...' python -m scripts.create_admin

Without the variables it asks on the terminal. The password is never printed or stored in plain text.
"""

import asyncio
import getpass
import os
import sys

from sqlalchemy import select

from app import db
from app.models import User, now
from app.security import hash_password, password_problem


async def main() -> None:
    email = (os.environ.get("ADMIN_EMAIL") or await asyncio.to_thread(input, "Admin email: ")).strip().lower()
    name = os.environ.get("ADMIN_NAME", "Shop Admin")
    password = os.environ.get("ADMIN_PASSWORD") or getpass.getpass("Admin password: ")
    problem = password_problem(password, email)
    if problem or len(password) < 12:
        sys.exit(problem or "Use at least 12 characters for an admin password.")

    db.init_engine()
    assert db.SessionLocal is not None
    async with db.SessionLocal() as session:
        user = await session.scalar(select(User).where(User.email == email))
        hashed = await hash_password(password)
        if user is None:
            user = User(email=email, full_name=name, password_hash=hashed)
            session.add(user)
        user.role, user.is_verified, user.is_active = "ADMIN", True, True
        user.password_hash, user.password_changed_at = hashed, now()
        await session.commit()
    await db.dispose_engine()
    print(f"Admin ready: {email}")


if __name__ == "__main__":
    asyncio.run(main())
