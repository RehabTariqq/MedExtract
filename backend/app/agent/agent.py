import json

from starlette.concurrency import run_in_threadpool

from app.agent.tools import TOOL_DEFINITIONS, execute_tool
from app.core.config import GROQ_MODEL
from app.services.llm.groq_client import get_groq

SYSTEM_PROMPT = """You are MedExtract's assistant. You help users understand their medical reports
using the tools available to you. You must use tool results exactly as returned — never invent
numbers, dates, or values. If a tool returns no data, say so plainly. Never diagnose or recommend
treatment changes."""

MAX_TOOL_ROUNDS = 4


def _chat_completion(messages: list[dict], tools: list[dict] | None = None):
    kwargs: dict = {"model": GROQ_MODEL, "messages": messages}
    if tools:
        kwargs["tools"] = tools
    return get_groq().chat.completions.create(**kwargs)


def _assistant_tool_message(message) -> dict:
    return {
        "role": "assistant",
        "content": message.content or "",
        "tool_calls": [
            {
                "id": tc.id,
                "type": "function",
                "function": {
                    "name": tc.function.name,
                    "arguments": tc.function.arguments or "{}",
                },
            }
            for tc in (message.tool_calls or [])
        ],
    }


async def run_agent(user_message: str, history: list[dict] | None = None) -> dict:
    messages: list[dict] = [{"role": "system", "content": SYSTEM_PROMPT}]
    if history:
        messages.extend(history)
    messages.append({"role": "user", "content": user_message})

    for _ in range(MAX_TOOL_ROUNDS):
        response = await run_in_threadpool(_chat_completion, messages, TOOL_DEFINITIONS)
        message = response.choices[0].message

        if not message.tool_calls:
            return {"answer": message.content or ""}

        messages.append(_assistant_tool_message(message))
        for tool_call in message.tool_calls:
            try:
                args = json.loads(tool_call.function.arguments or "{}")
            except json.JSONDecodeError:
                args = {}
            try:
                result = await execute_tool(tool_call.function.name, args)
            except Exception as e:
                result = {"error": str(e)}
            messages.append({
                "role": "tool",
                "tool_call_id": tool_call.id,
                "content": json.dumps(result, default=str),
            })

    final_response = await run_in_threadpool(_chat_completion, messages, None)
    return {"answer": final_response.choices[0].message.content or ""}