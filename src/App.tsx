import { useEffect, useRef, useState } from "react";
import {
  PANEL_COLUMNS,
  PANEL_IDS,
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
import {
  MAX_FILE_BYTES,
  errorMessage,
  getEngine,
  type FileFormat,
  type SnapshotInfo,
} from "./engine";
import {
  datasetMode,
  displayCell,
  displayValue,
  duplicatesSql,
  histogramSql,
  isNumericType,
  isReadOnlyQuery,
  profileSql,
  readBins,
  readProfiles,
  readTopValues,
  topValuesSql,
  type ColumnProfile,
  type DatasetMode,
  type DistributionBin,
  type TopValue,
} from "./explore";
import {
  formatCompactCurrency,
  formatCount,
  formatCurrency,
  formatPercent,
} from "./format";
import { initialLanguage, strings, type Lang, type Strings } from "./i18n";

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

type Status = { key: keyof Strings; count?: number } | { raw: string } | null;

interface ExploreData {
  profiles: ColumnProfile[];
  duplicateRows: number;
  selected: string;
  profileSql: string;
  distributionSql: string;
  topValues: TopValue[];
  bins: DistributionBin[];
}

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
  const [mode, setMode] = useState<DatasetMode>("cohort");
  const [datasetInfo, setDatasetInfo] = useState<SnapshotInfo | null>(null);
  const [explore, setExplore] = useState<ExploreData | null>(null);
  const [sqlText, setSqlText] = useState("SELECT * FROM data LIMIT 50");
  const [sqlRows, setSqlRows] = useState<Record<string, unknown>[] | null>(null);
  const [sqlError, setSqlError] = useState<string | null>(null);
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
  const [status, setStatus] = useState<Status>(null);

  const t = strings[lang];
  const statusText =
    status === null
      ? ""
      : "raw" in status
        ? status.raw
        : status.count === undefined
          ? t[status.key]
          : `${formatCount(status.count, lang)} ${t[status.key]}.`;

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

  const loadExploration = async (info: SnapshotInfo) => {
    const statement = profileSql(info.columns, info.types);
    const [profileRows, duplicateRows] = await Promise.all([
      engine.query(statement),
      engine.query(duplicatesSql()),
    ]);
    const profiles = readProfiles(profileRows[0], info.columns, info.types);
    const selected =
      profiles.find((profile) => isNumericType(profile.type))?.column ??
      profiles[0]?.column ??
      "";
    const selectedType = profiles.find((profile) => profile.column === selected)?.type ?? "";
    const numeric = isNumericType(selectedType);
    const distributionStatement = selected
      ? numeric
        ? histogramSql(selected)
        : topValuesSql(selected)
      : "";
    const distributionRows = distributionStatement
      ? await engine.query(distributionStatement)
      : [];
    setExplore({
      profiles,
      duplicateRows: Number(duplicateRows[0]?.duplicate_rows ?? 0),
      selected,
      profileSql: statement,
      distributionSql: distributionStatement,
      bins: numeric ? readBins(distributionRows) : [],
      topValues: numeric ? [] : readTopValues(distributionRows),
    });
    setSqlRows(null);
    setSqlError(null);
  };

  const selectExploreColumn = async (column: string) => {
    if (!explore || !datasetInfo) return;
    const profile = explore.profiles.find((row) => row.column === column);
    const numeric = profile ? isNumericType(profile.type) : false;
    const statement = numeric ? histogramSql(column) : topValuesSql(column);
    try {
      const rows = await engine.query(statement);
      setExplore((current) =>
        current === null
          ? current
          : {
              ...current,
              selected: column,
              distributionSql: statement,
              bins: numeric ? readBins(rows) : [],
              topValues: numeric ? [] : readTopValues(rows),
            },
      );
    } catch (caught) {
      setError(errorMessage(caught));
    }
  };

  const applyLoadedInfo = async (
    info: SnapshotInfo,
    kind: "demo" | "upload",
    name: string,
  ): Promise<DatasetMode> => {
    setDatasetInfo(info);
    setSource({ kind, name });
    setFilters({ plan: "", cohort: "" });
    setDashboard(null);
    setExplore(null);
    setSqlRows(null);
    setSqlError(null);
    const nextMode = datasetMode(info.columns);
    setMode(nextMode);
    if (nextMode === "cohort") {
      await refreshOptions();
      await execute("", "");
    } else {
      await loadExploration(info);
    }
    return nextMode;
  };

  const loadDemo = async () => {
    setBusy(true);
    setError(null);
    setStatus({ key: "loading" });
    try {
      const demo = generateDemoCsv();
      const info = await engine.loadCsv(demo.csv);
      await applyLoadedInfo(info, "demo", demo.label);
      setStatus({ key: "ready" });
    } catch (caught) {
      setError(errorMessage(caught));
      setStatus(null);
    } finally {
      setBusy(false);
    }
  };

  const onUpload = async (file: File) => {
    const lower = file.name.toLowerCase();
    const format: FileFormat | null = lower.endsWith(".parquet")
      ? "parquet"
      : lower.endsWith(".csv")
        ? "csv"
        : null;
    if (format === null) {
      setError(t.uploadError);
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setError(`${file.name} is larger than the ${MAX_FILE_BYTES / (1024 * 1024)} MB.`);
      return;
    }
    setBusy(true);
    setError(null);
    setStatus({ key: "uploading" });
    try {
      const payload: string | Uint8Array =
        format === "csv" ? await file.text() : new Uint8Array(await file.arrayBuffer());
      const info = await engine.loadFile(payload, format);
      const nextMode = await applyLoadedInfo(info, "upload", file.name);
      setStatus({ key: nextMode === "cohort" ? "ready" : "exploreReady" });
    } catch (caught) {
      setError(errorMessage(caught));
      setStatus(null);
    } finally {
      setBusy(false);
    }
  };

  const loadExploreSample = async () => {
    setBusy(true);
    setError(null);
    setStatus({ key: "loading" });
    try {
      const response = await fetch("samples/orders-sample.parquet");
      if (!response.ok) {
        throw new Error("The sample table is missing from this build.");
      }
      const payload = new Uint8Array(await response.arrayBuffer());
      const info = await engine.loadFile(payload, "parquet");
      await applyLoadedInfo(info, "upload", "orders-sample.parquet");
      setStatus({ key: "exploreReady" });
    } catch (caught) {
      setError(errorMessage(caught));
      setStatus(null);
    } finally {
      setBusy(false);
    }
  };

  const exploreCurrentTable = async () => {
    if (!datasetInfo) return;
    setBusy(true);
    setError(null);
    setStatus({ key: "loading" });
    try {
      setMode("explore");
      setDashboard(null);
      await loadExploration(datasetInfo);
      setStatus({ key: "exploreReady" });
    } catch (caught) {
      setError(errorMessage(caught));
      setStatus(null);
    } finally {
      setBusy(false);
    }
  };

  const backToDashboard = async () => {
    if (!datasetInfo || datasetMode(datasetInfo.columns) !== "cohort") return;
    setBusy(true);
    setError(null);
    setStatus({ key: "loading" });
    try {
      setMode("cohort");
      await refreshOptions();
      await execute(filters.plan, filters.cohort);
      setStatus({ key: "ready" });
    } catch (caught) {
      setError(errorMessage(caught));
      setStatus(null);
    } finally {
      setBusy(false);
    }
  };

  const runFreeSql = async () => {
    setSqlError(null);
    if (!isReadOnlyQuery(sqlText)) {
      setSqlError(t.onlyReadOnly);
      return;
    }
    setBusy(true);
    try {
      const rows = await engine.query(sqlText);
      setSqlRows(rows);
      setStatus({ key: "queryRows", count: rows.length });
    } catch (caught) {
      setSqlError(errorMessage(caught));
      setSqlRows(null);
    } finally {
      setBusy(false);
    }
  };

  const applyFilters = async () => {
    setBusy(true);
    setError(null);
    setStatus({ key: "loading" });
    try {
      await execute(filters.plan, filters.cohort);
      setStatus({ key: "ready" });
    } catch (caught) {
      setError(errorMessage(caught));
      setStatus(null);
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

  const nullCellCount = explore
    ? explore.profiles.reduce((total, profile) => total + profile.nulls, 0)
    : 0;
  const sqlColumns = sqlRows && sqlRows.length > 0 ? Object.keys(sqlRows[0]!) : [];
  const histogramMax = explore
    ? Math.max(1, ...explore.bins.map((bin) => bin.count))
    : 1;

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
            {t.uploadFile}
            <input
              type="file"
              accept=".csv,.parquet,text/csv,application/vnd.apache.parquet"
              className="visually-hidden"
              disabled={busy}
              onChange={(event) => {
                const file = event.target.files?.[0];
                if (file) void onUpload(file);
                event.target.value = "";
              }}
            />
          </label>
          <button
            className="button button-quiet"
            onClick={() => void loadExploreSample()}
            disabled={busy}
          >
            {t.exploreSample}
          </button>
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
            <p className="intro-note">
              {source.kind === "demo"
                ? t.syntheticNote
                : mode === "explore"
                  ? t.exploreNote
                  : t.proofsIntro}
            </p>
            <div className="source-actions">
              {mode === "cohort" && datasetInfo && (
                <button
                  className="button button-quiet"
                  onClick={() => void exploreCurrentTable()}
                  disabled={busy}
                >
                  {t.exploreTable}
                </button>
              )}
              {mode === "explore" &&
                datasetInfo &&
                datasetMode(datasetInfo.columns) === "cohort" && (
                  <button
                    className="button button-quiet"
                    onClick={() => void backToDashboard()}
                    disabled={busy}
                  >
                    {t.backToDashboard}
                  </button>
                )}
            </div>
          </div>
          {mode === "cohort" && (
            <div className="filter-panel">
              <p className="kicker">{t.filters}</p>
              <div className="filter-grid">
                <label>
                  <span>{t.plan}</span>
                  <select
                    value={filters.plan}
                    onChange={(event) => selectPlan(event.target.value)}
                    disabled={busy}
                  >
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
                  <select
                    value={filters.cohort}
                    onChange={(event) => selectCohort(event.target.value)}
                    disabled={busy}
                  >
                    <option value="">{t.allCohorts}</option>
                    {options.cohorts.map((cohort) => (
                      <option key={cohort} value={cohort}>
                        {cohort}
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  className="button button-primary"
                  onClick={() => void applyFilters()}
                  disabled={busy}
                >
                  {t.apply}
                </button>
              </div>
            </div>
          )}
        </section>

        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <p className="status" aria-live="polite">
          {statusText}
        </p>

        {mode === "explore" && explore && datasetInfo && (
          <section className="explore" aria-label={t.exploreHeader}>
            <section className="kpi-grid">
              <article className="kpi-card">
                <p>{t.rows}</p>
                <strong>{formatCount(datasetInfo.rowCount, lang)}</strong>
                <span>{datasetInfo.format.toUpperCase()}</span>
              </article>
              <article className="kpi-card">
                <p>{t.columnsLabel}</p>
                <strong>{formatCount(datasetInfo.columns.length, lang)}</strong>
              </article>
              <article className="kpi-card">
                <p>{t.nullCells}</p>
                <strong>{formatCount(nullCellCount, lang)}</strong>
              </article>
              <article className="kpi-card">
                <p>{t.duplicateRows}</p>
                <strong>{formatCount(explore.duplicateRows, lang)}</strong>
              </article>
            </section>

            <div className="panel-grid">
              <article className="panel panel-wide">
                <header>
                  <h2>{t.profile}</h2>
                  <p>{t.profileNote}</p>
                </header>
                <div className="table-scroll">
                  <table className="explore-table">
                    <thead>
                      <tr>
                        <th scope="col">{t.column}</th>
                        <th scope="col">{t.type}</th>
                        <th scope="col">{t.nulls}</th>
                        <th scope="col">{t.distinct}</th>
                        <th scope="col">{t.range}</th>
                        <th scope="col">{t.mean}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {explore.profiles.map((profile) => (
                        <tr key={profile.column}>
                          <th scope="row">{profile.column}</th>
                          <td>{profile.type}</td>
                          <td>{formatCount(profile.nulls, lang)}</td>
                          <td>{formatCount(profile.distinct, lang)}</td>
                          <td>
                            {displayCell(profile.min, profile.type)} –{" "}
                            {displayCell(profile.max, profile.type)}
                          </td>
                          <td>{profile.mean === null ? "—" : profile.mean.toFixed(2)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </article>

              <article className="panel panel-wide">
                <header>
                  <h2>{t.distribution}</h2>
                  <select
                    value={explore.selected}
                    onChange={(event) => void selectExploreColumn(event.target.value)}
                    disabled={busy}
                    aria-label={t.column}
                  >
                    {explore.profiles.map((profile) => (
                      <option key={profile.column} value={profile.column}>
                        {profile.column}
                      </option>
                    ))}
                  </select>
                </header>
                {explore.bins.length > 0 ? (
                  <ol className="histogram">
                    {explore.bins.map((bin) => (
                      <li key={bin.bucket}>
                        <span
                          className="histogram-bar"
                          style={{ height: `${Math.max(4, (bin.count / histogramMax) * 100)}%` }}
                        />
                        <span className="histogram-count">{bin.count}</span>
                        <span className="histogram-range">
                          {displayValue(bin.min)} – {displayValue(bin.max)}
                        </span>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <div className="table-scroll">
                    <table className="explore-table">
                      <thead>
                        <tr>
                          <th scope="col">{t.topValues}</th>
                          <th scope="col">{t.rows}</th>
                          <th scope="col">%</th>
                        </tr>
                      </thead>
                      <tbody>
                        {explore.topValues.map((value) => (
                          <tr key={value.value}>
                            <th scope="row">{value.value}</th>
                            <td>{formatCount(value.count, lang)}</td>
                            <td>
                              {formatPercent(
                                (value.count / Math.max(1, datasetInfo.rowCount)) * 100,
                                lang,
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
                <details className="sql-proof">
                  <summary>{t.distributionSqlTitle}</summary>
                  <pre>{explore.distributionSql}</pre>
                </details>
              </article>

              <article className="panel panel-wide">
                <header>
                  <h2>{t.freeSql}</h2>
                  <p>{t.freeSqlHint}</p>
                </header>
                <textarea
                  className="sql-input"
                  value={sqlText}
                  onChange={(event) => setSqlText(event.target.value)}
                  spellCheck={false}
                  rows={5}
                  aria-label={t.freeSql}
                />
                <div className="sql-actions">
                  <button
                    className="button button-primary"
                    onClick={() => void runFreeSql()}
                    disabled={busy}
                  >
                    {t.runQuery}
                  </button>
                </div>
                {sqlError && (
                  <p className="error" role="alert">
                    {sqlError}
                  </p>
                )}
                {sqlRows && (
                  sqlRows.length === 0 ? (
                    <p className="empty">{t.empty}</p>
                  ) : (
                    <div className="table-scroll">
                      {sqlRows.length > 100 && (
                        <p className="table-note">{t.queryTruncated}</p>
                      )}
                      <table className="explore-table">
                        <thead>
                          <tr>
                            {sqlColumns.map((column) => (
                              <th scope="col" key={column}>
                                {column}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {sqlRows.slice(0, 100).map((row, index) => (
                            <tr key={index}>
                              {sqlColumns.map((column) => (
                                <td key={column}>{displayValue(row[column])}</td>
                              ))}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )
                )}
                <details className="sql-proof">
                  <summary>{t.profileSqlTitle}</summary>
                  <pre>{explore.profileSql}</pre>
                </details>
              </article>
            </div>
          </section>
        )}

        {mode === "cohort" && dashboard && (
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
