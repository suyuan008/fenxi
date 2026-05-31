import type { TraderBrief } from "../types";

export function HistoryList({ reports }: { reports: TraderBrief[] }) {
  return (
    <section className="panel">
      <div className="panel-header compact">
        <div>
          <span className="panel-kicker">Archive</span>
          <h2>历史报告</h2>
        </div>
      </div>

      <div className="history-list">
        {reports.slice(0, 8).map((report) => (
          <article key={report.id}>
            <strong>{report.conclusion}</strong>
            <span>{new Date(report.generatedAt).toLocaleString("zh-CN")}</span>
          </article>
        ))}
        {reports.length === 0 && <p className="muted">暂无历史报告。</p>}
      </div>
    </section>
  );
}
