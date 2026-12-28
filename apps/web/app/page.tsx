"use client";
import { useEffect, useMemo, useState } from "react";
import {
  RULES, frequencies, omissions, structureSummary, uniformityTest,
  generateWithModel, uniformCombinationCount,
  type Draw, type LotteryCode, type Candidate,
} from "../lib/core";

const LOGO_DATA = "data:image/png;base64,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";
type Tab = "home" | "ssq" | "gen" | "dlt" | "data" | "draws" | "mine";
const fmt = (n: number) => String(n).padStart(2, "0");

interface Data {
  generatedAt: string;
  lotteries: Record<LotteryCode, { draws: [string, string, number[], number[]][] }>;
  candidates: any[];
  predictionRegistry?: { version: number; events: any[] };
  backtest: any[];
  sources: any[];
  modelProfiles?: { categories: any[]; models: any[] };
  updateLog?: any;
  m01TopSummary?: any;
  researchRegistry?: any[];
}

function Balls({ main, special, sm, animate, hits }: {
  main: number[]; special: number[]; sm?: boolean; animate?: boolean;
  hits?: { main: number[]; special: number[] };
}) {
  const cls = (base: string, hit?: boolean) =>
    base + (sm ? " sm" : "") + (hits ? (hit ? " hit" : " miss") : "");
  // Slot-machine reel: a vertical strip of numbers rolls inside the ball
  // and settles on the final value. Display only; generation already done.
  const reel = (n: number, idx: number, max: number) => {
    const steps = 12 + idx * 2;
    const seq = Array.from({ length: steps }, (_, k) =>
      k === steps - 1 ? n : ((n * 7 + idx * 13 + k * 11) % max) + 1);
    return (
      <span className="reel" style={{
        animationDuration: `${0.85 + idx * 0.22}s`,
        ["--reel-end" as any]: `calc(-1 * ${steps - 1} * var(--bs))`,
      }}>
        {seq.map((v, k) => <span key={k} className="reel-num">{fmt(v)}</span>)}
      </span>
    );
  };
  const ball = (n: number, i: number, specialBall: boolean) => (
    <span key={n} className={cls(specialBall ? "ball special" : "ball",
      specialBall ? hits?.special.includes(n) : hits?.main.includes(n))}>
      {animate ? reel(n, i, specialBall ? 16 : 35) : fmt(n)}
    </span>
  );
  return (
    <span className={"balls" + (animate ? " animate" : "")}>
      {main.map((n, i) => ball(n, i, false))}
      <span className="plus">+</span>
      {special.map((n, i) => ball(n, main.length + i, true))}
    </span>
  );
}

export default function Page() {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<Tab>("home");
  const [theme, setTheme] = useState<"system" | "light" | "dark">("system");

  useEffect(() => {
    fetch("data/lucklab.json").then((r) => r.json()).then(setData)
      .catch(() => setError("数据加载失败，请刷新重试。"));
    const saved = localStorage.getItem("lucklab-theme");
    if (saved === "light" || saved === "dark" || saved === "system") setTheme(saved);
  }, []);
  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      document.documentElement.dataset.theme =
        theme === "system" ? (mq.matches ? "dark" : "light") : theme;
    };
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
  }, [theme]);

  const draws = useMemo(() => {
    if (!data) return null;
    const conv = (code: LotteryCode): Draw[] =>
      data.lotteries[code].draws.map(([issue, date, main, special]) =>
        ({ issue, date, main, special }));
    return { ssq: conv("ssq"), dlt: conv("dlt") };
  }, [data]);

  return (
    <div className="wrap">
      <header className="top">
        <div className="brand"><img src={LOGO_DATA} alt="彩选号" className="brand-logo" /><span>彩选号<small>LUCK LAB · 彩票数据研究</small></span></div>
        <nav className="topnav">
          {([["home", "总览"], ["gen", "选号"], ["draws", "开奖"], ["data", "研究中心"], ["mine", "我的"]] as [Tab, string][])
            .map(([t, label]) => (
              <button key={t} className={(tab === t || (t === "draws" && (tab === "ssq" || tab === "dlt"))) ? "on" : ""} onClick={() => setTab(t)}>{label}</button>
            ))}
        </nav>
        <span className="theme-seg">
          {([["system", "系统"], ["light", "浅色"], ["dark", "深色"]] as const).map(([v, label]) => (
            <button key={v} className={theme === v ? "on" : ""} onClick={() => {
              setTheme(v); localStorage.setItem("lucklab-theme", v);
            }}>{label}</button>
          ))}
        </span>
      </header>

      {error && <div className="card">{error}</div>}
      {!data && !error && <div className="loading">正在加载历史数据…</div>}
      {data && draws && tab === "home" && <Home data={data} draws={draws} go={setTab} />}
      {data && draws && (tab === "ssq" || tab === "dlt") &&
        <LotteryPage code={tab} draws={draws[tab]} />}
      {data && draws && tab === "gen" && <Generate data={data} draws={draws} />}
      {data && draws && tab === "data" && <DataPage data={data} draws={draws} />}
      {data && draws && tab === "draws" && <DrawsPage draws={draws} />}
      {data && draws && tab === "mine" && <MinePage go={setTab} />}

      <nav className="bottom"><div className="inner">
        <button className={tab === "home" ? "on" : ""} onClick={() => setTab("home")}>总览</button>
        <button className={tab === "gen" ? "on" : ""} onClick={() => setTab("gen")}>选号</button>
        <button className={(tab === "draws" || tab === "ssq" || tab === "dlt") ? "on" : ""} onClick={() => setTab("draws")}>开奖</button>
        <button className={tab === "data" ? "on" : ""} onClick={() => setTab("data")}>研究</button>
        <button className={tab === "mine" ? "on" : ""} onClick={() => setTab("mine")}>我的</button>
      </div></nav>
    </div>
  );
}


function DrawsPage({ draws }: { draws: Record<LotteryCode, Draw[]> }) {
  const [code, setCode] = useState<LotteryCode>("ssq");
  return (
    <>
      <div className="chips" style={{ marginBottom: 12 }}>
        {([["ssq", "双色球"], ["dlt", "大乐透"]] as [LotteryCode, string][]).map(([c, label]) => (
          <button key={c} className={"chip" + (code === c ? " on" : "")}
            onClick={() => setCode(c)}>{label}</button>
        ))}
      </div>
      <LotteryPage code={code} draws={draws[code]} />
    </>
  );
}

function MinePage({ go }: { go: (t: Tab) => void }) {
  const [history, setHistory] = useState<any[]>(() => {
    try { return JSON.parse(localStorage.getItem("lucklab-history") || "[]"); } catch { return []; }
  });
  const [favs, setFavs] = useState<string[]>(() => {
    try { return JSON.parse(localStorage.getItem("lucklab-favs") || "[]"); } catch { return []; }
  });
  const [filter, setFilter] = useState("all");
  const [msg, setMsg] = useState("");
  const saveHistory = (next: any[]) => {
    setHistory(next); localStorage.setItem("lucklab-history", JSON.stringify(next));
  };
  const saveFavs = (next: string[]) => {
    setFavs(next); localStorage.setItem("lucklab-favs", JSON.stringify(next));
  };
  const exportData = () => {
    const payload = JSON.stringify(
      { version: 1, exportedAt: new Date().toISOString(), history, favs }, null, 1);
    const url = URL.createObjectURL(new Blob([payload], { type: "application/json" }));
    const a = document.createElement("a");
    a.href = url; a.download = "lucklab-backup.json"; a.click();
    URL.revokeObjectURL(url);
    setMsg("已导出备份 JSON。");
  };
  const importData = (file: File) => {
    file.text().then((text) => {
      try {
        const d = JSON.parse(text);
        if (d.version !== 1 || !Array.isArray(d.history) || !Array.isArray(d.favs))
          throw new Error("格式不支持");
        const seen = new Set(history.map((h: any) => h.time + h.combos?.[0]));
        const merged = [...history,
          ...d.history.filter((h: any) => !seen.has(h.time + h.combos?.[0]))].slice(0, 50);
        saveHistory(merged);
        saveFavs([...new Set([...favs, ...d.favs])]);
        setMsg(`导入完成：历史 ${merged.length} 条，收藏 ${new Set([...favs, ...d.favs]).size} 组（重复已跳过，未覆盖现有记录）。`);
      } catch {
        setMsg("导入失败：文件格式不正确，现有记录未改动。");
      }
    });
  };
  const shown = history.filter((h: any) =>
    filter === "all" || h.lottery === filter || h.model === filter);
  return (
    <>
      <div className="card">
        <div className="kicker">我的研究记录</div>
        <div className="row">
          <span>生成历史 <b className="num">{history.length}</b> 条</span>
          <span>收藏 <b className="num">{favs.length}</b> 组</span>
        </div>
        <div className="sub" style={{ marginTop: 8 }}>
          记录保存在本机浏览器。导出备份后换设备可导入恢复，导入不会覆盖现有记录。
        </div>
        <div className="row" style={{ gap: 8, marginTop: 8 }}>
          <button className="chip" onClick={exportData}>导出备份</button>
          <label className="chip" style={{ cursor: "pointer" }}>
            导入备份
            <input type="file" accept="application/json" style={{ display: "none" }}
              onChange={(e) => { const f = e.target.files?.[0]; if (f) importData(f); }} />
          </label>
          <button className="chip" onClick={() => go("gen")}>去选号</button>
        </div>
        {msg && <div className="sub" style={{ marginTop: 8 }}>{msg}</div>}
      </div>
      <div className="card">
        <div className="kicker">生成历史</div>
        <div className="chips" style={{ marginBottom: 8 }}>
          {["all", "双色球", "大乐透", "M11", "M01-TOP"].map((f) => (
            <button key={f} className={"chip" + (filter === f ? " on" : "")}
              onClick={() => setFilter(f)}>{f === "all" ? "全部" : f}</button>
          ))}
        </div>
        {shown.length === 0 && <div className="sub">暂无记录，去选号生成第一组吧。</div>}
        {shown.map((h: any, i: number) => (
          <div className="sub" key={i}>
            {h.time} · {h.lottery} 第 {h.targetIssue} 期 · {h.model} v{h.version}
            <br />{h.combos.join("；")}
            {" "}<button className="chip" onClick={() =>
              saveHistory(history.filter((x: any) => x !== h))}>删除</button>
          </div>
        ))}
        {history.length > 0 && (
          <button className="chip" onClick={() => saveHistory([])}>清空全部历史</button>
        )}
      </div>
      <div className="card">
        <div className="kicker">收藏中心</div>
        {favs.length === 0 && <div className="sub">暂无收藏，在选号结果里点 ☆ 收藏。</div>}
        {favs.map((f, i) => (
          <div className="sub" key={i}>{f}{" "}
            <button className="chip" onClick={() =>
              saveFavs(favs.filter((x) => x !== f))}>删除</button>
          </div>
        ))}
      </div>
      <div className="card">
        <div className="kicker">关于彩选号</div>
        <div className="sub" style={{ marginBottom: 0 }}>
          个人彩票数据研究实验室。正式选号只用 M11 均匀随机；
          研究模型未证明具有预测优势，评分不是中奖概率。购彩请量力而行。
        </div>
      </div>
    </>
  );
}

function Home({ data, draws, go }: { data: Data; draws: Record<LotteryCode, Draw[]>; go: (t: Tab) => void }) {
  const [recentGen] = useState<any>(() => {
    try { return JSON.parse(localStorage.getItem("lucklab-history") || "[]")[0] ?? null; }
    catch { return null; }
  });
  const regs = (data.predictionRegistry?.events ?? [])
    .filter((e: any) => e.eventType === "registration");
  const settledIds = new Set((data.predictionRegistry?.events ?? [])
    .filter((e: any) => e.eventType === "settlement").map((e: any) => e.registrationId));
  const pending = regs.filter((e: any) => !settledIds.has(e.id));
  const quickPick = (code: LotteryCode) => {
    try { localStorage.setItem("lucklab-gen-code", code); } catch {}
    go("gen");
  };
  return (
    <>
      <div className="card">
        <div className="kicker">今日入口</div>
        <div className="row" style={{ gap: 8 }}>
          <button className="btn" style={{ flex: 1 }} onClick={() => quickPick("ssq")}>双色球快速选号</button>
          <button className="btn" style={{ flex: 1 }} onClick={() => quickPick("dlt")}>大乐透快速选号</button>
        </div>
        <div className="sub" style={{ marginTop: 8, marginBottom: 0 }}>
          默认使用 M11 均匀随机正式引擎；研究模型可在选号页主动切换。
        </div>
      </div>
      {(["ssq", "dlt"] as LotteryCode[]).map((code) => {
        const list = draws[code], last = list[list.length - 1];
        return (
          <div className="card" key={code} onClick={() => go(code)} style={{ cursor: "pointer" }}>
            <div className="kicker">{RULES[code].name} · 第 {last.issue} 期</div>
            <Balls main={last.main} special={last.special} />
            <div className="sub" style={{ marginTop: 12, marginBottom: 0 }}>
              {last.date} 开奖 · 历史 {list.length} 期 · 下一期 {Number(last.issue) + 1} · 点按查看统计
            </div>
          </div>
        );
      })}
      <div className="card" onClick={() => go("gen")} style={{ cursor: "pointer" }}>
        <div className="kicker">当前模型</div>
        <div className="row">
          <span><strong>M11 · 均匀随机正式引擎</strong></span>
          <span className="tag">正式引擎</span>
        </div>
        <div className="sub" style={{ marginTop: 8, marginBottom: 0 }}>
          {pending.length > 0
            ? `预测登记簿 ${pending.length} 期待结算（${pending.map((e: any) =>
                `${e.lottery === "ssq" ? "双色球" : "大乐透"} ${e.targetIssue}`).join("、")}）· 点按查看`
            : "暂无待结算登记 · 点按生成"}
        </div>
      </div>
      <div className="card" onClick={() => go("data")} style={{ cursor: "pointer" }}>
        <div className="kicker">模型竞技摘要</div>
        <div className="sub" style={{ marginBottom: 0 }}>
          Champion：无 · Baseline：M11 / M0 · Challenger：M1–M7
          <br />没有任何模型稳定优于随机 · 点按查看竞技场与倒推明细
        </div>
      </div>
      <div className="card" onClick={() => go("gen")} style={{ cursor: "pointer" }}>
        <div className="kicker">最近生成</div>
        {recentGen ? (
          <div className="sub" style={{ marginBottom: 0 }}>
            {recentGen.time} · {recentGen.lottery} 第 {recentGen.targetIssue} 期 ·
            {" "}{recentGen.model} v{recentGen.version}
            <br />{recentGen.combos[0]}{recentGen.combos.length > 1
              ? ` 等 ${recentGen.combos.length} 组` : ""}
          </div>
        ) : (
          <div className="sub" style={{ marginBottom: 0 }}>
            本机暂无生成记录 · 点按去生成第一组
          </div>
        )}
      </div>
      <div className="card">
        <div className="kicker">回测结论</div>
        <div className="verdict">
          M1–M10 已完成严格滚动回测与历史锁定集评价，没有模型证明具有预测优势。
          正式选号引擎只采用 M11 均匀随机；研究模型仅保留复盘，并明确标记未证明优势。
        </div>
      </div>
      <div className="card">
        <h2>数据状态</h2>
        <div className="sub">双源逐期核验一致 · 待审核 0 期 · 数据生成于 {data.generatedAt.slice(0, 10)}</div>
        <div className="row">
          <span>双色球 <b className="num">{draws.ssq.length}</b> 期</span>
          <span>大乐透 <b className="num">{draws.dlt.length}</b> 期</span>
        </div>
      </div>
      <p className="disclaimer">
        彩选号是个人数据研究工具，不预测中奖。任何合法组合的理论中奖概率相同；
        本站评分是相对排序，不是概率。购彩请量力而行。
      </p>
    </>
  );
}

function LotteryPage({ code, draws }: { code: LotteryCode; draws: Draw[] }) {
  const rule = RULES[code];
  const [window_, setWindow] = useState(100);
  const freq = useMemo(() => frequencies(draws, rule, "main"), [draws, rule]);
  const omit = useMemo(() => omissions(draws, rule, "main"), [draws, rule]);
  const summary = useMemo(() => structureSummary(draws.slice(-window_), rule), [draws, rule, window_]);
  const uni = useMemo(() => {
    const slice = draws.slice(-window_);
    return uniformityTest(slice, rule, "main");
  }, [draws, rule, window_]);
  const values = freq.map((f) =>
    window_ === 0 ? f.total : (f.windows as any)[window_]);
  const max = Math.max(...values);
  const expected = (window_ === 0 ? draws.length : window_) * rule.mainCount / rule.mainMax;
  const longestOmit = [...omit].sort((a, b) => b.current - a.current).slice(0, 5);
  const recent = draws.slice(-8).reverse();

  return (
    <>
      <div className="card">
        <div className="kicker">{rule.name}</div>
        <h2>号码频率</h2>
        <div className="sub">
          理论期望 {expected.toFixed(1)} 次/号 · 均匀性检验 p={uni.pValue.toFixed(3)}
          （p 越小越偏离均匀；小样本波动属正常）
        </div>
        <div className="chips">
          {[100, 300, 0].map((w) => (
            <button key={w} className={"chip" + (window_ === w ? " on" : "")}
              onClick={() => setWindow(w)}>{w === 0 ? "全历史" : `近${w}期`}</button>
          ))}
        </div>
        <div className="bars">
          {values.map((v, i) => (
            <div className="bar-col" key={i} title={`${fmt(i + 1)}: ${v}次`}>
              <div className={"bar" + (v >= expected * 1.25 ? " hot" : "")}
                style={{ height: `${Math.max(3, (v / max) * 92)}px` }} />
              <span className="bar-lab">{i + 1}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="grid2">
        <div className="card">
          <h2>当前遗漏最长</h2>
          <div className="sub">遗漏长不代表下期更可能出现</div>
          {longestOmit.map((o) => (
            <div className="row" key={o.number} style={{ padding: "6px 0" }}>
              <span className="ball sm">{fmt(o.number)}</span>
              <span className="num">{o.current} 期</span>
              <span className="muted small">平均 {o.average.toFixed(1)}</span>
            </div>
          ))}
        </div>
        <div className="card">
          <h2>结构概览</h2>
          <div className="sub">{window_ === 0 ? "全历史" : `近${window_}期`} · {summary.draws} 期样本</div>
          <table><tbody>
            <tr><td>和值均值</td><td className="num">{summary.sumMean.toFixed(1)}</td></tr>
            <tr><td>含连号</td><td className="num">{(summary.withConsecutive / summary.draws * 100).toFixed(1)}%</td></tr>
            <tr><td>与上期重号</td><td className="num">{(summary.withRepeat / summary.draws * 100).toFixed(1)}%</td></tr>
            <tr><td>平均重号</td><td className="num">{summary.repeatMean.toFixed(2)}</td></tr>
          </tbody></table>
        </div>
      </div>

      <div className="card">
        <h2>最近开奖</h2>
        <div className="sub">共 {draws.length} 期历史数据</div>
        {recent.map((d) => (
          <div className="row" key={d.issue} style={{ padding: "8px 0", borderBottom: "1px solid var(--line)" }}>
            <span className="muted small num">{d.issue}<br />{d.date}</span>
            <Balls main={d.main} special={d.special} sm />
          </div>
        ))}
      </div>
    </>
  );
}

const STATUS_LABEL: Record<string, string> = {
  official: "正式引擎", baseline: "随机基准", research: "研究模型 · 未证明优势",
};

function backtestOf(data: Data, modelId: string, lotteryId: number) {
  return (data.backtest ?? []).find(
    (b: any) => b.model_code === modelId && b.lottery_id === lotteryId);
}

function ModelPicker({ data, current, onPick, onProfile, onClose }: {
  data: Data; current: string;
  onPick: (id: string) => void; onProfile: (id: string) => void; onClose: () => void;
}) {
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("all");
  const profiles = data.modelProfiles ?? { categories: [], models: [] };
  const catLabel = (id: string) =>
    profiles.categories.find((c: any) => c.id === id)?.label ?? id;
  const list = profiles.models.filter((m: any) =>
    (cat === "all" || m.model_type === cat) &&
    (m.model_id + m.model_name + m.one_liner).toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <strong>选择模型</strong>
          <button className="sheet-close" onClick={onClose} aria-label="关闭">✕</button>
        </div>
        <input className="sheet-search" placeholder="搜索模型编号或名称"
          value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="chips">
          <button className={"chip" + (cat === "all" ? " on" : "")}
            onClick={() => setCat("all")}>全部</button>
          {profiles.categories.map((c: any) => (
            <button key={c.id} className={"chip" + (cat === c.id ? " on" : "")}
              onClick={() => setCat(c.id)}>{c.label}</button>
          ))}
        </div>
        {list.length === 0 && <div className="sub">该分类暂无模型，后续新模型会在此接入。</div>}
        {list.map((m: any) => {
          const bt = backtestOf(data, m.model_id, 1);
          return (
            <div className="model-card" key={m.model_id}>
              <div className="row" style={{ justifyContent: "space-between" }}>
                <strong>{m.model_name}</strong>
                <span className="tag">{STATUS_LABEL[m.status] ?? m.status}</span>
              </div>
              <div className="sub">{m.one_liner}</div>
              <div className="sub">{m.model_id} · v{m.model_version} · {catLabel(m.model_type)} · 支持双色球 / 大乐透</div>
              <div className="sub">
                {bt
                  ? `双色球倒推 ${bt.periods} 期 · 平均红球命中 ${bt.avg_main_hits.toFixed(3)} · 随机基准百分位 ${Math.round(bt.baseline_percentile * 100)}% · ${bt.conclusion}`
                  : m.model_id === "M11"
                    ? "正式引擎以预测登记簿前瞻验证，不做历史倒推成绩宣传。"
                    : "暂无历史倒推成绩。"}
              </div>
              <div className="row" style={{ gap: 8, marginTop: 8 }}>
                <button className="chip" onClick={() => onProfile(m.model_id)}>查看详情</button>
                <button className={"chip" + (current === m.model_id ? " on" : "")}
                  onClick={() => onPick(m.model_id)}>
                  {current === m.model_id ? "使用中" : "使用模型"}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function ModelProfile({ data, modelId, onPick, onClose }: {
  data: Data; modelId: string; onPick: (id: string) => void; onClose: () => void;
}) {
  const [pro, setPro] = useState(false);
  const m = (data.modelProfiles?.models ?? []).find((x: any) => x.model_id === modelId);
  if (!m) return null;
  const catLabel = data.modelProfiles?.categories.find(
    (c: any) => c.id === m.model_type)?.label ?? m.model_type;
  const btSsq = backtestOf(data, modelId, 1);
  const btDlt = backtestOf(data, modelId, 2);
  const perf = (bt: any, name: string) => bt ? (
    <div className="sub" key={name}>
      {name}：倒推 {bt.periods} 期 / {bt.tickets} 注 · 平均主区命中 {bt.avg_main_hits.toFixed(3)}
      · 随机基准百分位 {Math.round(bt.baseline_percentile * 100)}% · {bt.conclusion}
    </div>
  ) : <div className="sub" key={name}>{name}：暂无历史倒推成绩。</div>;
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <strong>MODEL PROFILE</strong>
          <button className="sheet-close" onClick={onClose} aria-label="关闭">✕</button>
        </div>
        <h2 style={{ margin: "4px 0" }}>{m.model_id} · {m.model_name}</h2>
        <div className="sub">
          v{m.model_version} · {catLabel} · {STATUS_LABEL[m.status] ?? m.status}
          · 支持双色球 / 大乐透 · 发布 {m.created_at}
        </div>
        <p className="profile-p">{m.model_description}</p>
        <div className="chips" style={{ marginBottom: 8 }}>
          <button className={"chip" + (!pro ? " on" : "")} onClick={() => setPro(false)}>新手模式</button>
          <button className={"chip" + (pro ? " on" : "")} onClick={() => setPro(true)}>专业模式</button>
        </div>
        {m.generation_basis && (
          <>
            <div className="kicker">生成参考依据</div>
            <p className="profile-p">{m.generation_basis}</p>
          </>
        )}
        {pro && <><div className="kicker">RESEARCH FOUNDATION</div>
        <p className="profile-p"><strong>已有理论：</strong>{m.research_basis.theory}</p>
        <p className="profile-p"><strong>历史观察：</strong>{m.research_basis.observation}</p>
        <p className="profile-p"><strong>模型假设：</strong>{m.research_basis.hypothesis}</p>
        <p className="profile-p"><strong>未验证推测：</strong>{m.research_basis.unverified}</p></>}
        <div className="kicker">INFERENCE LOGIC</div>
        <ol className="profile-ol">
          {m.inference_logic.map((s: string, i: number) => <li key={i}>{s}</li>)}
        </ol>
        {pro && m.parameter_schema.length > 0 && (
          <>
            <div className="kicker">参数</div>
            {m.parameter_schema.map((p: any) => (
              <div className="sub" key={p.name}>{p.label}：默认 {p.default}</div>
            ))}
          </>
        )}
        <div className="kicker">数据使用</div>
        <p className="profile-p">{m.data_usage}</p>
        <div className="kicker">HISTORICAL PERFORMANCE</div>
        {modelId === "M11"
          ? <div className="sub">正式引擎不以历史倒推宣传成绩，以预测登记簿逐期前瞻结算为准。</div>
          : modelId === "M01-TOP"
          ? <div className="sub">
              阶段 B 严格倒推（Top-5）：双色球全程 3046 期平均主区命中 1.113
              （理论 1.091），锁定集 746 期 1.102，超额 +0.012，Holm p=1.000；
              大乐透全程 2466 期 0.763（理论 0.714），锁定集 666 期 0.668，
              超额 -0.047。结论：未证明具有预测优势。
            </div>
          : <>{perf(btSsq, "双色球")}{perf(btDlt, "大乐透")}</>}
        <div className="kicker">优势与局限</div>
        {m.strengths.map((s: string, i: number) => <div className="sub" key={"s" + i}>＋ {s}</div>)}
        {m.limitations.map((s: string, i: number) => <div className="sub" key={"l" + i}>－ {s}</div>)}
        <button className="btn" style={{ marginTop: 16 }} onClick={() => onPick(modelId)}>
          使用 {m.model_id} 生成
        </button>
      </div>
    </div>
  );
}

function Generate({ data, draws }: { data: Data; draws: Record<LotteryCode, Draw[]> }) {
  const [code, setCode] = useState<LotteryCode>(() => {
    try { return localStorage.getItem("lucklab-gen-code") === "dlt" ? "dlt" : "ssq"; }
    catch { return "ssq"; }
  });
  const [model, setModel] = useState("M11");
  const [pickerOpen, setPickerOpen] = useState(false);
  const [mode, setMode] = useState<"quick" | "model" | "compare">("quick");
  const [profileId, setProfileId] = useState<string | null>(null);
  const [animateGen, setAnimateGen] = useState(false);
  const [seed, setSeed] = useState(20261228);
  const [count, setCount] = useState(5);
  const [params, setParams] = useState<Record<string, number>>({});
  const [copied, setCopied] = useState("");
  const [history, setHistory] = useState<any[]>(() => {
    try { return JSON.parse(localStorage.getItem("lucklab-history") || "[]"); } catch { return []; }
  });
  const [favs, setFavs] = useState<string[]>(() => {
    try { return JSON.parse(localStorage.getItem("lucklab-favs") || "[]"); } catch { return []; }
  });
  const cands: Candidate[] = useMemo(
    () => generateWithModel(model, draws[code], RULES[code], count, seed, params),
    [draws, code, model, seed, count, params]);
  const last = draws[code][draws[code].length - 1];
  const registryEvents = data.predictionRegistry?.events ?? [];
  const settledIds = new Set(
    registryEvents.filter((e) => e.eventType === "settlement").map((e) => e.registrationId));
  const pendingRegistration = [...registryEvents].reverse().find(
    (e) => e.eventType === "registration" && e.lottery === code && !settledIds.has(e.id));
  const settledRegistrations = registryEvents.filter(
    (e) => e.eventType === "settlement" && e.lottery === code).length;

  const PARAM_FIELDS: Record<string, { name: string; label: string; def: number; step: number }[]> = {
    M2: [{ name: "halfLife", label: "半衰期（期）", def: 100, step: 10 }],
    M3: [{ name: "cap", label: "遗漏比上限", def: 3, step: 0.5 }],
    M6: [{ name: "simulations", label: "模拟组数", def: 20000, step: 5000 }],
    M7: [
      { name: "wFreq", label: "频率权重", def: 0.3, step: 0.1 },
      { name: "wRecent", label: "近期权重", def: 0.3, step: 0.1 },
      { name: "wOmission", label: "遗漏权重", def: 0.2, step: 0.1 },
      { name: "wStructure", label: "结构权重", def: 0.2, step: 0.1 },
    ],
  };
  const comboText = (c: Candidate) =>
    c.main.map(fmt).join(" ") + " + " + c.special.map(fmt).join(" ");
  const copyText = async (text: string, tag: string) => {
    try { await navigator.clipboard.writeText(text); }
    catch {
      const ta = document.createElement("textarea");
      ta.value = text; document.body.appendChild(ta); ta.select();
      document.execCommand("copy"); ta.remove();
    }
    setCopied(tag); setTimeout(() => setCopied(""), 1500);
  };
  const toggleFav = (key: string) => {
    const next = favs.includes(key) ? favs.filter((f) => f !== key) : [...favs, key];
    setFavs(next); localStorage.setItem("lucklab-favs", JSON.stringify(next));
  };

  return (
    <>
      <div className="card">
        <div className="kicker">M11 预测登记簿</div>
        <h2>{RULES[code].name}正式登记</h2>
        {pendingRegistration ? (
          <>
            <div className="sub">
              第 {pendingRegistration.targetIssue} 期 · 开奖前登记 · 已结算 {settledRegistrations} 期<br />
              登记时间 {pendingRegistration.registeredAt} · 哈希 {pendingRegistration.eventHash.slice(0, 12)}…
            </div>
            {pendingRegistration.candidates.map((c: any, i: number) => (
              <div className="cand" key={i}>
                <Balls main={c.main} special={c.special} />
                <div className="cand-meta">
                  <span>M11 v{pendingRegistration.modelVersion}</span>
                  <span>均匀概率 1/{Math.round(uniformCombinationCount(RULES[code])).toLocaleString()}</span>
                  <span>待开奖结算</span>
                </div>
              </div>
            ))}
          </>
        ) : (
          <div className="sub">暂无待结算登记；自动更新会在开奖后结算并登记下一期。</div>
        )}
      </div>
      {(() => {
        const rev = data.researchRegistry ?? [];
        const settled = new Set(rev.filter((e: any) =>
          e.eventType === "research-settlement").map((e: any) => e.registrationId));
        const pend = [...rev].reverse().find((e: any) =>
          e.eventType === "research-registration" && e.lottery === code && !settled.has(e.id));
        if (!pend) return null;
        return (
          <div className="card">
            <div className="kicker">M01-TOP 研究登记（前瞻验证）</div>
            <div className="sub">
              第 {pend.targetIssue} 期 Top-5 · 开奖前登记 · {pend.coverage} ·
              研究模型，未证明具有预测优势<br />
              登记时间 {pend.registeredAt} · 哈希 {pend.eventHash.slice(0, 12)}…
            </div>
            {pend.candidates.map((c: any, i: number) => (
              <div className="cand" key={i}>
                <Balls main={c.main} special={c.special} />
                <div className="cand-meta">
                  <span>#{i + 1} · M01-TOP v{pend.modelVersion}</span>
                  <span>评分 {c.score}</span>
                  <span>待开奖结算</span>
                </div>
              </div>
            ))}
          </div>
        );
      })()}
      <div className="card">
        <div className="chips" style={{ marginBottom: 12 }}>
          {(["ssq", "dlt"] as LotteryCode[]).map((c) => (
            <button key={c} className={"chip" + (code === c ? " on" : "")}
              onClick={() => { setCode(c); setAnimateGen(false); }}>{RULES[c].name}</button>
          ))}
        </div>
        <div className="kicker">候选生成</div>
        <h2>{RULES[code].name} · 第 {Number(last.issue) + 1} 期</h2>
        <div className="sub">
          {model === "M11"
            ? `正式引擎：全部合法组合等概率 · 本次种子 ${seed} · 临时生成不写入登记簿`
            : `研究模型：训练数据全历史 ${draws[code].length} 期 · 种子 ${seed} · 未证明具有预测优势，评分不是中奖概率`}
        </div>
        <div className="chips" style={{ marginTop: 8 }}>
          {([["quick", "快速选号"], ["model", "选择模型"], ["compare", "多模型比较"]] as const).map(([v, label]) => (
            <button key={v} className={"chip" + (mode === v ? " on" : "")}
              onClick={() => {
                setMode(v); setAnimateGen(false);
                if (v === "quick") setModel("M11");
              }}>{label}</button>
          ))}
        </div>
        {mode === "compare" && (
          <div style={{ marginTop: 12 }}>
            {["M11", "M01-TOP", "M7"].map((mid) => {
              const cs = generateWithModel(mid, draws[code], RULES[code], 1, seed, {});
              const prof = (data.modelProfiles?.models ?? []).find((m: any) => m.model_id === mid);
              return (
                <div className="cand" key={mid}>
                  <Balls main={cs[0].main} special={cs[0].special} />
                  <div className="cand-meta">
                    <span>{prof?.model_name ?? mid}（{mid}）</span>
                    <span>{mid === "M11" ? "正式引擎 · 等概率"
                      : mid === "M01-TOP" ? `评分最高 · ${cs[0].score} 分`
                      : `综合评分 · ${cs[0].score} 分`}</span>
                  </div>
                </div>
              );
            })}
            <div className="sub">同一期三种口径并排：随机等概率、评分最高、综合评分取优。
              研究模型未证明具有预测优势，评分不是中奖概率。</div>
          </div>
        )}
        <button className="model-selector" onClick={() => setPickerOpen(true)}>
          <span>
            <strong>{model}</strong>
            {" · "}{(data.modelProfiles?.models ?? []).find((m: any) => m.model_id === model)?.model_name ?? ""}
          </span>
          <span className="tag">{model === "M11" ? "正式引擎" : "研究模型 · 未证明优势"} ▾</span>
        </button>
        <div className="chips" style={{ marginTop: 10 }}>
          {[1, 5, 10].map((n) => (
            <button key={n} className={"chip" + (count === n ? " on" : "")}
              onClick={() => { setCount(n); setAnimateGen(false); }}>{n} 组</button>
          ))}
          <button className="chip" onClick={() =>
            copyText(cands.map(comboText).join("\n"), "all")}>
            {copied === "all" ? "已复制 ✓" : "复制全部"}
          </button>
        </div>
        {(PARAM_FIELDS[model] ?? []).length > 0 && (
          <div className="param-grid">
            {PARAM_FIELDS[model].map((f) => (
              <label key={f.name} className="param-field">
                <span>{f.label}</span>
                <input type="number" step={f.step} min={0}
                  value={params[f.name] ?? f.def}
                  onChange={(e) => {
                    setAnimateGen(false);
                    setParams({ ...params, [f.name]: Number(e.target.value) });
                  }} />
              </label>
            ))}
          </div>
        )}
        {cands.map((c, i) => {
          const key = `${code}-${c.main.join("-")}+${c.special.join("-")}`;
          return (
            <div className="cand" key={`${seed}-${model}-${i}`}>
              <div className="row">
                <Balls main={c.main} special={c.special} animate={animateGen && model !== "M01-TOP"} />
              </div>
              <div className="cand-meta">
                {c.score === null ? <span className="score">均匀随机</span> : <span className="score">评分 {c.score}</span>}
                <span>奇偶 {c.structure.odd}:{c.structure.even}</span>
                <span>大小 {c.structure.big}:{c.structure.small}</span>
                <span>和值 {c.structure.sum}</span>
                <span>分区 {c.structure.zoneCounts.join("-")}</span>
                <span>{c.modelCode} v{c.modelVersion}</span>
                <button className="meta-btn" onClick={() => copyText(comboText(c), key)}>
                  {copied === key ? "已复制 ✓" : "复制"}
                </button>
                <button className={"meta-btn" + (favs.includes(key) ? " on" : "")}
                  onClick={() => toggleFav(key)}>
                  {favs.includes(key) ? "★ 已收藏" : "☆ 收藏"}
                </button>
              </div>
            </div>
          );
        })}
        <div style={{ marginTop: 18 }}>
          <button className="btn" onClick={() => {
            const values = new Uint32Array(1);
            crypto.getRandomValues(values);
            const newSeed = values[0];
            const fresh = generateWithModel(model, draws[code], RULES[code], count, newSeed, params);
            const entry = {
              time: new Date().toLocaleString("zh-CN", { hour12: false }),
              lottery: RULES[code].name, model,
              version: fresh[0]?.modelVersion ?? "",
              targetIssue: Number(last.issue) + 1,
              combos: fresh.map(comboText),
            };
            const next = [entry, ...history].slice(0, 20);
            setHistory(next);
            localStorage.setItem("lucklab-history", JSON.stringify(next));
            setAnimateGen(model !== "M01-TOP");
            setSeed(newSeed);
          }}>
            {model === "M11" ? "重新随机生成（不登记）"
              : model === "M01-TOP" ? "评分排序（确定性结果，重新计算不变）"
              : "重新生成研究候选"}
          </button>
        </div>
      </div>
      {history.length > 0 && (
        <div className="card">
          <div className="row" style={{ justifyContent: "space-between" }}>
            <div className="kicker">生成历史（本机）</div>
            <button className="chip" onClick={() => {
              setHistory([]); localStorage.removeItem("lucklab-history");
            }}>清空</button>
          </div>
          {history.map((h: any, i: number) => (
            <div className="history-item" key={i}>
              <div className="sub">
                {h.time} · {h.lottery} 第 {h.targetIssue} 期 · {h.model} v{h.version}
              </div>
              {h.combos.map((t: string, j: number) => (
                <div className="history-combo" key={j}>{t}</div>
              ))}
            </div>
          ))}
        </div>
      )}
      {pickerOpen && (
        <ModelPicker data={data} current={model}
          onPick={(id) => { setModel(id); setAnimateGen(false); setPickerOpen(false); }}
          onProfile={(id) => setProfileId(id)}
          onClose={() => setPickerOpen(false)} />
      )}
      {profileId && (
        <ModelProfile data={data} modelId={profileId}
          onPick={(id) => { setModel(id); setAnimateGen(false); setProfileId(null); setPickerOpen(false); }}
          onClose={() => setProfileId(null)} />
      )}
      <p className="disclaimer">
        M11 是唯一正式引擎。研究策略未证明具有预测优势，仅供复盘；
        每注合法组合的理论中奖概率相同，临时生成不会改变已登记预测。
      </p>
    </>
  );
}

function Arena({ data }: { data: Data }) {
  const [detail, setDetail] = useState<any>(null);
  const [code, setCode] = useState<LotteryCode>("ssq");
  useEffect(() => {
    fetch("data/backtest-detail.json").then((r) => r.json()).then(setDetail)
      .catch(() => setDetail(null));
  }, []);
  const rows = data.backtest
    .filter((b) => b.lottery_id === (code === "ssq" ? 1 : 2))
    .map((b) => {
      let seg = "";
      try {
        const d = JSON.parse(b.detail_json);
        const pre = d.segments.pre, post = d.segments.post;
        seg = `${(pre.mainHitsSum / pre.tickets).toFixed(3)} → ${(post.mainHitsSum / post.tickets).toFixed(3)}`;
      } catch { seg = "—"; }
      return { ...b, seg,
        near300: detail?.windows?.[code]?.[b.model_code]?.avgMainHits?.["300"] };
    })
    .sort((a, b) => b.avg_main_hits - a.avg_main_hits);
  return (
    <div className="card">
      <div className="kicker">MODEL ARENA</div>
      <h2>模型竞技场</h2>
      <div className="sub">
        同一测试期、同一注数、同一标准。分级：Baseline = M11 正式引擎与 M0 随机对照；
        Challenger = M1–M7 与 M01-TOP 研究模型；Champion = 无（没有任何模型稳定优于随机，
        不因单次高命中自动选冠军）。
      </div>
      <div className="chips">
        {(["ssq", "dlt"] as LotteryCode[]).map((c) => (
          <button key={c} className={"chip" + (code === c ? " on" : "")}
            onClick={() => setCode(c)}>{RULES[c].name}</button>
        ))}
      </div>
      <table>
        <thead><tr>
          <th>模型</th><th>分级</th><th>全程平均</th><th>近300期</th>
          <th>随机百分位</th><th>2014年前→后</th>
        </tr></thead>
        <tbody>
          {data.m01TopSummary && (() => {
            const L = data.m01TopSummary.lotteries[code];
            const seg = `${L.pre2014.byK["5"].avgMainHits.toFixed(3)} → ${L.post2014.byK["5"].avgMainHits.toFixed(3)}`;
            return (
              <tr key="M01-TOP">
                <td>M01-TOP</td>
                <td className="small">Challenger</td>
                <td className="num">{L.full.byK["5"].avgMainHits.toFixed(3)}</td>
                <td className="num">—</td>
                <td className="num">—</td>
                <td className="num">{seg}</td>
              </tr>
            );
          })()}
          {rows.map((b) => (
            <tr key={b.model_code}>
              <td>{b.model_code}</td>
              <td className="small">{b.model_code === "M0" ? "Baseline" : "Challenger"}</td>
              <td className="num">{b.avg_main_hits.toFixed(3)}</td>
              <td className="num">{b.near300 ? b.near300.toFixed(3) : "—"}</td>
              <td className="num">{Math.round(b.baseline_percentile * 100)}%</td>
              <td className="num">{b.seg}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="disclaimer">
        M01-TOP 为 Top-5 口径，锁定集结论未证明优势。结论：无模型稳定超过随机基准。{code === "dlt"
          ? "大乐透 M7 全程百分位 100% 来自 2014 年前早期偏差，2014 年后低于理论值。"
          : "双色球各模型百分位分布与随机一致，M6 描述性最高但未通过显著性检验。"}
        正式选号继续使用 M11 均匀随机 + 预测登记簿前瞻验证。
      </p>
    </div>
  );
}

function HitTracker() {
  const [detail, setDetail] = useState<any>(null);
  const [code, setCode] = useState<LotteryCode>("ssq");
  const [model, setModel] = useState("M7");
  const [shown, setShown] = useState(10);
  useEffect(() => {
    fetch("data/backtest-detail.json").then((r) => r.json()).then(setDetail)
      .catch(() => setDetail(null));
  }, []);
  if (!detail) return (
    <div className="card"><div className="kicker">HISTORICAL HIT TRACKER</div>
      <div className="sub">历史倒推明细加载中…</div></div>
  );
  const win = detail.windows[code][model];
  const recent = detail.recent[code];
  const rows = recent.issues.map((iss: any, i: number) => ({
    issue: iss[0], date: iss[1], main: iss[2], special: iss[3],
    preds: recent.models[model][i],
  })).reverse();
  return (
    <div className="card">
      <div className="kicker">HISTORICAL HIT TRACKER</div>
      <h2>历史倒推逐期明细</h2>
      <div className="sub">
        每期只用此前数据生成 5 组，与真实开奖比对；种子协议与回测一致并逐期校验。
        明细展示最近 {detail.protocol.recentPeriods} 期。
      </div>
      <div className="chips">
        {(["ssq", "dlt"] as LotteryCode[]).map((c) => (
          <button key={c} className={"chip" + (code === c ? " on" : "")}
            onClick={() => { setCode(c); setShown(10); }}>{RULES[c].name}</button>
        ))}
      </div>
      <div className="chips">
        {Object.keys(detail.windows[code]).map((m) => (
          <button key={m} className={"chip" + (model === m ? " on" : "")}
            onClick={() => { setModel(m); setShown(10); }}>{m}</button>
        ))}
      </div>
      <div className="sub" style={{ margin: "10px 0" }}>
        {model} 平均主区命中：近30期 {win.avgMainHits["30"].toFixed(3)} ·
        近50期 {win.avgMainHits["50"].toFixed(3)} · 近100期 {win.avgMainHits["100"].toFixed(3)} ·
        近300期 {win.avgMainHits["300"].toFixed(3)} · 全程 {win.avgMainHits.all.toFixed(3)}
        （{win.periods} 期）
      </div>
      {rows.slice(0, shown).map((r: any) => (
        <div className="history-item" key={r.issue}>
          <div className="sub">第 {r.issue} 期 · {r.date} · {model} 预测 vs 实际</div>
          <div className="row" style={{ margin: "6px 0" }}>
            <Balls main={r.main} special={r.special} sm />
            <span className="tag">实际开奖</span>
          </div>
          {r.preds.map((pr: any, j: number) => {
            const mh = pr[0].filter((n: number) => r.main.includes(n)).length;
            const sh = pr[1].filter((n: number) => r.special.includes(n)).length;
            return (
              <div className="row" key={j} style={{ margin: "4px 0" }}>
                <Balls main={pr[0]} special={pr[1]} sm
                  hits={{ main: r.main, special: r.special }} />
                <span className="sub">中 {mh}+{sh}</span>
              </div>
            );
          })}
        </div>
      ))}
      {shown < rows.length && (
        <button className="btn" style={{ marginTop: 14 }}
          onClick={() => setShown(shown + 20)}>显示更多（已显示 {shown} / {rows.length} 期）</button>
      )}
    </div>
  );
}

function Admin({ data, draws }: { data: Data; draws: Record<LotteryCode, Draw[]> }) {
  const events = data.predictionRegistry?.events ?? [];
  const regs = events.filter((e: any) => e.eventType === "registration");
  const settled = events.filter((e: any) => e.eventType === "settlement");
  const models = data.modelProfiles?.models ?? [];
  const log = data.updateLog;
  const row = (k: string, v: string) => (
    <div className="row admin-row" key={k}><span className="sub">{k}</span><span>{v}</span></div>
  );
  return (
    <div className="card">
      <div className="kicker">彩选号 ADMIN · 只读</div>
      <h2>管理后台总览</h2>
      <div className="sub">
        静态站只读后台：展示真实系统状态，不提供任何修改入口。
        成绩由真实实验计算，管理员不得手改；可写后台需另行批准后端方案。
      </div>
      <div className="kicker" style={{ marginTop: 16 }}>Dashboard</div>
      {row("站点数据生成", data.generatedAt.replace("T", " ").slice(0, 19) + " UTC")}
      {row("双色球数据", `${draws.ssq.length} 期 · 最新 ${draws.ssq[draws.ssq.length - 1].issue}`)}
      {row("大乐透数据", `${draws.dlt.length} 期 · 最新 ${draws.dlt[draws.dlt.length - 1].issue}`)}
      {row("核验状态", "双源逐期一致 · 待审核 0 期")}
      <div className="kicker" style={{ marginTop: 16 }}>Data Sources</div>
      {(data.sources ?? []).map((s: any, i: number) => (
        <div className="sub" key={i} style={{ margin: "4px 0" }}>
          {s.name} · {s.health} · {s.detail}
        </div>
      ))}
      <div className="kicker" style={{ marginTop: 16 }}>Model Registry</div>
      {models.map((m: any) => row(
        `${m.model_id} ${m.model_name}`,
        `v${m.model_version} · ${STATUS_LABEL[m.status] ?? m.status}`))}
      <div className="kicker" style={{ marginTop: 16 }}>Experiments / Backtesting</div>
      {row("回测模型", `${new Set(data.backtest.map((b: any) => b.model_code)).size} 个 · 双彩种`)}
      {row("结论", "无模型稳定优于随机 · Champion 无")}
      <div className="kicker" style={{ marginTop: 16 }}>Prediction Registry</div>
      {row("登记事件", `${regs.length} 次登记 · ${settled.length} 次结算`)}
      {regs.slice(-2).map((e: any, i: number) => row(
        `${e.lottery === "ssq" ? "双色球" : "大乐透"} 第 ${e.targetIssue} 期`,
        `哈希 ${String(e.eventHash).slice(0, 12)}…`))}
      <div className="kicker" style={{ marginTop: 16 }}>Monitoring</div>
      {log ? <>
        {row("最近数据检查", String(log.checked_at).replace("T", " ").slice(0, 19) + " UTC")}
        {row("检查问题", (log.problems ?? []).length === 0 ? "无" : log.problems.join("；"))}
        {row("自动更新", "每日 22:40（Asia/Shanghai）双源校验后发布")}
      </> : <div className="sub">暂无更新日志。</div>}
      <div className="kicker" style={{ marginTop: 16 }}>Security & Audit</div>
      <div className="sub">
        本站为公开开奖数据静态站，无账户、无支付、无个人数据；
        登记簿哈希链防篡改，修正保留原始记录。User / Membership / Content
        模块为商业化预留，未启用。
      </div>
    </div>
  );
}


function DataCenter({ data, draws }: { data: Data; draws: Record<LotteryCode, Draw[]> }) {
  const rows = (["ssq", "dlt"] as LotteryCode[]).map((code) => {
    const list = draws[code];
    return { code, n: list.length, first: list[0], last: list[list.length - 1] };
  });
  return (
    <div className="card">
      <div className="kicker">DATA CENTER</div>
      <h2>数据中心</h2>
      {rows.map((r) => (
        <div className="sub" key={r.code}>
          <strong>{RULES[r.code].name}</strong>：{r.n} 期
          （{r.first.issue} {r.first.date} 至 {r.last.issue} {r.last.date}）
          · 状态 <span className="tag">VERIFIED 已核验</span>
        </div>
      ))}
      <div className="sub">
        双源逐期核验：来源 A（futurefortune 每日数据）与来源 B（one.hape.app
        历史页）逐期一致才入库，不一致或非法号码整轮停发、旧数据不污染。
        官方接口受 WAF 限制无法直连，官网页面抽查一致——第三方来源不冒充官方。
      </div>
      <div className="sub" style={{ marginBottom: 0 }}>
        最近更新：{data.generatedAt.slice(0, 16).replace("T", " ")} UTC ·
        每日 22:40 自动抓取核验后发布 · 状态定义：VERIFIED / PENDING /
        SOURCE_MISMATCH / SOURCE_UNAVAILABLE / RULE_INVALID / STALE / UNKNOWN
      </div>
    </div>
  );
}

function RegistryPublic({ data }: { data: Data }) {
  const [kind, setKind] = useState<"official" | "research">("official");
  const events = kind === "official"
    ? (data.predictionRegistry?.events ?? [])
    : (data.researchRegistry ?? []);
  const regType = kind === "official" ? "registration" : "research-registration";
  const setType = kind === "official" ? "settlement" : "research-settlement";
  const settlements = new Map(events.filter((e: any) => e.eventType === setType)
    .map((e: any) => [e.registrationId, e]));
  const regs = events.filter((e: any) => e.eventType === regType).slice().reverse();
  return (
    <div className="card">
      <div className="kicker">PREDICTION REGISTRY</div>
      <h2>预测登记簿公开验证</h2>
      <div className="sub">
        每期开奖前锁定登记、哈希链防篡改、开奖后只追加结算不改原记录。
        正式登记与研究登记分开统计，永不混排。
      </div>
      <div className="chips" style={{ marginBottom: 10 }}>
        <button className={"chip" + (kind === "official" ? " on" : "")}
          onClick={() => setKind("official")}>M11 正式登记</button>
        <button className={"chip" + (kind === "research" ? " on" : "")}
          onClick={() => setKind("research")}>M01-TOP 研究登记</button>
      </div>
      {regs.length === 0 && <div className="sub">暂无登记记录。</div>}
      {regs.map((e: any) => {
        const st = settlements.get(e.id);
        return (
          <div key={e.id} style={{ marginBottom: 14 }}>
            <div className="sub">
              <strong>{e.lottery === "ssq" ? "双色球" : "大乐透"} 第 {e.targetIssue} 期</strong>
              {" "}· {e.modelCode} v{e.modelVersion} · 数据截止 {e.dataCutoffIssue}
              <br />登记 {e.registeredAt} · 哈希 {e.eventHash.slice(0, 12)}…
              · {st ? "已结算" : "待开奖结算"}
            </div>
            {e.candidates.map((c: any, i: number) => (
              <div className="cand" key={i}>
                <Balls main={c.main} special={c.special} sm />
                <div className="cand-meta">
                  <span>#{i + 1}</span>
                  {c.score != null && <span>评分 {c.score}</span>}
                </div>
              </div>
            ))}
            {st && (
              <div className="sub">
                实际开奖：{(st.actualMain ?? st.draw?.main ?? []).join(" ")}
                {" + "}{(st.actualSpecial ?? st.draw?.special ?? []).join(" ")}
                {st.summary ? ` · ${st.summary}` : ""}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function DataPage({ data, draws }: { data: Data; draws: Record<LotteryCode, Draw[]> }) {
  const names: Record<string, string> = {
    M0: "纯随机", M1: "历史频率", M2: "近期加权", M3: "遗漏",
    M4: "结构平衡", M5: "共现", M6: "蒙特卡洛", M7: "综合评分", M11: "均匀随机正式引擎",
  };
  return (
    <>
      <DataCenter data={data} draws={draws} />
      <RegistryPublic data={data} />
      <div className="card">
        <h2>滚动回测结果</h2>
        <div className="sub">逐期滚动、时间隔离；百分位为相对纯随机 40 个种子的位置</div>
        {(["ssq", "dlt"] as LotteryCode[]).map((code) => (
          <div key={code} style={{ marginBottom: 18 }}>
            <div className="kicker">{RULES[code].name}</div>
            <table>
              <thead><tr><th>模型</th><th>平均主区命中</th><th>随机百分位</th><th>结论</th></tr></thead>
              <tbody>
                {data.backtest.filter((b) => b.lottery_id === (code === "ssq" ? 1 : 2))
                  .map((b) => (
                    <tr key={b.model_code}>
                      <td>{b.model_code} {names[b.model_code]}</td>
                      <td className="num">{b.avg_main_hits.toFixed(3)}</td>
                      <td className="num">{Math.round(b.baseline_percentile * 100)}%</td>
                      <td className="small">{b.conclusion.includes("优于")
                        ? "表面优于随机（见分段）" : "与随机无显著差异"}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        ))}
        <p className="disclaimer">
          大乐透 M7 的优势全部来自 2014 年前早期偏差期（平均命中 0.807），
          2014 年起为 0.710（理论 0.714），无可迁移优势。
        </p>
      </div>
      <Arena data={data} />
      <HitTracker />
      <div className="card">
        <h2>数据来源与核验</h2>
        <div className="sub">
          双色球 {draws.ssq.length} 期、大乐透 {draws.dlt.length} 期，
          两家独立来源逐期核验一致，待审核 0 期。
        </div>
        {data.sources.map((s, i) => (
          <div key={i} style={{ padding: "10px 0", borderBottom: "1px solid var(--line)" }}>
            <div className="row"><b className="small">{s.name}</b>
              <span className="muted small">{s.health}</span></div>
            <div className="muted small" style={{ marginTop: 4, lineHeight: 1.6 }}>{s.detail}</div>
          </div>
        ))}
      </div>
      <Admin data={data} draws={draws} />
      <p className="disclaimer">
        M11 预测登记簿为追加式事件日志：开奖前登记候选与哈希，开奖后追加结算，
        原登记不修改。当前数据截至
        双色球 {draws.ssq[draws.ssq.length - 1].issue} 期、
        大乐透 {draws.dlt[draws.dlt.length - 1].issue} 期。
      </p>
    </>
  );
}
