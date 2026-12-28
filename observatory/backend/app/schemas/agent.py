"""
What the browser may send to the assistant.

The client can only send plain user/assistant TEXT. It can never send a
"system" message or a tool result, so it can't impersonate our rules or fake
sky data.
"""

from typing import Literal, Self

from pydantic import Field, model_validator

from app.schemas.common import RequestModel

MAX_MESSAGES = 20
MAX_MESSAGE_CHARS = 2000
MAX_TOTAL_CHARS = 12_000


class ChatMessage(RequestModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=MAX_MESSAGE_CHARS)


class ChatLocation(RequestModel):
    lat: float = Field(ge=-90, le=90, allow_inf_nan=False)
    lon: float = Field(ge=-180, le=180, allow_inf_nan=False)


class ChatRequest(RequestModel):
    messages: list[ChatMessage] = Field(min_length=1, max_length=MAX_MESSAGES)
    location: ChatLocation | None = None

    @model_validator(mode="after")
    def _shape(self) -> Self:
        if self.messages[0].role != "user" or self.messages[-1].role != "user":
            raise ValueError("The conversation must start and end with a user message.")
        if sum(len(m.content) for m in self.messages) > MAX_TOTAL_CHARS:
            raise ValueError("Conversation is too long.")
        return self
