
from datetime import datetime, timezone

from fastapi import Depends, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from .config import settings
from .database import Base, engine, get_db
from .models import Conversation, Message, Document
from .schemas import (
    ChatRequest,
    ChatResponse,
    ConversationDetail,
    ConversationOut,
)
from .ai import generate_reply
from .documents import router as documents_router


# Create database tables, including Documents.
Base.metadata.create_all(bind=engine)


app = FastAPI(
    title=settings.app_name,
    version="1.1.0",
    description="Aura personal assistant API with document management",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[settings.frontend_origin],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Register document management routes.
app.include_router(documents_router)


@app.get("/")
def root():
    return {"name": settings.app_name, "docs": "/docs"}


@app.get(f"{settings.api_prefix}/health")
def health(db: Session = Depends(get_db)):
    try:
        db.execute(select(1))
        database = "connected"
    except Exception:
        database = "unavailable"

    return {
        "status": "ok",
        "database": database,
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }


@app.get(
    f"{settings.api_prefix}/conversations",
    response_model=list[ConversationOut],
)
def list_conversations(db: Session = Depends(get_db)):
    return db.scalars(
        select(Conversation).order_by(Conversation.updated_at.desc())
    ).all()


@app.post(
    f"{settings.api_prefix}/conversations",
    response_model=ConversationOut,
)
def create_conversation(db: Session = Depends(get_db)):
    item = Conversation()
    db.add(item)
    db.commit()
    db.refresh(item)
    return item


@app.get(
    f"{settings.api_prefix}/conversations/{{conversation_id}}",
    response_model=ConversationDetail,
)
def get_conversation(
    conversation_id: int,
    db: Session = Depends(get_db),
):
    item = db.scalar(
        select(Conversation)
        .options(selectinload(Conversation.messages))
        .where(Conversation.id == conversation_id)
    )

    if not item:
        raise HTTPException(
            status_code=404,
            detail="Conversation not found",
        )

    return item


@app.delete(f"{settings.api_prefix}/conversations/{{conversation_id}}")
def delete_conversation(
    conversation_id: int,
    db: Session = Depends(get_db),
):
    item = db.get(Conversation, conversation_id)

    if not item:
        raise HTTPException(
            status_code=404,
            detail="Conversation not found",
        )

    db.delete(item)
    db.commit()

    return {"deleted": True}


@app.patch(
    f"{settings.api_prefix}/conversations/{{conversation_id}}",
    response_model=ConversationOut,
)
def rename_conversation(
    conversation_id: int,
    title: str,
    db: Session = Depends(get_db),
):
    item = db.get(Conversation, conversation_id)

    if not item:
        raise HTTPException(
            status_code=404,
            detail="Conversation not found",
        )

    item.title = title.strip()[:160] or "New conversation"
    db.commit()
    db.refresh(item)

    return item


@app.post(
    f"{settings.api_prefix}/conversations/{{conversation_id}}/chat",
    response_model=ChatResponse,
)
def chat(
    conversation_id: int,
    payload: ChatRequest,
    db: Session = Depends(get_db),
):
    item = db.scalar(
        select(Conversation)
        .options(selectinload(Conversation.messages))
        .where(Conversation.id == conversation_id)
    )

    if not item:
        raise HTTPException(
            status_code=404,
            detail="Conversation not found",
        )

    history = [
        {"role": message.role, "content": message.content}
        for message in item.messages
    ]

    user_msg = Message(
        conversation_id=item.id,
        role="user",
        content=payload.message,
    )

    db.add(user_msg)

    try:
        reply = generate_reply(history, payload.message)
    except Exception as exc:
        db.rollback()
        raise HTTPException(
            status_code=502,
            detail=str(exc)[:500],
        )

    db.add(
        Message(
            conversation_id=item.id,
            role="assistant",
            content=reply,
        )
    )

    if item.title == "New conversation":
        item.title = payload.message[:55] + (
            "…" if len(payload.message) > 55 else ""
        )

    item.updated_at = datetime.now(timezone.utc)

    db.commit()

    return ChatResponse(
        conversation_id=item.id,
        reply=reply,
    )
