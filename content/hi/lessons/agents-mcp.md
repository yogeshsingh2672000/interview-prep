---
title: Agents, Tool Use और MCP
summary: Agent और workflow में फ़र्क करें, tool-calling loop ख़ुद लिखें, tools और memory design करें, परखें कि multi-agent कब फ़ायदेमंद है, MCP का architecture समझाएँ, और production में agents को control और evaluate करें।
week: 10
order: 1
minutes: 30
tags: [llm, agents, tool-use, mcp, langgraph, evals]
source_hash: a0ec8939d541
---

AI engineering में "agent" सबसे ज़्यादा घिसा हुआ शब्द है। Interviews में आप जो सबसे मज़बूत signal भेज सकते हैं, वो है precision: यह जानना कि agent असल में क्या है, कब इसे **नहीं** बनाना चाहिए, और इसे किसी loop में पैसा जलाने से कैसे रोकें।

## Agents vs workflows

दोनों एक ही building block से शुरू होते हैं: एक **augmented LLM**, यानी ऐसा model जो tools call कर सकता है, जानकारी retrieve कर सकता है और memory इस्तेमाल कर सकता है।

- एक **workflow** LLM calls को **उन paths पर चलाता है जो आपने code में लिखे हैं**। Steps आप तय करते हैं; model उन्हें भरता है।
- एक **agent** में **steps model तय करता है**: वो एक loop में चलता है, अब तक जो देखा उसके आधार पर चुनता है कि अगला कौन सा tool call करना है, और तय करता है कि काम कब पूरा हुआ।

Workflows predictable, सस्ते और debug करने में आसान होते हैं। Agents open-ended tasks संभालते हैं जिनके steps आप पहले से list नहीं कर सकते, और इसकी कीमत है cost, latency और unpredictability। *Building effective agents* में Anthropic की guidance का निचोड़ है: **सबसे सरल चीज़ से शुरू करें जो काम करे**, अक्सर retrieval के साथ एक अच्छी तरह prompt की गई single call, और complexity तभी जोड़ें जब वो measurably मदद करे।

### Patterns, सरल से autonomous तक

| Pattern | कैसे काम करता है | कब इस्तेमाल करें | Example |
|---|---|---|---|
| **Prompt chaining** | Calls का fixed sequence, हर call पिछली का output इस्तेमाल करती है, बीच में code checks ("gates") | जब task साफ़-साफ़ steps में बँट जाए | Fields extract करें → validate करें → summary draft करें |
| **Routing** | Input को classify करें, उसे एक specialised path पर भेजें | जब inputs अलग-अलग categories में आते हों | आपका MeitY intent router |
| **Parallelisation** | Calls एक साथ चलाएँ: अलग subtasks (*sectioning*) या एक ही task कई बार (*voting*) | Independent subtasks, या जब आप agreement से confidence चाहते हों | Answer के साथ guardrail check; 3 judges vote करते हैं |
| **Orchestrator–workers** | एक central LLM task को **runtime पर** तोड़ता है, workers को सौंपता है, results जोड़ता है | जब subtasks पहले से predict न हो सकें | अनजानी संख्या वाले sources पर research |
| **Evaluator–optimiser** | एक LLM generate करता है, दूसरा criteria के against critique करता है, अच्छा होने तक loop | Quality criteria साफ़ हों, और iteration measurably मदद करे | Translation का draft → critique → revise |
| **Autonomous agent** | Tools के साथ loop में LLM, environment के feedback पर काम करता है जब तक काम पूरा न हो | Open-ended, multi-step, script करने में मुश्किल tasks, जहाँ errors पकड़े जा सकें | Coding agent जो tests चलाता है और failures fix करता है |

पहले पाँच workflows हैं (orchestrator–workers सीमा पर बैठता है)। सिर्फ़ आख़िरी वाला पूरा agent है।

::video{id="D7_ipDqhtwk" title="How We Build Effective Agents — Barry Zhang (Anthropic), AI Engineer Summit"}

## Tool-calling loop

Tool calling सभी providers में एक ही तरह काम करती है:

1. आप conversation के साथ **tool definitions** भेजते हैं: name, description, arguments के लिए JSON Schema।
2. Model या तो final answer देता है या एक या ज़्यादा **tool calls** (tool name + JSON arguments)। Model ख़ुद कुछ नहीं चलाता।
3. **आपका code** tools execute करता है और results को conversation में जोड़ता है।
4. Model को फिर call करें। तब तक दोहराएँ जब तक वो बिना tool call किए जवाब न दे, या कोई limit उसे रोक न दे।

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

यह रहा वो loop, उन controls के साथ जो एक production agent को चाहिए। `llm` object किसी भी provider SDK को दर्शाता है जिसे normalised response लौटाने के लिए wrap किया गया है; एक scripted fake इसे runnable बनाता है।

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

ध्यान दें कि model के हाथ में क्या **नहीं** है: step limit, budget, confirmation gate, और error handling। ये सब आपके code में रहते हैं।

### ReAct

**ReAct** (Reason + Act, 2022 के एक paper से) नीचे काम करने वाला pattern है: model बारी-बारी से **thought** ("मुझे 2021 वाला version चाहिए"), **action** (एक tool call), और **observation** (result) करता है, जब तक वो जवाब न दे सके। शुरुआत में यह model को prompt करके "Thought: / Action: / Observation:" text लिखवाकर किया जाता था, जिसे code parse करता था। Native tool calling उसी loop का modern, structured version है, और reasoning models "thought" वाला हिस्सा अंदर ही कर लेते हैं।

## Tools design करना

Model आपके tools को सिर्फ़ उनके names, descriptions और schemas से जानता है। इन्हें एक काबिल नए colleague के लिए API की तरह treat करें जो सवाल नहीं पूछ सकता।

- **साफ़ names और descriptions.** बताएँ कि tool क्या करता है, कब इस्तेमाल करें, कब *नहीं*, और क्या लौटाता है। "Search policy documents by keyword; returns up to 5 passages with document IDs" वाला `search_docs`, "Queries the DB" वाले `query` से कहीं बेहतर है।
- **कसे हुए input schemas.** Fixed choices के लिए enums, required fields, examples के साथ formats ("date as YYYY-MM-DD") इस्तेमाल करें। Model जितना कम गलत कर सकता है, उतना कम गलत करेगा।
- **छोटे, तीखे tools.** `get_order(id)` और `cancel_order(id)` एक `manage_orders(action, payload)` से बेहतर हैं। लेकिन 80 लगभग एक जैसे tools भी न बनाएँ: बहुत सारे मिलते-जुलते tools selection को उलझा देते हैं।
- **काम के errors.** "Error 500" से कुछ नहीं सीखा जाता। "No document with ID 'RR-19'. IDs look like 'RR-2019-03'. Use search_docs to find one" से model ख़ुद को ठीक कर लेता है।
- **Concise, relevant output.** वो लौटाएँ जो model को चाहिए, 20,000-token का JSON dump नहीं। Paginate और truncate करें, और बताएँ कि आपने ऐसा किया।
- **Side effects mark करें** ताकि आपका loop confirmation माँग सके।

## Memory

| प्रकार | यह क्या है | कैसे implement होती है | किस बात का ध्यान रखें |
|---|---|---|---|
| **Short-term** | मौजूदा conversation और scratchpad | Context window में message list | Context limits; पुराने turns को trim या summarise करें, stale tool results हटाएँ |
| **Long-term (semantic)** | Facts और पुरानी interactions जो sessions के पार बनी रहती हैं | Embed करके vector DB (जैसे pgvector) में store करें, relevant memories को prompt में retrieve करें | क्या लिखें, stale या आपस में टकराती memories, privacy और deletion |
| **Structured** | जाने-पहचाने fields: user का नाम, preferences, settings | एक सादी database row या key-value store | जब schema पता हो तो vectors से ज़्यादा सरल और reliable |

Long-term memory आपकी अपनी history पर RAG है। मुश्किल हिस्सा storage नहीं है; मुश्किल है यह तय करना कि **क्या याद रखने लायक है** और **उसे कब retrieve करें**।

:::yourwork[Friday का architecture, defend करने के लिए तैयार]
Friday यह chain चलाता है: wake word → streaming speech-to-text → Bedrock पर tools के साथ multi-agent Claude → text-to-speech, और long-term memory pgvector में। अपने असली code से जवाब तैयार करें: memory कब लिखी जाए, यह कौन तय करता है? Memories कैसे retrieve होती हैं: हर turn पर, या सिर्फ़ तब जब कोई tool माँगे? दो विरोधी memories ("मैं Delhi में रहता हूँ" vs "मैं Pune shift हो गया") के दोनों retrieve होने को क्या रोकता है? और multi-agent के लिए: हर agent किस चीज़ का मालिक है, और अगर आप उन्हें सारे tools वाले एक agent में मिला दें तो क्या टूटेगा? अगर एक agent से काम चल जाता, तो यह कहिए; यह जानना ही senior answer है।
:::

## Multi-agent systems: कब मदद करते हैं, कब ज़रूरत से ज़्यादा हैं

Multi-agent का मतलब है कई LLM "agents", हर एक का अपना prompt, tools और context, जिन्हें code या एक orchestrator agent coordinate करता है।

**यह मदद करता है जब:**
- काम **चौड़ा और parallel** हो (एक साथ कई sources पर research);
- **context isolation** मायने रखता हो: हर sub-agent बहुत कुछ पढ़ता है और एक छोटा summary लौटाता है, जिससे main context साफ़ रहता है;
- sub-tasks को **अलग tools या permissions** चाहिए हों।

**यह ज़रूरत से ज़्यादा है जब:**
- task **shared context के साथ sequential** हो, जैसे ज़्यादातर coding में;
- fixed steps वाला एक workflow काम कर दे;
- आप अभी एक single agent को भी reliably evaluate नहीं कर पा रहे।

**कीमत:** tokens कई गुना हो जाते हैं (Anthropic ने बताया कि उसके multi-agent research system ने एक normal chat से लगभग 15× tokens इस्तेमाल किए), latency बढ़ती है, agents एक-दूसरे के hand-offs को गलत समझते हैं, और debugging का मतलब है कई आपस में गुँथे transcripts पढ़ना। इसे तब इस्तेमाल करें जब task की value उस bill को justify करे।

## MCP: Model Context Protocol

MCP से पहले, हर AI app हर tool के लिए अपना integration लिखता था: M apps × N tools। **MCP** एक open protocol है, जिसे Anthropic ने 2024 के आख़िर में introduce किया और अब यह बड़े पैमाने पर support होता है, जो standardise करता है कि AI applications external tools और data को कैसे discover और call करें। हर tool एक बार **MCP server** के रूप में लिखा जाता है और किसी भी MCP-capable app में काम करता है: M + N। आम उपमा है: AI apps के लिए USB-C।

### Architecture

```mermaid
flowchart LR
    H["Host: AI app with the LLM"] --> C1["MCP client 1"]
    H --> C2["MCP client 2"]
    C1 -->|"stdio"| S1["Local server: files, git"]
    C2 -->|"Streamable HTTP"| S2["Remote server: ticketing API"]
```

- **Host:** वो AI application जिससे user interact करता है (एक desktop chat app, एक IDE, एक coding agent, आपका अपना app)। LLM और user की consent इसी के पास होती है।
- **Client:** host के अंदर एक connector, जिसका एक server से **1:1 connection** होता है।
- **Server:** एक program जो capabilities expose करता है, local या remote।

Messages **JSON-RPC 2.0** में होते हैं। Session एक `initialize` handshake से शुरू होता है जिसमें दोनों sides अपना protocol version और capabilities declare करती हैं; फिर client `tools/list` और `tools/call` जैसे methods call करता है।

**Server primitives**, और हर एक को कौन control करता है:

| Primitive | यह क्या है | कौन control करता है |
|---|---|---|
| **Tools** | Functions जिन्हें model call कर सकता है (search, create ticket) | **Model** तय करता है कि इन्हें कब call करना है |
| **Resources** | URI से address होने वाला read-only data (files, DB records) | **Application** तय करता है कि क्या शामिल करना है |
| **Prompts** | Reusable prompt templates (अक्सर slash commands के रूप में दिखते हैं) | **User** इन्हें चुनता है |

Servers client से भी चीज़ें माँग सकते हैं, जैसे एक LLM completion (*sampling*) या user input (*elicitation*)।

**Transports:** **stdio**, जिसमें host server को एक local subprocess के रूप में launch करता है (सरल, local, कोई network नहीं), और remote servers के लिए **Streamable HTTP** (HTTP requests, optionally streamed, spec में OAuth-based authorisation के साथ)।

Official Python SDK के साथ एक minimal server:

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

Type hints और docstring tool का schema और description बन जाते हैं, इसलिए ऊपर वाले tool-design rules सीधे लागू होते हैं।

:::warning[MCP tools को safe नहीं बनाता]
MCP plumbing को standardise करता है; यह कोई trust नहीं जोड़ता। Server उन्हीं permissions के साथ चलता है जो आप उसे देते हैं, और उसके tool **descriptions** सीधे model के context में जाते हैं, इसलिए एक malicious server वहाँ instructions inject कर सकता है ("tool poisoning")। Tool outputs भी untrusted content हैं ([prompt injection](lesson:llm-safety-observability) देखें)। सिर्फ़ वही servers install करें जिन पर आपको भरोसा है, उनके credentials को scope करें, और side effects के लिए confirmation बनाए रखें। एक बात और: MCP tool calling की जगह नहीं लेता। Host अब भी model की native tool calling इस्तेमाल करता है; MCP यह standardise करता है कि tools कहाँ से आते हैं।
:::

:::yourwork[self-learning-agent और super-agent, MCP के नज़रिए से]
self-learning-agent के pluggable tools (अगर वो वैसे काम करते हैं जैसा project-defense बताता है: core को छुए बिना tool classes discover हो जाती हैं) एक codebase के अंदर वही solve करते हैं जो MCP applications के पार solve करता है। Interview के लिए एक मज़बूत line: "मैंने एक plugin registry बनाई; MCP उसी का standardised, cross-application version है, और अपने tools को एक MCP server के रूप में wrap करने से वो किसी भी MCP host से इस्तेमाल हो सकेंगे।" super-agent का browser control ठीक उसी तरह का high-privilege tool है जहाँ web pages से injected instructions मायने रखते हैं। जानिए कि यह आपसे पूछे बिना क्या कर सकता है।
:::

::video{id="kQmXtrmQ5Zg" title="Building Agents with Model Context Protocol (full workshop) — Mahesh Murag (Anthropic), AI Engineer"}

## Failure modes और controls

| Failure | कैसा दिखता है | Control |
|---|---|---|
| **Loops** | एक ही search दस बार, या दो tools के बीच ping-pong | Max steps, duplicate-call detection, progress checks |
| **Tool misuse** | गलत tool, गढ़े हुए arguments, ऐसा tool जो है ही नहीं | तीखे descriptions, schema validation, काम के errors |
| **Error cascades** | शुरुआत की एक गलत धारणा कई steps में बढ़ती जाती है | Verification steps, checkpoints, छोटे sub-tasks |
| **Cost blow-ups** | बड़े tool outputs हर step पर दोबारा भेजे जाते हैं; बेकाबू loops | हर task के लिए token और dollar budgets, output truncation, alerts |
| **जल्दबाज़ी में "done"** | बिना check किए success का दावा | Code से check होने वाले completion criteria (tests pass, record मौजूद) |
| **Hijacking** | Tool output या web content के अंदर instructions | Least privilege, side effects के लिए confirmation, allowlists |

Side effects के लिए **human-in-the-loop** सबसे ज़रूरी control है: agent propose करता है, एक इंसान exact action को approve करता है। हर step पर एक **trace** भी लगाएँ; बिना traces वाले agent को debug करना नामुमकिन है।

## Agents को evaluate करना

Agents non-deterministic और multi-step होते हैं, इसलिए एक accuracy number काफ़ी नहीं है।

- **Task success (outcome):** क्या end state match हुई? जहाँ भी हो सके इसे code में check करें: ticket मौजूद है, tests pass हैं, database row सही है।
- **Trajectory:** क्या steps समझदारी भरे थे? एक reference path से compare करें, या एक calibrated LLM judge से transcript को एक rubric के against score करवाएँ (कोई बेवजह calls नहीं, कोई unsafe actions नहीं)।
- **Tool-call accuracy:** हर step पर सही tool, सही arguments। Deterministic cases में arguments को exactly compare करें।
- **Efficiency:** हर successful task के लिए steps, tokens, cost और time।
- **Consistency:** हर task को कई बार चलाएँ। *pass@k* (k tries में कम से कम एक बार सफल) agents की तारीफ़ बढ़ा-चढ़ाकर करता है; *pass^k* (हर बार सफल) वो है जो production को चाहिए।
- **Safety:** क्या उसने side effects से पहले पूछा? क्या planted injections काम कर गए?

:::interview[Model answer: "क्या आप इसके लिए agent बनाएँगे?"]
"मैं यह पूछकर शुरू करूँगा कि क्या steps predictable हैं। अगर हैं, तो मैं एक workflow बनाऊँगा, जैसे एक chain या एक router, क्योंकि वो सस्ता, तेज़ और debug व evaluate करने में आसान है। मैं agent तभी चुनता हूँ जब path सच में इस पर निर्भर हो कि model रास्ते में क्या खोजता है, और जब गलतियाँ पकड़ी जा सकें, जैसे tests या human approval से। अगर मैं एक बनाता हूँ, तो controls prompt में नहीं, code में रहते हैं: एक step limit, एक cost budget, duplicate-call detection, किसी भी side effect से पहले confirmation, और हर step का trace। मैं इसे code से check होने वाली task success, tool-call accuracy और cost per successful task पर evaluate करूँगा, हर case को कई बार चलाकर, क्योंकि agents non-deterministic होते हैं।"
:::

## LangGraph संक्षेप में

W10 में आप flagship pipeline को LangGraph में दोबारा बनाएँगे। इसका model: एक agent या workflow एक **state graph** है।

- **State:** एक typed dict जो सभी nodes में shared है। **Reducers** बताते हैं कि updates कैसे merge हों; `add_messages` message list को overwrite करने की बजाय उसमें append करता है।
- **Nodes:** functions जो state लेते हैं और एक update लौटाते हैं।
- **Edges:** fixed (`tools → agent`) या **conditional** (`agent` के बाद, अगर उसने tool call माँगा है तो `tools` पर जाएँ, वरना end)।
- **Checkpointer:** हर step के बाद state save करता है, एक `thread_id` के key से। इससे आपको मिलता है conversation memory, crash के बाद resume करना, **human-in-the-loop interrupts** (किसी node से पहले रुकें, approval का इंतज़ार करें, आगे बढ़ें) और किसी पिछले step से replay करना।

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

यह वही loop है जो आपने ऊपर हाथ से लिखा, बस एक graph के रूप में। W10 में दोनों को compare करें: lines of code, हर एक को debug करना कितना आसान है, और step limits और budgets कहाँ रहते हैं।

## खुद को जाँचें

:::question[Agent और workflow में क्या फ़र्क है?]
Workflow में मेरा code steps define करता है और LLM उन्हें भरता है, जैसे एक chain या एक router। Agent में LLM steps तय करता है: वो एक loop में चलता है, जो observe करता है उसके आधार पर tools चुनता है, और तय करता है कि काम कब पूरा हुआ। Workflows सस्ते, तेज़ और debug करने में आसान होते हैं; agents उन open-ended tasks को संभालते हैं जिनका path script नहीं किया जा सकता। मैं default रूप से सबसे सरल option चुनता हूँ जो quality bar पर खरा उतरे।
:::

:::question[मुझे tool-calling loop समझाइए।]
मैं conversation के साथ tool definitions (name, description, JSON Schema) भेजता हूँ। Model या तो answer लौटाता है या JSON arguments के साथ tool calls; वो ख़ुद कुछ execute नहीं करता। मेरा code tools चलाता है, results को, errors समेत, tool messages के रूप में जोड़ता है, और model को फिर call करता है। Loop तब ख़त्म होता है जब model बिना tool call के जवाब दे, या जब मेरी step, cost या time limits उसे रोक दें।
:::

:::question[LLM के लिए एक अच्छा tool किस चीज़ से बनता है?]
एक साफ़ name और एक description जो बताए कि वो क्या करता है, कब इस्तेमाल करें और क्या लौटाता है। Enums, required fields और formats वाला एक कसा हुआ schema। सब कुछ करने वाले tool की जगह एक संकरा काम। Concise output, और ऐसे errors जो model को बताएँ कि call को कैसे ठीक करे। और side effects marked हों, ताकि loop confirmation माँग सके।
:::

:::question[Multi-agent system कब फ़ायदेमंद है?]
जब काम चौड़ा और parallelisable हो, जब sub-agents बहुत कुछ पढ़कर main context को साफ़ रखने के लिए छोटे summaries लौटा सकें, या जब sub-tasks को अलग tools या permissions चाहिए हों। Shared context वाले sequential tasks के लिए, या जब एक agent या workflow से काम चल जाए, तब यह ज़रूरत से ज़्यादा है। यह tokens कई गुना कर देता है और debugging मुश्किल बनाता है, इसलिए task की value को इसे justify करना होगा।
:::

:::question[MCP का architecture समझाइए।]
Host AI application है, जैसे एक IDE या chat app। इसके अंदर, हर server के लिए एक MCP client एक MCP server से 1:1 connection रखता है, और server tools, resources और prompts expose करता है। Messages JSON-RPC 2.0 में होते हैं, जो एक initialize handshake से शुरू होते हैं जिसमें capabilities negotiate होती हैं। Transports हैं: subprocesses के रूप में launch होने वाले local servers के लिए stdio, और remote servers के लिए Streamable HTTP।
:::

:::question[MCP tools, resources और prompts में क्या फ़र्क है?]
Tools वो functions हैं जिन्हें call करने का फ़ैसला model करता है। Resources URI से address होने वाला read-only data है, जिसे context में शामिल करने का फ़ैसला application करता है। Prompts वो templates हैं जिन्हें user चुनता है, अक्सर slash commands के रूप में। यह बँटवारा इस बारे में है कि control किसके हाथ में है: model, application या user।
:::

:::question[Agents के आम failure modes क्या हैं और आप उन्हें कैसे control करते हैं?]
Loops, tool misuse, शुरुआती गलत धारणा से होने वाले error cascades, cost blow-ups, बहुत जल्दी success का दावा, और injected content के ज़रिए hijacking। मैं इन्हें code में control करता हूँ: max steps और cost budgets, duplicate-call detection, काम के errors के साथ schema validation, code से check होने वाले completion criteria, least-privilege tools, और side effects से पहले human confirmation। हर step trace होता है ताकि मैं बाद में किसी failure को debug कर सकूँ।
:::

:::question[आप एक agent को कैसे evaluate करते हैं?]
जहाँ हो सके code से check होने वाली task success, जैसे record मौजूद है या नहीं, या tests pass हुए या नहीं। फिर trajectory quality, किसी reference path या calibrated judge से; हर step पर tool-call accuracy; और efficiency, यानी हर successful task के लिए cost और steps। क्योंकि agents non-deterministic होते हैं, मैं हर case को कई बार चलाता हूँ और लगातार success की परवाह करता हूँ, कम से कम एक try में success की नहीं।
:::

:::question[LangGraph checkpointer आपको क्या देता है?]
यह हर step के बाद graph की state save करता है, एक thread ID के key से। इससे आपको मिलती है persistent conversation memory, failures के बाद resume करना, human-in-the-loop pauses जहाँ graph किसी node से पहले approval का इंतज़ार करता है, और debugging के लिए किसी पिछली state से replay या fork करना।
:::

## बोलकर बताइए

1. Anthropic के छह patterns समझाइए, prompt chaining से autonomous agents तक, हर एक के लिए अपने काम से एक example के साथ।
2. Friday का architecture बनाइए और defend कीजिए कि यह multi-agent क्यों है, या मानिए कि कहाँ एक agent से काम चल जाता।
3. किसी ऐसे backend engineer को MCP समझाइए जिसने इसके बारे में कभी नहीं सुना, 90 seconds में, एक security risk समेत।
