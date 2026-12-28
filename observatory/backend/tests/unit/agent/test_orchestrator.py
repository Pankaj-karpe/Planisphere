import itertools
from types import SimpleNamespace

from app.agent.orchestrator import run_agent
from app.agent.tools.base import ToolContext
from tests.fakes import FakeClient, text_round, tool_round

CTX = ToolContext(session_factory=None, cache=None, location=None)  # type: ignore[arg-type]


async def _collect(client, recorded=None):
    async def recorder(tin: int, tout: int) -> None:
        if recorded is not None:
            recorded.append((tin, tout))

    events = []
    async for event in run_agent(
        client=client,
        model="test-model",
        max_tokens=100,
        ctx=CTX,
        messages=[{"role": "user", "content": "hi"}],
        usage_recorder=recorder,
    ):
        events.append(event)
    return events


async def test_plain_answer():
    recorded: list = []
    events = await _collect(FakeClient([text_round("Hel", "lo")]), recorded)
    assert [e.name for e in events] == ["text", "text", "done"]
    assert recorded == [(10, 5)]


async def test_tool_round_trip_feeds_the_error_back_to_the_model():
    client = FakeClient([tool_round("call_1", "get_sky"), text_round("Please set your location.")])
    events = await _collect(client)
    assert [e.name for e in events] == ["tool_start", "tool_end", "text", "done"]
    assert events[1].data["ok"] is False
    last = client.calls[1]["messages"][-1]
    assert last["role"] == "tool" and last["tool_call_id"] == "call_1"


async def test_garbage_tool_arguments_are_rejected():
    client = FakeClient([tool_round("call_1", "get_sky", "{not json"), text_round("ok")])
    events = await _collect(client)
    assert [e.name for e in events] == ["text", "done"]
    assert "Invalid tool arguments" in client.calls[1]["messages"][-1]["content"]


async def test_endless_tool_loop_is_stopped():
    rounds = (tool_round(f"call_{i}", "get_sky") for i in itertools.count())
    events = await _collect(FakeClient(rounds))
    assert events[-1].name == "error"
    assert events[-1].data["code"] == "too_many_steps"


async def test_api_failure_becomes_a_generic_error():
    async def boom(**kwargs):
        raise RuntimeError("secret internal detail sk-xxxx")

    client = SimpleNamespace(chat=SimpleNamespace(completions=SimpleNamespace(create=boom)))
    events = await _collect(client)
    assert events[-1].name == "error"
    assert "secret" not in str(events[-1].data)
