import type { TraderBrief as TraderBriefType } from "../types";

function joinLevels(values: number[]): string {
  return values.length ? values.map((value) => value.toFixed(2)).join(" / ") : "--";
}

export function TraderBrief({ report }: { report?: TraderBriefType }) {
  if (!report) {
    return (
      <section className="panel">
        <div className="panel-header compact">
          <div>
            <span className="panel-kicker">Auto Brief</span>
            <h2>交易员简报</h2>
          </div>
        </div>
        <p className="muted">暂无报告。等待下一次行情刷新，或点击手动刷新。</p>
      </section>
    );
  }

  return (
    <section className="panel">
      <div className="panel-header compact">
        <div>
          <span className="panel-kicker">Auto Brief</span>
          <h2>交易员简报</h2>
        </div>
        <span>{new Date(report.generatedAt).toLocaleString("zh-CN")}</span>
      </div>

      <p className="conclusion">{report.conclusion}</p>

      <div className="brief-grid">
        <div>
          <h3>关键价位</h3>
          <p>支撑：{joinLevels(report.keyLevels.support)}</p>
          <p>压力：{joinLevels(report.keyLevels.resistance)}</p>
          <p>确认：{formatOptionalLevel(report.keyLevels.confirmation)}</p>
          <p>失效：{formatOptionalLevel(report.keyLevels.invalidation)}</p>
        </div>
        <div>
          <h3>指标状态</h3>
          {report.indicatorSummary.length ? (
            report.indicatorSummary.map((item, index) => <p key={`${index}-${item}`}>{item}</p>)
          ) : (
            <p className="muted">暂无指标摘要</p>
          )}
        </div>
        <div>
          <h3>情景推演</h3>
          {report.scenarios.length ? (
            report.scenarios.map((item, index) => <p key={`${index}-${item}`}>{item}</p>)
          ) : (
            <p className="muted">暂无情景推演</p>
          )}
        </div>
      </div>

      <div className={`risk risk-${report.risk.level}`}>
        <strong>风险等级：{riskLabel(report.risk.level)}</strong>
        {report.risk.notes.map((note, index) => (
          <p key={`${index}-${note}`}>{note}</p>
        ))}
      </div>
    </section>
  );
}

function formatOptionalLevel(value?: number): string {
  return typeof value === "number" ? value.toFixed(2) : "--";
}

function riskLabel(level: TraderBriefType["risk"]["level"]): string {
  if (level === "high") return "高";
  if (level === "medium") return "中";
  return "低";
}
