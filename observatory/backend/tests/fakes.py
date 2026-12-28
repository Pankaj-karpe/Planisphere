"""A fake OpenAI-compatible client, so tests never call a real API or spend quota."""

from types import SimpleNamespace


def usage(prompt: int = 10, completion: int = 5):
    return SimpleNamespace(prompt_tokens=prompt, completion_tokens=completion)


def chunk(content=None, tool_calls=None, finish=None, usage_obj=None):
    choices = []
    if content is not None or tool_calls is not None or finish is not None:
        delta = SimpleNamespace(content=content, tool_calls=tool_calls)
        choices = [SimpleNamespace(delta=delta, finish_reason=finish)]
    return SimpleNamespace(choices=choices, usage=usage_obj)


def tool_delta(index: int, call_id: str, name: str, arguments: str):
    fn = SimpleNamespace(name=name, arguments=arguments)
    return SimpleNamespace(index=index, id=call_id, function=fn)


def text_round(*pieces: str) -> list:
    return [*(chunk(content=p) for p in pieces), chunk(finish="stop"), chunk(usage_obj=usage())]


def tool_round(call_id: str, name: str, arguments: str = "{}") -> list:
    return [
        chunk(tool_calls=[tool_delta(0, call_id, name, arguments)]),
        chunk(finish="tool_calls"),
        chunk(usage_obj=usage()),
    ]


class FakeClient:
    """`rounds` is an iterable of chunk lists, one per model call."""

    def __init__(self, rounds) -> None:
        self._rounds = iter(rounds)
        self.calls: list[dict] = []
        self.chat = SimpleNamespace(completions=SimpleNamespace(create=self._create))

    async def _create(self, **kwargs):
        self.calls.append(kwargs)
        chunks = next(self._rounds)

        async def generate():
            for item in chunks:
                yield item

        return generate()

    async def close(self) -> None:
        return None
