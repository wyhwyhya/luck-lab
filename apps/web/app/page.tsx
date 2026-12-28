"use client";
import { useEffect, useMemo, useState } from "react";
import {
  RULES, frequencies, omissions, structureSummary, uniformityTest,
  generateWithModel, uniformCombinationCount,
  type Draw, type LotteryCode, type Candidate,
} from "../lib/core";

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
        <div className="brand">LUCK LAB<small>LOTTERY DATA INTELLIGENCE</small></div>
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
        <div className="kicker">关于 LUCK LAB</div>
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
        LUCK LAB 是个人数据研究工具，不预测中奖。任何合法组合的理论中奖概率相同；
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
      <div className="kicker">LUCK LAB ADMIN · 只读</div>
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
