"""お問い合わせ（ログインなしで送れる）。

送り先（INQUIRY_TO）へメールし、管理画面の「通知」にも残す。通知は宛先のユーザーを持たない行
（user_id が NULL）として保存し、管理者だけが /admin/notifications で読む。メールが届かない環境
（SMTP 未設定・送信失敗）でも、問い合わせ自体は管理画面で読める。
"""
from datetime import datetime, timezone

from fastapi import APIRouter
from pydantic import BaseModel, EmailStr, Field, field_validator

from app.core import email as mailer
from app.core.config import settings
from app.core.dependencies import DBSession
from app.models.enums import NotificationChannel, NotificationType
from app.models.tournament import Notification
from app.schemas.common import Response

router = APIRouter(prefix="/inquiries", tags=["お問い合わせ"])

INQUIRY_SUBTYPE = "inquiry"


class InquiryCreate(BaseModel):
    email: EmailStr
    subject: str = Field(..., max_length=120)
    body: str = Field(..., max_length=4000)

    @field_validator("subject")
    @classmethod
    def _one_line(cls, v: str) -> str:
        # 件名はメールのヘッダに入る。改行を残さず 1 行にする
        v = " ".join(v.split())
        if not v:
            raise ValueError("件名を入力してください")
        return v

    @field_validator("body")
    @classmethod
    def _not_blank(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("お問い合わせ内容を入力してください")
        return v


@router.post("", response_model=Response[dict], status_code=201)
async def create_inquiry(data: InquiryCreate, db: DBSession):
    sent = await mailer.send_email(
        settings.INQUIRY_TO,
        f"[お問い合わせ] {data.subject}",
        f"AXELIA のお問い合わせフォームから届きました。\n\n"
        f"メールアドレス: {data.email}\n件名: {data.subject}\n\n{data.body}\n",
        reply_to=data.email,
    )
    db.add(Notification(
        user_id=None, type=NotificationType.GENERAL, channel=NotificationChannel.EMAIL,
        title=data.subject, body=data.body, is_read=False,
        extra_data={"subtype": INQUIRY_SUBTYPE, "email": data.email, "mail_sent": sent},
        created_at=datetime.now(timezone.utc),
    ))
    await db.flush()
    return Response(data={"received": True}, meta=None)
