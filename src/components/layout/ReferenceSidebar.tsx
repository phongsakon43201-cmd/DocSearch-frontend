import { BookOpenText, PanelRightClose } from "lucide-react";
import type { ReferenceItem } from "../../lib/a2uiSchema";

interface ReferenceSidebarProps {
  onClose: () => void;
  references?: ReferenceItem[];
}

export function ReferenceSidebar({ onClose, references = [] }: ReferenceSidebarProps) {
  return (
    <aside aria-label="References" className="reference-sidebar">
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-4">
        <div>
          <h2 className="text-xs font-semibold text-slate-900">References</h2>
          <p className="mt-0.5 text-[10px] text-slate-500">Sources linked to answers</p>
        </div>
        <button aria-label="Close references" className="icon-button" onClick={onClose} type="button"><PanelRightClose size={15} /></button>
      </div>
      {references.length ? <div className="reference-sidebar-list">{references.map((reference, index) => <article className="reference-sidebar-item" key={`${reference.doc_id ?? reference.file_path ?? "source"}-${index}`}>
        <div className="flex items-start gap-2"><BookOpenText className="mt-0.5 shrink-0 text-blue-600" size={14} /><div className="min-w-0"><h3>{reference.source ?? reference.file_path ?? reference.doc_id ?? "Document source"}</h3>{reference.page_number !== undefined ? <p>Page {reference.page_number}</p> : null}</div></div>
        {reference.rerank_score !== undefined || reference.score !== undefined ? <span className="reference-score tabular-nums">{((reference.rerank_score ?? reference.score ?? 0) <= 1 ? (reference.rerank_score ?? reference.score ?? 0) * 100 : (reference.rerank_score ?? reference.score ?? 0)).toFixed(1)}%</span> : null}
        {reference.chunk_text ? <blockquote>{reference.chunk_text}</blockquote> : null}
      </article>)}</div> : <div className="flex flex-1 flex-col items-center justify-center px-6 py-10 text-center">
        <span className="grid size-11 place-items-center rounded-2xl bg-slate-100 text-slate-500"><BookOpenText size={19} /></span>
        <p className="mt-4 text-xs font-semibold text-slate-700">No references yet</p>
        <p className="mt-1.5 max-w-[210px] text-[11px] leading-5 text-slate-500">Sources from your answers will appear here with file and page details.</p>
      </div>}
    </aside>
  );
}
