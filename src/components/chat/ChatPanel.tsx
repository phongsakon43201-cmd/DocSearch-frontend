import { useRef, useState } from "react";
import { ArrowUp, Bot, CircleStop, FileSearch, LoaderCircle, ShieldCheck, UserRound } from "lucide-react";
import { apiErrorMessage, DocSearchApiError, type ProjectSettings, type QueryApiResponse, type QueryRequestPayload } from "../../lib/apiClient";
import type { ReferenceItem } from "../../lib/a2uiSchema";
import type { WorkspaceGateway } from "../../lib/authGateway";
import { isAbstainedAnswer, parseA2UIWithFallback } from "../../lib/a2uiSchema";
import { A2UIRenderer } from "../a2ui/A2UIRenderer";

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  response?: QueryApiResponse;
}

interface ChatPanelProps {
  gateway: WorkspaceGateway;
  tenantId: string;
  projectId: string;
  projectName: string;
  userId: string;
  userRole: string;
  isMock?: boolean;
  onReferences: (references: ReferenceItem[]) => void;
  settings?: ProjectSettings;
}

function formatScore(score?: number): string | undefined {
  if (score === undefined || !Number.isFinite(score)) return undefined;
  const percent = score <= 1 ? score * 100 : score;
  return `${percent.toFixed(1)}%`;
}

export function ChatPanel({ gateway, tenantId, projectId, projectName, userId, userRole, isMock = false, onReferences, settings }: ChatPanelProps) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sessionId] = useState(() => globalThis.crypto?.randomUUID?.() ?? `session-${Date.now()}`);
  const abortRef = useRef<AbortController | undefined>(undefined);

  async function sendQuestion(event?: React.FormEvent, examplePrompt?: string) {
    event?.preventDefault();
    const prompt = examplePrompt ?? question.trim();
    if (!prompt || busy) return;
    if (!gateway.hasActiveApiKey()) {
      setError("Add an active API key in Project Settings before asking a question.");
      return;
    }
    setQuestion("");
    setError("");
    setBusy(true);
    onReferences([]);
    setMessages((current) => [...current, { id: `q-${Date.now()}`, role: "user", content: prompt }]);
    const controller = new AbortController();
    abortRef.current = controller;
    const payload: QueryRequestPayload = {
      tenant_id: tenantId,
      question: prompt,
      project_id: projectId,
      user_id: userId,
      session_id: sessionId,
      user_roles: [userRole],
      limit: settings?.top_k,
      system_prompt: settings?.system_prompt,
      answer_language: settings?.answer_language,
      threshold: settings?.threshold ?? 0.3,
      memory_enabled: settings?.memory_enabled,
      memory_turns: settings?.memory_turns,
    };
    try {
      const response = await gateway.query(payload, controller.signal);
      const source = Object.keys(response.raw).length ? response.raw : response.parsedA2UI.data;
      const parsed = parseA2UIWithFallback(source);
      const score = response.confidence_score ?? response.top_score;
      const abstained = response.abstained || isAbstainedAnswer(response.answer_text ?? response.answer ?? "", score, response.threshold);
      const safeResponse = abstained
        ? { ...response, abstained: true, references: [], answer_text: response.answer_text, parsedA2UI: { ...parsed, data: { ...parsed.data, blocks: [] } } }
        : { ...response, parsedA2UI: parsed };
      setMessages((current) => [...current, { id: `a-${Date.now()}`, role: "assistant", content: safeResponse.answer_text ?? safeResponse.answer ?? "", response: safeResponse }]);
      onReferences(safeResponse.abstained ? [] : safeResponse.references ?? []);
    } catch (cause) {
      if (cause instanceof DOMException && cause.name === "AbortError") {
        setError("The search was stopped.");
      } else {
        const code = cause instanceof Error ? cause.message : "The search could not be completed.";
        const retryAfter = cause instanceof DocSearchApiError ? cause.rateLimit?.retryAfter : undefined;
        setError(code.includes("QUERY_QUOTA_EXCEEDED") ? "Query quota reached. Review the quota panel or contact your administrator." : code.includes("RATE_LIMIT_EXCEEDED") ? `Too many requests. Please wait${retryAfter ? ` ${retryAfter} seconds` : ""}, then try again.` : cause instanceof DocSearchApiError && [401, 403, 503].includes(cause.status) ? apiErrorMessage(cause) : code);
      }
    } finally {
      abortRef.current = undefined;
      setBusy(false);
    }
  }

  return <section aria-label={`Chat about ${projectName}`} className="chat-panel">
    <div aria-live="polite" aria-relevant="additions" className="chat-message-list">
      {messages.length === 0 ? <div className="chat-welcome"><span><Bot size={20} /></span><p className="settings-eyebrow">Project knowledge assistant</p><h2>What would you like to find?</h2><p>Ask a question about the documents available in {projectName}.</p>{isMock ? <button className="secondary-button mt-2" onClick={() => void sendQuestion(undefined, "ตัวอย่าง: แสดงขั้นตอนและสถิติการให้บริการ")} type="button">Show an example answer</button> : null}</div> : messages.map((message) => <article className={`chat-message ${message.role}`} key={message.id}>
        <span className="chat-avatar">{message.role === "assistant" ? <Bot size={15} /> : <UserRound size={15} />}</span>
        <div className="chat-message-body">
          {message.role === "user" ? <p className="chat-user-question">{message.content}</p> : message.response?.abstained ? (
            <div className="abstention-card"><span><ShieldCheck size={18} /></span><div><h3>ไม่พบข้อมูลที่ยืนยันได้</h3><p>ขออภัย ขณะนี้ไม่พบข้อมูลนี้ในเอกสารของโครงการ จึงยังไม่สามารถให้คำตอบที่อ้างอิงเอกสารได้</p></div></div>
          ) : <>
            {(message.response?.confidence_score ?? message.response?.top_score) !== undefined ? <div className="answer-score"><span>Confidence / Similarity</span><strong className="tabular-nums">{formatScore(message.response?.confidence_score ?? message.response?.top_score)}</strong></div> : null}
            <A2UIRenderer blocks={message.response?.parsedA2UI.data.blocks ?? [{ type: "markdown", markdown: message.content }]} />
            {message.response?.references?.length ? <div className="inline-reference-list"><h4><FileSearch size={13} />Sources returned by backend</h4>{message.response.references.map((reference, index) => <ReferenceChip key={`${reference.doc_id ?? reference.file_path ?? "source"}-${index}`} reference={reference} />)}</div> : null}
          </>}
        </div>
      </article>)}
      {busy ? <div className="chat-thinking" role="status"><LoaderCircle className="animate-spin" size={15} />Searching project knowledge…</div> : null}
    </div>
    {error ? <div className="chat-error" role="status">{error}</div> : null}
    <form className="chat-composer" onSubmit={(event) => void sendQuestion(event)}>
      <label className="sr-only" htmlFor="chat-question">Ask a question about {projectName}</label>
      <textarea id="chat-question" maxLength={4000} onChange={(event) => setQuestion(event.target.value)} onKeyDown={(event) => { if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); void sendQuestion(); } }} placeholder="Ask a question about this project…" rows={2} value={question} />
      {busy ? <button aria-label="Stop search" className="chat-stop" onClick={() => abortRef.current?.abort()} type="button"><CircleStop size={16} />Stop</button> : <button aria-label="Send question" className="chat-send" disabled={!question.trim()} type="submit"><ArrowUp size={17} /></button>}
      <p>Answers use project documents returned by the backend. Verify important details against the cited source.</p>
    </form>
  </section>;
}

function ReferenceChip({ reference }: { reference: ReferenceItem }) {
  const score = reference.rerank_score ?? reference.score;
  const displayScore = formatScore(score);
  return <div className="reference-chip"><div><strong>{reference.source ?? reference.file_path ?? reference.doc_id ?? "Document source"}</strong>{reference.page_number !== undefined ? <span>Page {reference.page_number}</span> : null}</div>{displayScore ? <span className="tabular-nums">{displayScore}</span> : null}</div>;
}
