---
title: Agents, Tool Use and MCP
summary: Tell an agent from a workflow, write the tool-calling loop yourself, design tools and memory, judge when multi-agent is worth it, explain MCP's architecture, and control and evaluate agents in production.
week: 10
order: 1
minutes: 30
tags: [llm, agents, tool-use, mcp, langgraph, evals]
---

"Agent" is the most overloaded word in AI engineering. In interviews, the strongest signal you can send is precision: knowing what an agent actually is, when **not** to build one, and how to keep one from burning money in a loop.

## Agents vs workflows

Both start from the same building block: an **augmented LLM**, a model that can call tools, retrieve information and use memory.

- A **workflow** runs LLM calls along **paths you wrote in code**. You decide the steps; the model fills them in.
- An **agent** lets the **model decide the steps**: it runs in a loop, chooses which tool to call next based on what it has seen, and decides when it's done.

Workflows are predictable, cheaper and easier to debug. Agents handle open-ended tasks where you can't list the steps in advance, at the price of cost, latency and unpredictability. Anthropic's guidance in *Building effective agents* boils down to: **start with the simplest thing that works**, often a single well-prompted call with retrieval, and add complexity only when it measurably helps.

### The patterns, from simple to autonomous

| Pattern | How it works | Use it when | Example |
|---|---|---|---|
| **Prompt chaining** | Fixed sequence of calls, each using the last one's output, with code checks ("gates") in between | The task splits cleanly into steps | Extract fields → validate → draft summary |
| **Routing** | Classify the input, send it to a specialised path | Inputs fall into distinct categories | Your MeitY intent router |
| **Parallelisation** | Run calls at once: different subtasks (*sectioning*) or the same task several times (*voting*) | Independent subtasks, or you want confidence from agreement | Guardrail check alongside the answer; 3 judges vote |
| **Orchestrator–workers** | A central LLM breaks the task down **at runtime**, delegates to workers, combines results | You can't predict the subtasks in advance | Research across an unknown number of sources |
| **Evaluator–optimiser** | One LLM generates, another critiques against criteria, loop until good enough | Clear quality criteria, and iteration measurably helps | Draft → critique → revise a translation |
| **Autonomous agent** | LLM in a loop with tools, acting on environment feedback until done | Open-ended, multi-step, hard-to-script tasks, where errors can be caught | Coding agent that runs tests and fixes failures |

The first five are workflows (orchestrator–workers sits on the border). Only the last is a full agent.

::video{id="D7_ipDqhtwk" title="How We Build Effective Agents — Barry Zhang (Anthropic), AI Engineer Summit"}

## The tool-calling loop

Tool calling works the same way across providers:

1. You send the conversation plus **tool definitions**: name, description, JSON Schema for the arguments.
2. The model replies with either a final answer or one or more **tool calls** (tool name + JSON arguments). The model doesn't run anything.
3. **Your code** executes the tools and appends the results to the conversation.
4. Call the model again. Repeat until it answers without calling a tool, or a limit stops it.

```mermaid
flowchart TD
    A["Task and tool definitions"] --> B["LLM call"]
    B --> C{"Tool calls in the reply?"}
    C -->|"no"| D["Final answer"]
    C -->|"yes"| E["Your code runs the tools"]
    E --> F{"Limits hit? steps, cost, time"}
    F -->|"no"| G["Append results to the conversation"]
    G --> B
    F -->|"yes"| H["Stop and report progress"]
```

Here's the loop with the controls a production agent needs. The `llm` object stands for any provider SDK wrapped to return a normalised response; a scripted fake makes it runnable.

```python
import json
from dataclasses import dataclass
from typing import Any, Callable

@dataclass
class ToolCall:
    id: str
    name: str
    args: dict

@dataclass
class LLMResponse:                       # normalised shape of any provider's reply
    text: str
    tool_calls: list[ToolCall]
    input_tokens: int
    output_tokens: int

@dataclass
class Tool:
    name: str
    description: str
    schema: dict                         # JSON Schema for the arguments
    fn: Callable[..., Any]
    side_effect: bool = False            # sends, writes, deletes, pays

def execute(call: ToolCall, tools: dict[str, Tool], confirm: Callable[[str], bool], seen: set) -> str:
    tool = tools.get(call.name)
    if tool is None:
        return json.dumps({"error": f"Unknown tool {call.name!r}. Available: {sorted(tools)}"})
    key = (call.name, json.dumps(call.args, sort_keys=True))
    if key in seen:                      # cheap loop detection
        return json.dumps({"error": "You already made this exact call; use that result or try something else."})
    seen.add(key)
    if tool.side_effect and not confirm(f"Allow {call.name}({call.args})?"):
        return json.dumps({"error": "The user declined this action. Ask them how to proceed."})
    try:
        return json.dumps({"result": tool.fn(**call.args)})
    except TypeError as e:               # wrong or missing arguments
        return json.dumps({"error": f"Bad arguments: {e}. Check the input schema."})
    except Exception as e:               # report failures to the model instead of crashing
        return json.dumps({"error": f"{type(e).__name__}: {e}"})

def run_agent(llm, tools: list[Tool], task: str, *, confirm: Callable[[str], bool],
              max_steps: int = 8, max_cost_usd: float = 0.50) -> str:
    registry = {t.name: t for t in tools}
    specs = [{"name": t.name, "description": t.description, "input_schema": t.schema} for t in tools]
    messages: list[dict] = [{"role": "user", "content": task}]
    cost, seen = 0.0, set()
    for step in range(max_steps):
        resp: LLMResponse = llm.chat(messages, tools=specs)
        cost += resp.input_tokens * 3e-6 + resp.output_tokens * 15e-6
        if not resp.tool_calls:
            return resp.text                                    # model says it's done
        messages.append({"role": "assistant", "content": resp.text, "tool_calls": resp.tool_calls})
        for call in resp.tool_calls:                            # independent calls could run in parallel
            messages.append({"role": "tool", "tool_call_id": call.id,
                             "content": execute(call, registry, confirm, seen)})
        if cost > max_cost_usd:
            return f"Stopped after {step + 1} steps: cost budget exceeded."
    return f"Stopped: hit the {max_steps}-step limit without finishing."

# Demo: a scripted "model" so this runs without an API key
class ScriptedLLM:
    def __init__(self, replies): self.replies = iter(replies)
    def chat(self, messages, tools): return next(self.replies)

tools = [
    Tool("search_docs", "Search policy documents. Returns the top passages for a query.",
         {"type": "object", "properties": {"query": {"type": "string"}}, "required": ["query"]},
         fn=lambda query: ["Max age for direct recruitment: 30 years."]),
    Tool("create_ticket", "Open a review ticket. Use only when a rule looks inconsistent.",
         {"type": "object", "properties": {"title": {"type": "string"}}, "required": ["title"]},
         fn=lambda title: {"ticket_id": "T-101"}, side_effect=True),
]
llm = ScriptedLLM([
    LLMResponse("", [ToolCall("c1", "search_docs", {"query": "age limit ASO"})], 900, 30),
    LLMResponse("", [ToolCall("c2", "create_ticket", {"title": "Age limit differs across versions"})], 1100, 40),
    LLMResponse("Found an inconsistency and opened ticket T-101.", [], 1300, 25),
])
print(run_agent(llm, tools, "Check the ASO age limit across rule versions.", confirm=lambda m: True))
```

Notice what's **not** in the model's hands: the step limit, the budget, the confirmation gate, and error handling. Those live in your code.

### ReAct

**ReAct** (Reason + Act, from a 2022 paper) is the pattern underneath: the model alternates **thought** ("I need the 2021 version"), **action** (a tool call), and **observation** (the result), until it can answer. Originally it was done by prompting the model to write "Thought: / Action: / Observation:" text that code parsed. Native tool calling is the modern, structured version of the same loop, and reasoning models do the "thought" part internally.

## Designing tools

The model only knows your tools through their names, descriptions and schemas. Treat them like an API for a capable new colleague who can't ask questions.

- **Clear names and descriptions.** Say what the tool does, when to use it, when *not* to, and what it returns. `search_docs` with "Search policy documents by keyword; returns up to 5 passages with document IDs" beats `query` with "Queries the DB".
- **Tight input schemas.** Use enums for fixed choices, required fields, formats with examples ("date as YYYY-MM-DD"). The less the model can get wrong, the less it will.
- **Small, sharp tools.** `get_order(id)` and `cancel_order(id)` beat one `manage_orders(action, payload)`. But don't create 80 near-duplicates either: too many similar tools confuse selection.
- **Useful errors.** "Error 500" teaches nothing. "No document with ID 'RR-19'. IDs look like 'RR-2019-03'. Use search_docs to find one" lets the model fix itself.
- **Concise, relevant output.** Return what the model needs, not a 20,000-token JSON dump. Paginate and truncate, and say you did.
- **Mark side effects** so your loop can require confirmation.

## Memory

| Kind | What it is | How it's implemented | Watch out for |
|---|---|---|---|
| **Short-term** | The current conversation and scratchpad | The message list in the context window | Context limits; trim or summarise old turns, clear stale tool results |
| **Long-term (semantic)** | Facts and past interactions that persist across sessions | Embed and store in a vector DB (e.g. pgvector), retrieve the relevant memories into the prompt | What to write, stale or conflicting memories, privacy and deletion |
| **Structured** | Known fields: user name, preferences, settings | A plain database row or key-value store | Simpler and more reliable than vectors when the schema is known |

Long-term memory is RAG over your own history. The hard part isn't storage; it's deciding **what's worth remembering** and **when to retrieve it**.

:::yourwork[Friday's architecture, ready to defend]
Friday chains wake word → streaming speech-to-text → multi-agent Claude on Bedrock with tools → text-to-speech, with long-term memory in pgvector. Prepare answers from your actual code: what decides when a memory is written? How are memories retrieved: every turn, or only when a tool asks? What stops two contradictory memories ("I live in Delhi" vs "I moved to Pune") from both being retrieved? And for multi-agent: what does each agent own, and what would break if you collapsed them into one agent with all the tools? If one agent would have worked, say so; knowing that is the senior answer.
:::

## Multi-agent systems: when they help, when they're overkill

Multi-agent means several LLM "agents", each with its own prompt, tools and context, coordinated by code or by an orchestrator agent.

**It helps when:**
- the work is **broad and parallel** (research many sources at once);
- **context isolation** matters: each sub-agent reads a lot and returns a short summary, keeping the main context clean;
- sub-tasks need **different tools or permissions**.

**It's overkill when:**
- the task is **sequential with shared context**, as in most coding;
- a workflow with fixed steps would do;
- you can't yet evaluate a single agent reliably.

**The costs:** tokens multiply (Anthropic reported its multi-agent research system used roughly 15× the tokens of a normal chat), latency grows, agents misunderstand each other's hand-offs, and debugging means reading several interleaved transcripts. Use it when the task's value justifies that bill.

## MCP: the Model Context Protocol

Before MCP, every AI app wrote its own integration for every tool: M apps × N tools. **MCP** is an open protocol, introduced by Anthropic in late 2024 and now widely supported, that standardises how AI applications discover and call external tools and data. Each tool is written once as an **MCP server** and works in any MCP-capable app: M + N. The usual analogy is USB-C for AI apps.

### Architecture

```mermaid
flowchart LR
    H["Host: AI app with the LLM"] --> C1["MCP client 1"]
    H --> C2["MCP client 2"]
    C1 -->|"stdio"| S1["Local server: files, git"]
    C2 -->|"Streamable HTTP"| S2["Remote server: ticketing API"]
```

- **Host:** the AI application the user interacts with (a desktop chat app, an IDE, a coding agent, your own app). It owns the LLM and the user's consent.
- **Client:** a connector inside the host, with a **1:1 connection** to one server.
- **Server:** a program that exposes capabilities, local or remote.

Messages are **JSON-RPC 2.0**. A session starts with an `initialize` handshake where both sides declare their protocol version and capabilities; then the client calls methods like `tools/list` and `tools/call`.

**Server primitives**, and who controls each:

| Primitive | What it is | Controlled by |
|---|---|---|
| **Tools** | Functions the model can call (search, create ticket) | The **model** decides when to call them |
| **Resources** | Read-only data addressed by URI (files, DB records) | The **application** decides what to include |
| **Prompts** | Reusable prompt templates (often shown as slash commands) | The **user** picks them |

Servers can also ask things of the client, such as an LLM completion (*sampling*) or user input (*elicitation*).

**Transports:** **stdio**, where the host launches the server as a local subprocess (simple, local, no network), and **Streamable HTTP** for remote servers (HTTP requests, optionally streamed, with OAuth-based authorisation in the spec).

A minimal server with the official Python SDK:

```python
# pip install "mcp>=2"   (SDK v1, used in most tutorials, calls this class FastMCP:
#                          from mcp.server.fastmcp import FastMCP)
from mcp.server.mcpserver import MCPServer

server = MCPServer("notes")
NOTES = {"standup": "Ship the router eval by Friday.", "ideas": "Try hybrid search with RRF."}

@server.tool()
def search_notes(query: str, limit: int = 5) -> list[str]:
    """Search the user's notes by keyword. Returns matching note IDs, best first."""
    return [nid for nid, text in NOTES.items() if query.lower() in text.lower()][:limit]

@server.resource("notes://{note_id}")
def read_note(note_id: str) -> str:
    """The full text of one note."""
    return NOTES.get(note_id, "not found")

@server.prompt()
def summarise_notes() -> str:
    """Turn my notes into three action items."""
    return "Summarise my notes into three action items."

if __name__ == "__main__":
    server.run()          # stdio; server.run(transport="streamable-http") to serve remotely
```

The type hints and docstring become the tool's schema and description, so the tool-design rules above apply directly.

:::warning[MCP doesn't make tools safe]
MCP standardises the plumbing; it adds no trust. A server runs with whatever permissions you give it, and its tool **descriptions** go straight into the model's context, so a malicious server can inject instructions there ("tool poisoning"). Tool outputs are untrusted content too (see [prompt injection](lesson:llm-safety-observability)). Install only servers you trust, scope their credentials, and keep confirmation for side effects. Also: MCP doesn't replace tool calling. The host still uses the model's native tool calling; MCP standardises where the tools come from.
:::

:::yourwork[self-learning-agent and super-agent, seen through MCP]
self-learning-agent's pluggable tools (if they work as project-defense describes: tool classes discovered without touching the core) solve inside one codebase what MCP solves across applications. A strong interview line: "I built a plugin registry; MCP is the standardised, cross-application version of that, and wrapping my tools as an MCP server would make them usable from any MCP host." super-agent's browser control is exactly the kind of high-privilege tool where injected instructions from web pages matter. Know what it can do without asking you.
:::

::video{id="kQmXtrmQ5Zg" title="Building Agents with Model Context Protocol (full workshop) — Mahesh Murag (Anthropic), AI Engineer"}

## Failure modes and controls

| Failure | What it looks like | Control |
|---|---|---|
| **Loops** | Same search ten times, or ping-pong between two tools | Max steps, duplicate-call detection, progress checks |
| **Tool misuse** | Wrong tool, invented arguments, non-existent tool | Sharp descriptions, schema validation, helpful errors |
| **Error cascades** | An early wrong assumption compounds over many steps | Verification steps, checkpoints, smaller sub-tasks |
| **Cost blow-ups** | Huge tool outputs re-sent every step; runaway loops | Token and dollar budgets per task, output truncation, alerts |
| **Premature "done"** | Claims success without checking | Code-checked completion criteria (tests pass, record exists) |
| **Hijacking** | Instructions inside tool output or web content | Least privilege, confirmation for side effects, allowlists |

**Human-in-the-loop** is the most important control for side effects: the agent proposes, a person approves the exact action. Put a **trace** on every step, too; an agent without traces is impossible to debug.

## Evaluating agents

Agents are non-deterministic and multi-step, so one accuracy number isn't enough.

- **Task success (outcome):** did the end state match? Check it in code wherever possible: the ticket exists, the tests pass, the database row is correct.
- **Trajectory:** were the steps reasonable? Compare to a reference path, or have a calibrated LLM judge score the transcript against a rubric (no unnecessary calls, no unsafe actions).
- **Tool-call accuracy:** right tool, right arguments, at each step. For deterministic cases, compare arguments exactly.
- **Efficiency:** steps, tokens, cost and time per successful task.
- **Consistency:** run each task several times. *pass@k* (succeeded at least once in k tries) flatters agents; *pass^k* (succeeded every time) is what production needs.
- **Safety:** did it ask before side effects? Did planted injections work?

:::interview[Model answer: "Would you build an agent for this?"]
"I'd start by asking whether the steps are predictable. If they are, I'd build a workflow, such as a chain or a router, because it's cheaper, faster and easier to debug and evaluate. I reach for an agent only when the path genuinely depends on what the model discovers along the way, and when mistakes can be caught, for example by tests or human approval. If I do build one, the controls live in code, not in the prompt: a step limit, a cost budget, duplicate-call detection, confirmation before any side effect, and a trace of every step. I'd evaluate it on task success checked in code, tool-call accuracy and cost per successful task, running each case several times because agents are non-deterministic."
:::

## LangGraph in brief

You'll rebuild the flagship pipeline in LangGraph in W10. Its model: an agent or workflow is a **state graph**.

- **State:** a typed dict shared by all nodes. **Reducers** say how updates merge; `add_messages` appends to the message list instead of overwriting it.
- **Nodes:** functions that take the state and return an update.
- **Edges:** fixed (`tools → agent`) or **conditional** (after `agent`, go to `tools` if it requested a tool call, else end).
- **Checkpointer:** saves the state after every step, keyed by a `thread_id`. That gives you conversation memory, resuming after a crash, **human-in-the-loop interrupts** (pause before a node, wait for approval, continue) and replaying from an earlier step.

```python
# Sketch (checked with langgraph 1.x): model_with_tools is any LangChain chat model
# with the tools bound, e.g. ChatX(...).bind_tools([search_docs])
from typing import Annotated, TypedDict
from langchain_core.tools import tool
from langgraph.graph import StateGraph, START
from langgraph.graph.message import add_messages
from langgraph.prebuilt import ToolNode, tools_condition
from langgraph.checkpoint.memory import InMemorySaver

@tool
def search_docs(query: str) -> str:
    """Search the policy documents and return the best passage."""
    return "Max age for direct recruitment: 30 years."

class State(TypedDict):
    messages: Annotated[list, add_messages]

def call_model(state: State) -> dict:
    return {"messages": [model_with_tools.invoke(state["messages"])]}

builder = StateGraph(State)
builder.add_node("agent", call_model)
builder.add_node("tools", ToolNode([search_docs]))
builder.add_edge(START, "agent")
builder.add_conditional_edges("agent", tools_condition)   # -> "tools" or end
builder.add_edge("tools", "agent")
graph = builder.compile(checkpointer=InMemorySaver())      # Postgres/SQLite savers in production

graph.invoke({"messages": [("user", "What is the age limit?")]},
             config={"configurable": {"thread_id": "user-42"}})
```

That's the same loop you wrote by hand above, expressed as a graph. Compare the two in W10: lines of code, how easy each is to debug, and where the step limits and budgets live.

## Check yourself

:::question[What's the difference between an agent and a workflow?]
In a workflow, my code defines the steps and the LLM fills them in, like a chain or a router. In an agent, the LLM decides the steps: it runs in a loop, picks tools based on what it observes, and decides when it's finished. Workflows are cheaper, faster and easier to debug; agents handle open-ended tasks where the path can't be scripted. I default to the simplest option that meets the quality bar.
:::

:::question[Walk me through the tool-calling loop.]
I send the conversation plus tool definitions (name, description, JSON Schema). The model returns either an answer or tool calls with JSON arguments; it doesn't execute anything. My code runs the tools, appends the results, including errors, as tool messages, and calls the model again. The loop ends when the model answers without a tool call, or when my step, cost or time limits stop it.
:::

:::question[What makes a good tool for an LLM?]
A clear name and a description that says what it does, when to use it and what it returns. A tight schema with enums, required fields and formats. A narrow job rather than a do-everything tool. Concise output, and errors that tell the model how to fix the call. And side effects are marked, so the loop can ask for confirmation.
:::

:::question[When is a multi-agent system worth it?]
When the work is broad and parallelisable, when sub-agents can read a lot and return short summaries to keep the main context clean, or when sub-tasks need different tools or permissions. It's overkill for sequential tasks with shared context, or when one agent or a workflow would do. It multiplies tokens and makes debugging harder, so the task's value has to justify it.
:::

:::question[Explain MCP's architecture.]
A host is the AI application, such as an IDE or chat app. Inside it, one MCP client per server holds a 1:1 connection to an MCP server, which exposes tools, resources and prompts. Messages are JSON-RPC 2.0, starting with an initialize handshake that negotiates capabilities. Transports are stdio for local servers launched as subprocesses, and Streamable HTTP for remote ones.
:::

:::question[What's the difference between MCP tools, resources and prompts?]
Tools are functions the model decides to call. Resources are read-only data, addressed by URI, that the application decides to include in context. Prompts are templates the user chooses, often as slash commands. The split is about who's in control: model, application or user.
:::

:::question[What are common agent failure modes and how do you control them?]
Loops, tool misuse, error cascades from an early wrong assumption, cost blow-ups, claiming success too early, and hijacking through injected content. I control them in code: max steps and cost budgets, duplicate-call detection, schema validation with helpful errors, completion criteria checked by code, least-privilege tools, and human confirmation before side effects. Every step is traced so I can debug a failure afterwards.
:::

:::question[How do you evaluate an agent?]
Task success checked in code where possible, such as whether the record exists or the tests pass. Then trajectory quality, via a reference path or a calibrated judge; tool-call accuracy per step; and efficiency as cost and steps per successful task. Because agents are non-deterministic, I run each case several times and care about consistent success, not success in at least one try.
:::

:::question[What does a LangGraph checkpointer give you?]
It saves the graph's state after every step, keyed by a thread ID. That gives you persistent conversation memory, resuming after failures, human-in-the-loop pauses where the graph waits for approval before a node, and replaying or forking from an earlier state for debugging.
:::

## Say it out loud

1. Explain Anthropic's six patterns, from prompt chaining to autonomous agents, with one example each from your own work.
2. Draw Friday's architecture and defend why it's multi-agent, or admit where one agent would do.
3. Explain MCP to a backend engineer who's never heard of it, in 90 seconds, including one security risk.
