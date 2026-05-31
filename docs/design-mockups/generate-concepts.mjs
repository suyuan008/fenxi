import { writeFileSync } from "node:fs";

const out = "docs/design-mockups";

function candles(seed = 1) {
  const data = [];
  let p = 4564 + seed * 3;
  for (let i = 0; i < 76; i++) {
    const impulse = i < 28 ? -0.5 : i < 54 ? 0.42 : -0.24;
    const noise = Math.sin(i * 1.73 + seed) * 0.66 + Math.cos(i * 0.83) * 0.4;
    const open = p + Math.sin(i * 1.1) * 0.28;
    const close = open + impulse + noise;
    const high = Math.max(open, close) + 0.7 + Math.abs(Math.sin(i)) * 1.3;
    const low = Math.min(open, close) - 0.7 - Math.abs(Math.cos(i * 0.7)) * 1.2;
    p = close;
    data.push({ open, close, high, low, volume: 240 + Math.abs(close - open) * 180 + (i % 8) * 20 });
  }
  return data;
}

function chart({ id, x, y, w, h, theme, seed = 1 }) {
  const data = candles(seed);
  const min = Math.min(...data.map((d) => d.low));
  const max = Math.max(...data.map((d) => d.high));
  const priceH = h * 0.74;
  const volY = y + priceH + 22;
  const volH = h - priceH - 34;
  const step = w / data.length;
  const yy = (v) => y + ((max - v) / (max - min)) * priceH;
  const xx = (i) => x + i * step + step * 0.5;
  const grid = [];
  for (let i = 0; i <= 6; i++) grid.push(`<line x1="${x}" y1="${y + (priceH / 6) * i}" x2="${x + w}" y2="${y + (priceH / 6) * i}" stroke="${theme.grid}" />`);
  for (let i = 0; i <= 8; i++) grid.push(`<line x1="${x + (w / 8) * i}" y1="${y}" x2="${x + (w / 8) * i}" y2="${y + h}" stroke="${theme.grid}" />`);

  const bodies = data
    .map((d, i) => {
      const up = d.close >= d.open;
      const c = up ? theme.green : theme.red;
      const bodyY = yy(Math.max(d.open, d.close));
      const bodyH = Math.max(2, Math.abs(yy(d.open) - yy(d.close)));
      const bw = Math.max(5, step * 0.62);
      const vh = (d.volume / 760) * volH;
      return `<g>
        <line x1="${xx(i)}" y1="${yy(d.high)}" x2="${xx(i)}" y2="${yy(d.low)}" stroke="${c}" stroke-width="1.15"/>
        <rect x="${xx(i) - bw / 2}" y="${bodyY}" width="${bw}" height="${bodyH}" fill="${c}" rx="1"/>
        <rect x="${xx(i) - bw / 2}" y="${volY + volH - vh}" width="${bw}" height="${vh}" fill="${c}" opacity=".33" rx="1"/>
      </g>`;
    })
    .join("");

  function ma(period, color) {
    const pts = [];
    let sum = 0;
    data.forEach((d, i) => {
      sum += d.close;
      if (i >= period) sum -= data[i - period].close;
      if (i >= period - 1) pts.push(`${xx(i).toFixed(1)},${yy(sum / period).toFixed(1)}`);
    });
    return `<polyline points="${pts.join(" ")}" fill="none" stroke="${color}" stroke-width="1.6"/>`;
  }
  const last = data.at(-1).close;
  return `<g id="${id}">
    <rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${theme.chartBg}" />
    ${grid.join("")}
    ${bodies}
    ${ma(30, theme.ma30)}
    ${ma(60, theme.ma60)}
    <rect x="${x + w - 50}" y="${yy(last) - 12}" width="58" height="24" fill="${theme.last}" rx="3"/>
    <text x="${x + w - 43}" y="${yy(last) + 5}" fill="${theme.lastText}" font-size="12" font-family="Arial">${last.toFixed(2)}</text>
  </g>`;
}

function card(x, y, w, h, title, subtitle, theme, inner = "") {
  return `<g>
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" fill="${theme.panel}" stroke="${theme.line}" />
    <text x="${x + 18}" y="${y + 30}" fill="${theme.text}" font-size="18" font-weight="700" font-family="Microsoft YaHei, Arial">${title}</text>
    <text x="${x + w - 18}" y="${y + 30}" fill="${theme.muted}" font-size="12" text-anchor="end" font-family="Arial">${subtitle}</text>
    ${inner}
  </g>`;
}

function metric(x, y, label, value, theme, color) {
  return `<g>
    <rect x="${x}" y="${y}" width="158" height="70" rx="7" fill="${theme.strong}" stroke="${theme.line2}" />
    <text x="${x + 14}" y="${y + 24}" fill="${theme.muted}" font-size="11" font-weight="700" font-family="Arial">${label}</text>
    <text x="${x + 14}" y="${y + 52}" fill="${color || theme.text}" font-size="22" font-weight="800" font-family="Arial">${value}</text>
  </g>`;
}

function signal(x, y, title, body, theme, color) {
  return `<g>
    <rect x="${x}" y="${y}" width="292" height="92" rx="7" fill="${theme.strong}" stroke="${theme.line2}" />
    <rect x="${x}" y="${y}" width="3" height="92" rx="2" fill="${color || theme.accent}" />
    <text x="${x + 16}" y="${y + 27}" fill="${theme.text}" font-size="15" font-weight="700" font-family="Microsoft YaHei, Arial">${title}</text>
    <text x="${x + 16}" y="${y + 55}" fill="${theme.soft}" font-size="12" font-family="Microsoft YaHei, Arial">${body}</text>
  </g>`;
}

function conceptA() {
  const t = {
    bg: "#070a0d", panel: "#0d141c", strong: "#111a24", line: "#263445", line2: "#1c2a38",
    text: "#edf4fb", muted: "#8ea0b2", soft: "#c5d0dc", accent: "#d8a84e", green: "#39c98a", red: "#ef6b73",
    chartBg: "#0a1118", grid: "rgba(143,161,179,.16)", ma30: "#d8a84e", ma60: "#39b7b0", last: "#39c98a", lastText: "#07110d",
  };
  return svg(t, "机构级黄金交易驾驶舱", "XAU/USD · MT5 LIVE · 5 MINUTE STRATEGY VIEW", `
    ${card(34, 118, 1010, 682, "实时行情结构", "MT5 · XAUUSDc · M5", t, `
      ${metric(54, 162, "OPEN", "4539.76", t)}
      ${metric(224, 162, "HIGH", "4541.61", t)}
      ${metric(394, 162, "LOW", "4539.41", t)}
      ${metric(564, 162, "CLOSE", "4540.38", t, t.green)}
      ${chart({ id: "a", x: 54, y: 252, w: 948, h: 504, theme: t, seed: 1 })}
    `)}
    ${card(1060, 118, 346, 318, "信号看板", "2 ACTIVE", t, `
      ${signal(1086, 172, "均线空头  ·  中", "价格低于 MA30，趋势偏弱。", t, t.accent)}
      ${signal(1086, 278, "MACD 动能向下  ·  中", "柱线为负，反弹需要确认。", t, t.accent)}
    `)}
    ${card(1060, 454, 346, 346, "交易员简报", "AUTO BRIEF", t, `
      <text x="1086" y="516" fill="${t.accent}" font-size="18" font-weight="800">当前结构短线偏空</text>
      <text x="1086" y="552" fill="${t.soft}" font-size="14">若跌破 4539.41，空头延续概率提高；</text>
      <text x="1086" y="578" fill="${t.soft}" font-size="14">若重新站上 4550.11，暂停追空。</text>
      ${metric(1086, 626, "SUPPORT", "4539.41", t)}
      ${metric(1248, 626, "RESIST", "4569.60", t)}
    `)}
  `);
}

function conceptB() {
  const t = {
    bg: "#0a0a0b", panel: "rgba(24,24,27,.88)", strong: "rgba(255,255,255,.055)", line: "rgba(218,189,130,.25)", line2: "rgba(218,189,130,.15)",
    text: "#f2eee6", muted: "#aaa195", soft: "#d9d1c3", accent: "#dcb866", green: "#68d8a4", red: "#ff7c7c",
    chartBg: "rgba(10,10,12,.55)", grid: "rgba(218,189,130,.14)", ma30: "#dcb866", ma60: "#7ecdc4", last: "#dcb866", lastText: "#0c0b08",
  };
  return svg(t, "高净值交易顾问台", "PRICE ACTION · SIGNAL QUALITY · EXECUTION NOTES", `
    <circle cx="210" cy="118" r="180" fill="${t.accent}" opacity=".08"/>
    ${card(34, 118, 292, 682, "今日结论", "WAIT", t, `
      <text x="58" y="184" fill="${t.accent}" font-size="22" font-weight="800">不追低，等收线</text>
      <text x="58" y="226" fill="${t.soft}" font-size="14">以交易计划为中心，把信号、风险、</text>
      <text x="58" y="252" fill="${t.soft}" font-size="14">关键价位集中展示，适合高端顾问台。</text>
      ${metric(58, 308, "CONFIRM", "4539.41", t)}
      ${metric(58, 392, "INVALID", "4569.60", t)}
      ${metric(58, 476, "SIZE", "轻仓", t, t.accent)}
    `)}
    ${card(344, 118, 736, 682, "黄金 5 分钟图", "MA30 / MA60 / Volume", t, `
      ${chart({ id: "b", x: 366, y: 178, w: 690, h: 574, theme: t, seed: 2 })}
    `)}
    ${card(1098, 118, 308, 682, "执行清单", "DISCIPLINE", t, `
      ${signal(1122, 178, "不追低", "靠近确认位后等待收线。", t, t.accent)}
      ${signal(1122, 292, "反弹观察", "4550 附近观察空头承接。", t, t.accent)}
      ${signal(1122, 406, "风险上限", "报告给方向，风控先行。", t, t.red)}
      ${signal(1122, 520, "开盘节奏", "开盘后等待成交量确认。", t, t.green)}
    `)}
  `);
}

function conceptC() {
  const t = {
    bg: "#edf1f5", panel: "rgba(255,255,255,.9)", strong: "#f7f9fb", line: "#cfd8e3", line2: "#dfe6ed",
    text: "#101722", muted: "#6d7886", soft: "#344050", accent: "#b8892d", green: "#138a60", red: "#bf3e4d",
    chartBg: "#f9fbfd", grid: "rgba(89,103,120,.18)", ma30: "#b8892d", ma60: "#237c83", last: "#101722", lastText: "#ffffff",
  };
  return svg(t, "投研级黄金策略工作台", "白底深线，适合长时间阅读与复盘", `
    ${card(34, 118, 390, 402, "交易员报告", "READABLE", t, `
      <text x="58" y="184" fill="${t.accent}" font-size="22" font-weight="800">短线偏空，等待确认</text>
      <text x="58" y="226" fill="${t.soft}" font-size="14">报告作为主角，适合生成可读、可复盘、</text>
      <text x="58" y="252" fill="${t.soft}" font-size="14">可保存的分析内容，信任感更强。</text>
      ${metric(58, 308, "SUPPORT", "4539.41", t)}
      ${metric(220, 308, "ATR", "3.14", t)}
    `)}
    ${card(34, 538, 390, 262, "信号解释", "WHY", t, `
      ${signal(58, 596, "均线空头", "当前趋势偏弱，先看 MA30。", t, t.accent)}
      ${signal(58, 700, "MACD 向下", "动能未修复前，不急于抄底。", t, t.accent)}
    `)}
    ${card(442, 118, 964, 682, "价格结构", "CLEAN RESEARCH MODE", t, `
      ${chart({ id: "c", x: 466, y: 178, w: 914, h: 574, theme: t, seed: 3 })}
    `)}
  `);
}

function svg(t, title, sub, content) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1440" height="900" viewBox="0 0 1440 900">
    <rect width="1440" height="900" fill="${t.bg}"/>
    <defs>
      <pattern id="grid" width="32" height="32" patternUnits="userSpaceOnUse">
        <path d="M 32 0 L 0 0 0 32" fill="none" stroke="${t.line2}" stroke-width="1" opacity=".45"/>
      </pattern>
    </defs>
    <rect width="1440" height="900" fill="url(#grid)" opacity=".5"/>
    <g>
      <rect x="34" y="28" width="42" height="42" rx="8" fill="${t.strong}" stroke="${t.line}"/>
      <text x="55" y="55" text-anchor="middle" fill="${t.accent}" font-size="16" font-weight="900" font-family="Arial">AU</text>
      <text x="92" y="49" fill="${t.text}" font-size="25" font-weight="800" font-family="Microsoft YaHei, Arial">${title}</text>
      <text x="92" y="72" fill="${t.muted}" font-size="12" font-family="Arial">${sub}</text>
      <rect x="988" y="32" width="112" height="34" rx="7" fill="${t.strong}" stroke="${t.line2}"/>
      <text x="1008" y="54" fill="${t.muted}" font-size="12">最新</text>
      <text x="1044" y="54" fill="${t.text}" font-size="13" font-weight="800">4540.38</text>
      <rect x="1112" y="32" width="112" height="34" rx="7" fill="${t.strong}" stroke="${t.line2}"/>
      <text x="1132" y="54" fill="${t.muted}" font-size="12">趋势</text>
      <text x="1168" y="54" fill="${t.red}" font-size="13" font-weight="800">偏空</text>
      <rect x="1236" y="32" width="112" height="34" rx="7" fill="${t.strong}" stroke="${t.line2}"/>
      <text x="1256" y="54" fill="${t.muted}" font-size="12">连接</text>
      <text x="1292" y="54" fill="${t.green}" font-size="13" font-weight="800">实时</text>
    </g>
    ${content}
  </svg>`;
}

writeFileSync(`${out}/01-institutional-terminal.svg`, conceptA(), "utf8");
writeFileSync(`${out}/02-luxury-advisor.svg`, conceptB(), "utf8");
writeFileSync(`${out}/03-research-workbench.svg`, conceptC(), "utf8");
