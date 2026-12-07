"""Sends email through SMTP. Without SMTP (development and tests) messages go to the log."""

import logging
from email.message import EmailMessage

import aiosmtplib

from app.config import get_settings

log = logging.getLogger("petshop.mail")
outbox: list[dict] = []  # test and development inspection only


async def send_email(to: str, subject: str, body: str, html: str | None = None) -> None:
    settings = get_settings()
    if not settings.smtp_host:
        outbox.append({"to": to, "subject": subject, "body": body})
        del outbox[:-50]
        log.info("EMAIL (no SMTP configured) to=%s subject=%s\n%s", to, subject, body)
        return
    message = EmailMessage()
    message["From"] = settings.smtp_from
    message["To"] = to
    message["Subject"] = subject
    message.set_content(body)
    if html:
        message.add_alternative(html, subtype="html")
    await aiosmtplib.send(
        message,
        hostname=settings.smtp_host,
        port=settings.smtp_port,
        username=settings.smtp_user or None,
        password=settings.smtp_password or None,
        start_tls=settings.smtp_port != 465,
        use_tls=settings.smtp_port == 465,
        timeout=15,
    )
