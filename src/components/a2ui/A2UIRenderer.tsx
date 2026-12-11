import { Component, type ErrorInfo, type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Maximize2, X } from "lucide-react";
import type { A2UIBlock, CardBlock, DiagramBlock, MarkdownBlock, TableBlock } from "../../lib/a2uiSchema";
import { EChartsBlockView } from "./EChartsBlockView";

export function SafeMarkdown({ markdown }: { markdown: string }) {
  return <div className="markdown-answer"><ReactMarkdown remarkPlugins={[remarkGfm]} components={{ img: ({ alt }) => <span>{alt}</span> }}>{markdown}</ReactMarkdown></div>;
}

export function MarkdownBlockView({ block }: { block: MarkdownBlock }) {
  return <SafeMarkdown markdown={block.markdown} />;
}

interface BlockBoundaryProps { fallbackMarkdown: string; children: ReactNode }
interface BlockBoundaryState { failed: boolean }

class BlockErrorBoundary extends Component<BlockBoundaryProps, BlockBoundaryState> {
  state: BlockBoundaryState = { failed: false };

  static getDerivedStateFromError(): BlockBoundaryState { return { failed: true }; }

  componentDidCatch(_error: Error, _info: ErrorInfo): void { /* Per-block fallback keeps the answer available. */ }

  render() {
    return this.state.failed ? <SafeMarkdown markdown={this.props.fallbackMarkdown} /> : this.props.children;
  }
}

function TableView({ block, expanded = false, onExpand }: { block: TableBlock; expanded?: boolean; onExpand?: () => void }) {
  const stickyFirst = block.columns.length >= 5;
  return <section className={`a2ui-table-card ${expanded ? "is-expanded" : ""}`}>
    <div className="a2ui-block-heading"><h3>{expanded ? "Results" : "Table"}</h3>{onExpand ? <button aria-label="Expand results table" className="icon-button" onClick={onExpand} type="button"><Maximize2 size={14} /></button> : null}</div>
    <div aria-label="Scrollable results table" className="a2ui-table-scroll" role="region" tabIndex={0}>
      <table className={`a2ui-table ${stickyFirst ? "has-sticky-first" : ""}`}>
        <caption className="sr-only">Answer data table</caption>
        <thead><tr>{block.columns.map((column, index) => <th key={`${column}-${index}`} scope="col">{column}</th>)}</tr></thead>
        <tbody>{block.rows.map((row, rowIndex) => <tr key={rowIndex}>{block.columns.map((column, columnIndex) => {
          const value = row[columnIndex];
          const content = value === null || value === undefined ? "—" : String(value);
          return columnIndex === 0
            ? <th key={`${column}-${columnIndex}`} scope="row">{content}</th>
            : <td key={`${column}-${columnIndex}`}>{content}</td>;
        })}</tr>)}</tbody>
      </table>
    </div>
  </section>;
}

function CardView({ block }: { block: CardBlock }) {
  return <section className="a2ui-card-block"><h3>{block.title}</h3><dl className="a2ui-card-fields">{block.fields.map((field, index) => <div className="a2ui-metric" key={`${field.label}-${index}`}><dt>{field.label}</dt><dd>{field.value}</dd></div>)}</dl></section>;
}

function DiagramView({ block }: { block: DiagramBlock }) {
  const nodeWidth = 320;
  const nodeHeight = 52;
  const rowHeight = 92;
  const height = Math.max(120, block.nodes.length * rowHeight + 12);
  const x = 240;
  const yFor = (id: string) => 12 + (block.nodes.findIndex((node) => node.id === id) * rowHeight) + nodeHeight / 2;
  const markerId = `flow-arrow-${block.nodes.length}-${block.edges.length}`;
  return <figure aria-label="Flow diagram" className="a2ui-diagram">
    <figcaption className="sr-only">Flow diagram</figcaption>
    <svg aria-label="Flow diagram" role="img" viewBox={`0 0 480 ${height}`}>
      <title>Flow diagram</title>
      <defs><marker id={markerId} markerHeight="7" markerWidth="8" orient="auto" refX="7" refY="3.5"><path d="M0,0 L8,3.5 L0,7 Z" /></marker></defs>
      {block.edges.map((edge, index) => {
        const from = block.nodes.find((node) => node.id === edge.from);
        const to = block.nodes.find((node) => node.id === edge.to);
        if (!from || !to) return null;
        const y1 = yFor(edge.from) + nodeHeight / 2;
        const y2 = yFor(edge.to) - nodeHeight / 2;
        const midpoint = (y1 + y2) / 2;
        return <g key={`${edge.from}-${edge.to}-${index}`}>
          <path className="a2ui-flow-edge" d={`M ${x} ${y1} C ${x} ${midpoint}, ${x} ${midpoint}, ${x} ${y2}`} markerEnd={`url(#${markerId})`} />
          {edge.label ? <text className="a2ui-flow-label" textAnchor="middle" x={x} y={midpoint - 3}>{edge.label}</text> : null}
        </g>;
      })}
      {block.nodes.map((node, index) => {
        const y = 12 + index * rowHeight;
        return <g key={node.id}><title>{node.label}</title><rect className="a2ui-flow-node" height={nodeHeight} rx="10" width={nodeWidth} x={x - nodeWidth / 2} y={y} /><text className="a2ui-flow-node-label" textAnchor="middle" x={x} y={y + nodeHeight / 2 + 5}>{node.label}</text></g>;
      })}
    </svg>
  </figure>;
}

function renderBlock(block: A2UIBlock, onExpandTable: (table: TableBlock) => void, key: string): ReactNode {
  if (block.type === "markdown") return <MarkdownBlockView block={block} />;
  const content = block.type === "table" ? <TableView block={block} onExpand={() => onExpandTable(block)} />
    : block.type === "card" ? <CardView block={block} />
      : block.type === "echarts" ? <EChartsBlockView block={block} />
        : <DiagramView block={block} />;
  return <BlockErrorBoundary key={key} fallbackMarkdown={block.fallback_markdown}>{content}</BlockErrorBoundary>;
}

export function A2UIRenderer({ blocks }: { blocks: A2UIBlock[] }) {
  const [expandedTable, setExpandedTable] = useState<TableBlock>();
  const closeExpandedTable = useCallback(() => setExpandedTable(undefined), []);
  return <>
    <div className="a2ui-block-list">{blocks.map((block, index) => <div key={`${block.type}-${index}`}>{renderBlock(block, setExpandedTable, `${block.type}-${index}`)}</div>)}</div>
    {expandedTable ? <ExpandedTableDialog block={expandedTable} onClose={closeExpandedTable} /> : null}
  </>;
}

function ExpandedTableDialog({ block, onClose }: { block: TableBlock; onClose: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || dialog.open) return;
    dialog.showModal();
    return () => { if (dialog.open) dialog.close(); };
  }, []);
  return <dialog aria-labelledby="expanded-table-title" className="a2ui-fullscreen-backdrop" onCancel={() => onClose()} ref={dialogRef}>
    <div className="a2ui-fullscreen-panel"><h2 className="sr-only" id="expanded-table-title">Expanded results table</h2><button aria-label="Close expanded table" autoFocus className="icon-button" onClick={onClose} type="button"><X size={16} /></button><TableView block={block} expanded /></div>
  </dialog>;
}
