import { useEffect, useRef } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import type { ECharts } from "echarts";
import type { EChartsBlock } from "../../lib/a2uiSchema";
import { parseA2UIWithFallback, sanitizeEChartsOption } from "../../lib/a2uiSchema";

export function EChartsBlockView({ block }: { block: EChartsBlock }) {
  const hostRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const checked = parseA2UIWithFallback({ answer_text: "", blocks: [{ type: "markdown", markdown: "" }, block] });
    const checkedBlock = checked.data.blocks[1];
    if (!checked.valid || checkedBlock?.type !== "echarts") return;
    const safe = sanitizeEChartsOption(checkedBlock.option);
    let chart: ECharts | undefined;
    let observer: ResizeObserver | undefined;
    let disposed = false;
    const resize = () => chart?.resize();
    void import("echarts").then((echarts) => {
      if (disposed) return;
      chart = echarts.init(host, undefined, { renderer: "canvas" });
      chart.setOption(safe);
      observer = typeof ResizeObserver === "undefined" ? undefined : new ResizeObserver(resize);
      observer?.observe(host);
      if (!observer) window.addEventListener("resize", resize);
    });
    return () => { disposed = true; observer?.disconnect(); if (!observer) window.removeEventListener("resize", resize); chart?.dispose(); };
  }, [block]);

  const checked = parseA2UIWithFallback({ answer_text: "", blocks: [{ type: "markdown", markdown: "" }, block] });
  if (!checked.valid || checked.data.blocks[1]?.type !== "echarts") return <div className="markdown-answer"><ReactMarkdown remarkPlugins={[remarkGfm]}>{block.fallback_markdown}</ReactMarkdown></div>;
  return <figure className="a2ui-chart"><figcaption className="sr-only">Chart</figcaption><div aria-label="Answer chart" className="a2ui-chart-canvas" ref={hostRef} role="img" style={{ height: 320 }} /></figure>;
}
