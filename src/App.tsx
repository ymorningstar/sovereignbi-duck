import { useEffect, useRef, useState } from "react";
import {
  PANEL_COLUMNS,
  PANEL_IDS,
  REQUIRED_COLUMNS,
  asNumber,
  buildProof,
  buildQueries,
  canonicalRows,
  sha256Hex,
  type PanelId,
  type Proof,
} from "./analytics";
import { CohortHeatmap, MrrTrend, PlanMix } from "./components/Charts";
import { generateDemoCsv } from "./demo";
import { MAX_CSV_BYTES, errorMessage, getEngine } from "./engine";
import {
  formatCompactCurrency,
  formatCount,
  formatCurrency,
  formatPercent,
} from "./format";
import { initialLanguage, strings, type Lang } from "./i18n";

const LANGUAGE_KEY = "sovereignbi.language";

interface Kpis {
  mrr: number;
  accounts: number;
  churnPct: number;
  arpu: number;
}

interface TrendDatum {
  month: string;
  mrr: number;
}

interface PlanDatum {
  plan: string;
  mrr: number;
  accounts: number;
}

interface RetentionDatum {
  cohort: string;
  month: string;
  retention_pct: number;
}

interface Dashboard {
  kpis: Kpis;
  trend: TrendDatum[];
  plans: PlanDatum[];
  retention: RetentionDatum[];
  proofs: Proof[];
}

type ReplayState = { status: "idle" | "checking" | "match" | "mismatch"; hash?: string };

function App() {
  const engine = useRef(getEngine()).current;
  const started = useRef(false);
  const [lang, setLang] = useState<Lang>(() => {
    try {
      return initialLanguage(localStorage.getItem(LANGUAGE_KEY), window.location.search);
    } catch {
      return initialLanguage(null, window.location.search);
    }
  });
  const [source, setSource] = useState<{ kind: "demo" | "upload"; name: string }>({
    kind: "demo",
    name: "",
  });
  const [options, setOptions] = useState<{ plans: string[]; cohorts: string[] }>({
    plans: [],
    cohorts: [],
  });
  const [filters, setFilters] = useState({ plan: "", cohort: "" });
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [replay, setReplay] = useState<Record<PanelId, ReplayState>>({
    kpis: { status: "idle" },
    trend: { status: "idle" },
    plans: { status: "idle" },
    retention: { status: "idle" },
  });
  const [busy, setBusy] = useState(false);
  const [replayingAll, setReplayingAll] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState("");

  const t = strings[lang];

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === "ar" ? "rtl" : "ltr";
    try {
      localStorage.setItem(LANGUAGE_KEY, lang);
    } catch {
      // Storage can be disabled; the session still works without persistence.
    }
  }, [lang]);

  const refreshOptions = async () => {
    const [plans, cohorts] = await Promise.all([
      engine.query("SELECT DISTINCT plan FROM subscriptions ORDER BY plan"),
      engine.query("SELECT DISTINCT cohort FROM subscriptions ORDER BY cohort"),
    ]);
    setOptions({
      plans: plans.map((row) => String(row.plan)),
      cohorts: cohorts.map((row) => String(row.cohort)),
    });
  };

  const execute = async (plan: string, cohort: string) => {
    const queries = buildQueries({ plan: plan || null, cohort: cohort || null });
    const [kpiRows, trendRows, planRows, retentionRows] = await Promise.all([
      engine.query(queries.kpis),
      engine.query(queries.trend),
      engine.query(queries.plans),
      engine.query(queries.retention),
    ]);
    const kpi = kpiRows[0] ?? {};
    const panels: Record<PanelId, Record<string, unknown>[]> = {
      kpis: kpiRows,
      trend: trendRows,
      plans: planRows,
      retention: retentionRows,
    };
    const proofs = await Promise.all(
      PANEL_IDS.map((panel) => buildProof(panel, queries[panel], panels[panel])),
    );
    setDashboard({
      kpis: {
        mrr: asNumber(kpi.mrr),
        accounts: asNumber(kpi.accounts),
        churnPct: asNumber(kpi.churn_pct),
        arpu: asNumber(kpi.arpu),
      },
      trend: trendRows.map((row) => ({ month: String(row.month), mrr: asNumber(row.mrr) })),
      plans: planRows.map((row) => ({
        plan: String(row.plan),
        mrr: asNumber(row.mrr),
        accounts: asNumber(row.accounts),
      })),
      retention: retentionRows.map((row) => ({
        cohort: String(row.cohort),
        month: String(row.month),
        retention_pct: asNumber(row.retention_pct),
      })),
      proofs,
    });
    setReplay({ kpis: { status: "idle" }, trend: { status: "idle" }, plans: { status: "idle" }, retention: { status: "idle" } });
  };

  const loadDemo = async () => {
    setBusy(true);
    setError(null);
    setStatus(t.loading);
    try {
      const demo = generateDemoCsv();
      await engine.loadCsv(demo.csv);
      setSource({ kind: "demo", name: demo.label });
      setFilters({ plan: "", cohort: "" });
      await refreshOptions();
      await execute("", "");
      setStatus(t.ready);
    } catch (caught) {
      setError(errorMessage(caught));
      setStatus("");
    } finally {
      setBusy(false);
    }
  };

  const onUpload = async (file: File) => {
    if (file.size > MAX_CSV_BYTES) {
      setError(`${file.name} is larger than ${MAX_CSV_BYTES / (1024 * 1024)} MB.`);
      return;
    }
    setBusy(true);
    setError(null);
    setStatus(t.uploading);
    try {
      const info = await engine.loadCsv(await file.text());
      const missing = REQUIRED_COLUMNS.filter((column) => !info.columns.includes(column));
      if (missing.length > 0) {
        throw new Error(`${t.csvError} Missing: ${missing.join(", ")}`);
      }
      setSource({ kind: "upload", name: file.name });
      setFilters({ plan: "", cohort: "" });
      await refreshOptions();
      await execute("", "");
      setStatus(t.ready);
    } catch (caught) {
      setError(errorMessage(caught));
      setStatus("");
    } finally {
      setBusy(false);
    }
  };

  const applyFilters = async () => {
    setBusy(true);
    setError(null);
    setStatus(t.loading);
    try {
      await execute(filters.plan, filters.cohort);
      setStatus(t.ready);
    } catch (caught) {
      setError(errorMessage(caught));
      setStatus("");
    } finally {
      setBusy(false);
    }
  };

  const replayProof = async (proof: Proof) => {
    setReplay((previous) => ({ ...previous, [proof.panel]: { status: "checking" } }));
    try {
      const rows = await engine.query(proof.sql);
      const hash = await sha256Hex(canonicalRows(rows, PANEL_COLUMNS[proof.panel]));
      setReplay((previous) => ({
        ...previous,
        [proof.panel]: { status: hash === proof.hash ? "match" : "mismatch", hash },
      }));
    } catch (caught) {
      setError(errorMessage(caught));
      setReplay((previous) => ({ ...previous, [proof.panel]: { status: "mismatch" } }));
    }
  };

  const replayAllProofs = async () => {
    if (!dashboard) return;
    setReplayingAll(true);
    try {
      await Promise.all(dashboard.proofs.map((proof) => replayProof(proof)));
    } finally {
      setReplayingAll(false);
    }
  };

  const exportProofBundle = () => {
    if (!dashboard) return;
    const bundle = {
      source: source.kind === "demo" ? t.demoSource : source.name,
      filters,
      exported_at: new Date().toISOString(),
      proofs: dashboard.proofs.map((proof) => ({
        panel: proof.panel,
        sql: proof.sql,
        rowCount: proof.rowCount,
        sha256: proof.hash,
      })),
    };
    const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "sovereignbi-audit.json";
    document.body.append(anchor);
    anchor.click();
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 2_000);
  };

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void loadDemo();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const panelTitles: Record<PanelId, string> = {
    kpis: t.kpis,
    trend: t.trend,
    plans: t.planMix,
    retention: t.retention,
  };

  const selectPlan = (value: string) => setFilters((current) => ({ ...current, plan: value }));
  const selectCohort = (value: string) => setFilters((current) => ({ ...current, cohort: value }));

  return (
    <div className="app">
      <header className="masthead">
        <div className="masthead-brand">
          <span className="seal" aria-hidden="true">
            S
          </span>
          <div>
            <p className="brand-name">{t.brand}</p>
            <p className="brand-tagline">{t.tagline}</p>
          </div>
        </div>
        <div className="masthead-actions">
          <label className={`button button-quiet ${busy ? "is-disabled" : ""}`}>
            {t.uploadCsv}
            <input
              type="file"
              accept=".csv,text/csv"
              className="visually-hidden"
              disabled={busy}
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void onUpload(file);
                event.target.value = "";
              }}
            />
          </label>
          <button className="button button-quiet" onClick={() => void loadDemo()} disabled={busy}>
            {t.resetDemo}
          </button>
          <button className="button button-lang" onClick={() => setLang(lang === "en" ? "ar" : "en")}>
            {t.switchLanguage}
          </button>
        </div>
      </header>

      <main>
        <section className="intro">
          <div>
            <p className="kicker">{t.dataSource}</p>
            <h1>{source.kind === "demo" ? t.demoSource : source.name}</h1>
            <p className="intro-note">{source.kind === "demo" ? t.syntheticNote : t.proofsIntro}</p>
          </div>
          <div className="filter-panel">
            <p className="kicker">{t.filters}</p>
            <div className="filter-grid">
              <label>
                <span>{t.plan}</span>
                <select value={filters.plan} onChange={(event) => selectPlan(event.target.value)} disabled={busy}>
                  <option value="">{t.allPlans}</option>
                  {options.plans.map((plan) => (
                    <option key={plan} value={plan}>
                      {plan}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <span>{t.cohort}</span>
                <select value={filters.cohort} onChange={(event) => selectCohort(event.target.value)} disabled={busy}>
                  <option value="">{t.allCohorts}</option>
                  {options.cohorts.map((cohort) => (
                    <option key={cohort} value={cohort}>
                      {cohort}
                    </option>
                  ))}
                </select>
              </label>
              <button className="button button-primary" onClick={() => void applyFilters()} disabled={busy}>
                {t.apply}
              </button>
            </div>
          </div>
        </section>

        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <p className="status" aria-live="polite">
          {status}
        </p>

        {dashboard && (
          <>
            <section className="kpi-grid" aria-label={t.kpis}>
              <article className="kpi-card kpi-mrr">
                <p>{t.mrr}</p>
                <strong>{formatCurrency(dashboard.kpis.mrr, lang)}</strong>
                <span>{formatCompactCurrency(dashboard.kpis.mrr, lang)}</span>
              </article>
              <article className="kpi-card">
                <p>{t.accounts}</p>
                <strong>{formatCount(dashboard.kpis.accounts, lang)}</strong>
              </article>
              <article className="kpi-card">
                <p>{t.churn}</p>
                <strong>{formatPercent(dashboard.kpis.churnPct, lang)}</strong>
                <span>{t.churnDefinition}</span>
              </article>
              <article className="kpi-card">
                <p>{t.arpu}</p>
                <strong>{formatCurrency(dashboard.kpis.arpu, lang)}</strong>
              </article>
            </section>

            <section className="panel-grid">
              <article className="panel panel-wide">
                <header>
                  <h2>{t.trend}</h2>
                  <p>{t.mrr}</p>
                </header>
                <MrrTrend data={dashboard.trend} lang={lang} />
              </article>
              <article className="panel">
                <header>
                  <h2>{t.planMix}</h2>
                  <p>{t.mrr}</p>
                </header>
                <PlanMix data={dashboard.plans} lang={lang} />
              </article>
              <article className="panel panel-wide">
                <header>
                  <h2>{t.retention}</h2>
                  <p>{t.retentionAxis}</p>
                </header>
                <CohortHeatmap data={dashboard.retention} lang={lang} />
              </article>
            </section>

            <section className="proofs" aria-label={t.proofs}>
              <header>
                <div>
                  <p className="kicker">{t.proofs}</p>
                  <h2>{t.proofsIntro}</h2>
                </div>
                <div className="proof-actions">
                  <button
                    className="button button-quiet"
                    onClick={() => void replayAllProofs()}
                    disabled={replayingAll}
                  >
                    {t.replayAll}
                  </button>
                  <button className="button button-quiet" onClick={exportProofBundle}>
                    {t.exportProofs}
                  </button>
                </div>
              </header>
              <div className="proof-grid">
                {dashboard.proofs.map((proof) => {
                  const state = replay[proof.panel];
                  return (
                    <article className="proof-card" key={proof.panel}>
                      <header>
                        <h3>{panelTitles[proof.panel]}</h3>
                        <span className={`proof-badge proof-${state.status}`}>
                          {state.status === "checking"
                            ? t.checking
                            : state.status === "match"
                              ? t.match
                              : state.status === "mismatch"
                                ? t.mismatch
                                : "·"}
                        </span>
                      </header>
                      <p className="proof-meta">
                        {proof.rowCount} {proof.rowCount === 1 ? t.rowSingular : t.rows} · {t.hash}{" "}
                        {proof.hash.slice(0, 12)}…
                      </p>
                      <details>
                        <summary>SQL</summary>
                        <pre>{proof.sql}</pre>
                      </details>
                      <button
                        className="button button-quiet"
                        onClick={() => void replayProof(proof)}
                        disabled={state.status === "checking"}
                      >
                        {t.replay}
                      </button>
                    </article>
                  );
                })}
              </div>
            </section>
          </>
        )}
      </main>

      <footer>
        <p>{t.footer}</p>
      </footer>
    </div>
  );
}

export default App;
