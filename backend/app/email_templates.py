"""Branded HTML emails (with a plain-text twin). Inline styles only: mail apps ignore <style> blocks."""

from html import escape

AUBERGINE = "#2d1236"
CYAN = "#2ad1d8"
CREAM = "#f6ecdc"


def _wrap(shop: str, title: str, inner: str, footer: str) -> str:
    shop_e = escape(shop)
    return f"""<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{escape(title)}</title></head>
<body style="margin:0;padding:0;background:{CREAM};">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:{CREAM};padding:28px 12px;">
<tr><td align="center">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:520px;background:#ffffff;border-radius:20px;overflow:hidden;font-family:Arial,Helvetica,sans-serif;color:#2b2030;">
<tr><td style="background:{AUBERGINE};padding:22px 28px;">
<span style="font-size:24px;font-weight:800;color:#ffffff;letter-spacing:.3px;">Pet<span style="color:{CYAN};">Mart</span></span>
</td></tr>
<tr><td style="padding:30px 28px 8px 28px;">
{inner}
</td></tr>
<tr><td style="padding:8px 28px 28px 28px;">
<p style="margin:18px 0 0 0;padding-top:16px;border-top:1px solid #eee3d2;font-size:12px;line-height:18px;color:#7a6a80;">{footer}</p>
</td></tr>
</table>
<p style="margin:14px 0 0 0;font-size:12px;color:#7a6a80;font-family:Arial,Helvetica,sans-serif;">{shop_e} · Sylhet, Bangladesh</p>
</td></tr></table></body></html>"""


def otp_email(shop: str, name: str, code: str, minutes: int) -> tuple[str, str]:
    text = (
        f"Hi {name},\n\nYour verification code is {code}. It expires in {minutes} minutes.\n"
        "If you didn't ask for this, you can ignore this email.\n"
    )
    digits = "".join(
        f'<td style="padding:0 3px;"><div style="width:42px;height:54px;line-height:54px;text-align:center;'
        f"background:{CREAM};border-radius:12px;font-size:28px;font-weight:800;color:{AUBERGINE};\">{escape(d)}</div></td>"
        for d in code
    )
    inner = f"""<h1 style="margin:0 0 10px 0;font-size:22px;color:{AUBERGINE};">Verify your email</h1>
<p style="margin:0 0 20px 0;font-size:15px;line-height:23px;">Hi {escape(name)}, use this code to finish signing up. It expires in <strong>{minutes} minutes</strong>.</p>
<table role="presentation" cellspacing="0" cellpadding="0" align="center" style="margin:0 auto 6px auto;"><tr>{digits}</tr></table>"""
    footer = "If you didn't ask for this, you can safely ignore this email. Never share this code with anyone."
    return text, _wrap(shop, "Your verification code", inner, footer)


def reset_email(shop: str, name: str, link: str, minutes: int) -> tuple[str, str]:
    text = (
        f"Hi {name},\n\nUse this link to choose a new password (valid for {minutes} minutes):\n{link}\n\n"
        "If you didn't ask for this, you can ignore this email.\n"
    )
    link_e = escape(link, quote=True)
    inner = f"""<h1 style="margin:0 0 10px 0;font-size:22px;color:{AUBERGINE};">Reset your password</h1>
<p style="margin:0 0 22px 0;font-size:15px;line-height:23px;">Hi {escape(name)}, tap the button to choose a new password. The link works for <strong>{minutes} minutes</strong> and only once.</p>
<table role="presentation" cellspacing="0" cellpadding="0" style="margin:0 0 18px 0;"><tr><td style="background:{AUBERGINE};border-radius:999px;">
<a href="{link_e}" style="display:inline-block;padding:14px 30px;font-size:15px;font-weight:700;color:#ffffff;text-decoration:none;">Choose a new password</a>
</td></tr></table>
<p style="margin:0;font-size:12px;line-height:18px;color:#7a6a80;word-break:break-all;">Button not working? Paste this link into your browser:<br>{escape(link)}</p>"""
    footer = "If you didn't ask for this, you can safely ignore this email. Your password won't change."
    return text, _wrap(shop, "Reset your password", inner, footer)
