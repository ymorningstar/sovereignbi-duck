export type Lang = "en" | "ar";

export interface Strings {
  brand: string;
  tagline: string;
  switchLanguage: string;
  dataSource: string;
  demoSource: string;
  uploadCsv: string;
  uploadFile: string;
  uploadError: string;
  exploreSample: string;
  exploreTable: string;
  backToDashboard: string;
  resetDemo: string;
  filters: string;
  plan: string;
  cohort: string;
  allPlans: string;
  allCohorts: string;
  apply: string;
  loading: string;
  uploading: string;
  ready: string;
  syntheticNote: string;
  kpis: string;
  mrr: string;
  accounts: string;
  churn: string;
  arpu: string;
  trend: string;
  planMix: string;
  retention: string;
  retentionAxis: string;
  proofs: string;
  proofsIntro: string;
  rows: string;
  rowSingular: string;
  hash: string;
  replay: string;
  replayAll: string;
  exportProofs: string;
  checking: string;
  match: string;
  mismatch: string;
  churnDefinition: string;
  empty: string;
  csvError: string;
  footer: string;
  cohortLabel: string;
  monthLabel: string;
  exploreHeader: string;
  exploreNote: string;
  exploreReady: string;
  profile: string;
  profileNote: string;
  nullCells: string;
  duplicateRows: string;
  columnsLabel: string;
  column: string;
  type: string;
  nulls: string;
  distinct: string;
  range: string;
  mean: string;
  distribution: string;
  topValues: string;
  freeSql: string;
  freeSqlHint: string;
  runQuery: string;
  onlyReadOnly: string;
  queryRows: string;
  queryTruncated: string;
  profileSqlTitle: string;
  distributionSqlTitle: string;
}

export const strings: Record<Lang, Strings> = {
  en: {
    brand: "Sovereign BI",
    tagline: "Zero-upload dashboards with replayable SQL proofs.",
    switchLanguage: "العربية",
    dataSource: "Data source",
    demoSource: "Synthetic subscription demo",
    uploadCsv: "Upload CSV",
    uploadFile: "Upload CSV or Parquet",
    uploadError: "Only .csv and .parquet files are supported.",
    exploreSample: "Explore sample table",
    exploreTable: "Explore this table",
    backToDashboard: "Back to dashboard",
    resetDemo: "Back to demo",
    filters: "Filters",
    plan: "Plan",
    cohort: "Cohort",
    allPlans: "All plans",
    allCohorts: "All cohorts",
    apply: "Apply filters",
    loading: "Working inside the WebAssembly worker…",
    uploading: "Reading your CSV…",
    ready: "Dashboard ready.",
    syntheticNote: "Synthetic demo: six cohorts, three plans, twelve months of snapshots.",
    kpis: "Key metrics",
    mrr: "MRR",
    accounts: "Active accounts",
    churn: "Churn rate",
    arpu: "ARPU",
    trend: "MRR trend",
    planMix: "Plan mix",
    retention: "Cohort retention",
    retentionAxis: "Month since cohort",
    proofs: "SQL proofs",
    proofsIntro: "Every number on this page carries its query and a SHA-256 of the result. Replay to verify.",
    rows: "rows",
    rowSingular: "row",
    hash: "hash",
    replay: "Replay",
    replayAll: "Replay all",
    exportProofs: "Export audit JSON",
    checking: "Checking…",
    match: "Match",
    mismatch: "Mismatch",
    churnDefinition: "Churn here = churned accounts ÷ accounts in the latest month.",
    empty: "No rows match these filters.",
    csvError: "The CSV must contain month, cohort, plan, accounts, mrr, and churned_accounts.",
    footer: "Everything runs locally in this tab. Files never leave the browser. MIT.",
    cohortLabel: "Cohort",
    monthLabel: "Month",
    exploreHeader: "Free exploration",
    exploreNote:
      "No subscription columns were found, so this file is profiled as a generic table. SQL stays visible; the cohort panels are skipped.",
    exploreReady: "Table profiled. Pick a column or run SQL.",
    profile: "Column profile",
    profileNote: "One scan: null counts, distinct counts, ranges, and numeric means.",
    nullCells: "Null cells",
    duplicateRows: "Duplicate rows",
    columnsLabel: "Columns",
    column: "Column",
    type: "Type",
    nulls: "Nulls",
    distinct: "Distinct",
    range: "Range",
    mean: "Mean",
    distribution: "Distribution",
    topValues: "Top values",
    freeSql: "Free SQL",
    freeSqlHint: "One read-only SELECT/WITH statement. Results stay in this tab.",
    runQuery: "Run query",
    onlyReadOnly: "Only a single read-only SELECT or WITH query is allowed.",
    queryRows: "rows returned",
    queryTruncated: "Showing the first 100 rows.",
    profileSqlTitle: "Profile SQL",
    distributionSqlTitle: "Distribution SQL",
  },
  ar: {
    brand: "Sovereign BI",
    tagline: "لوحة تحكم بلا رفع للبيانات، مع إثباتات SQL قابلة لإعادة التشغيل.",
    switchLanguage: "English",
    dataSource: "مصدر البيانات",
    demoSource: "بيانات اشتراكات تجريبية",
    uploadCsv: "رفع CSV",
    uploadFile: "رفع CSV أو Parquet",
    uploadError: "الملفات المدعومة هي .csv و.parquet فقط.",
    exploreSample: "استكشف جدولاً تجريبياً",
    exploreTable: "استكشف هذا الجدول",
    backToDashboard: "العودة إلى لوحة التحكم",
    resetDemo: "العودة للبيانات التجريبية",
    filters: "عوامل التصفية",
    plan: "الخطة",
    cohort: "الدفعة",
    allPlans: "كل الخطط",
    allCohorts: "كل الدفعات",
    apply: "تطبيق التصفية",
    loading: "جارٍ العمل داخل عامل WebAssembly…",
    uploading: "جارٍ قراءة ملف CSV…",
    ready: "لوحة التحكم جاهزة.",
    syntheticNote: "بيانات تجريبية: ست دفعات، ثلاث خطط، واثنا عشر شهراً من اللقطات.",
    kpis: "المؤشرات الرئيسية",
    mrr: "الإيراد الشهري المتكرر",
    accounts: "الحسابات النشطة",
    churn: "معدل التسرّب",
    arpu: "متوسط الإيراد لكل حساب",
    trend: "اتجاه الإيراد الشهري",
    planMix: "توزيع الخطط",
    retention: "احتفاظ الدفعات",
    retentionAxis: "الأشهر منذ الانضمام",
    proofs: "إثباتات SQL",
    proofsIntro: "كل رقم هنا مصحوب باستعلامه وبصمة SHA-256 لنتيجته. أعد التشغيل للتحقق.",
    rows: "صفوف",
    rowSingular: "صف",
    hash: "البصمة",
    replay: "إعادة التشغيل",
    replayAll: "إعادة تشغيل الكل",
    exportProofs: "تصدير تقرير التدقيق JSON",
    checking: "جارٍ التحقق…",
    match: "متطابق",
    mismatch: "غير متطابق",
    churnDefinition: "التسرّب هنا = الحسابات المفقودة ÷ الحسابات في آخر شهر.",
    empty: "لا توجد صفوف مطابقة لعوامل التصفية.",
    csvError: "يجب أن يحتوي الملف على month وcohort وplan وaccounts وmrr وchurned_accounts.",
    footer: "كل شيء يعمل محلياً في هذا التبويب. الملفات لا تغادر المتصفح. MIT.",
    cohortLabel: "الدفعة",
    monthLabel: "الشهر",
    exploreHeader: "استكشاف حر",
    exploreNote:
      "لم تُعثر على أعمدة الاشتراكات، لذا يُحلَّل الملف كجدول عام. تبقى استعلامات SQL ظاهرة، وتُتجاوز لوحات الدفعات.",
    exploreReady: "تم تحليل الجدول. اختر عموداً أو شغّل SQL.",
    profile: "تحليل الأعمدة",
    profileNote: "مسح واحد: عدد القيم الفارغة، القيم الفريدة، النطاقات، والمتوسطات الرقمية.",
    nullCells: "خلايا فارغة",
    duplicateRows: "صفوف مكررة",
    columnsLabel: "الأعمدة",
    column: "العمود",
    type: "النوع",
    nulls: "الفارغة",
    distinct: "الفريدة",
    range: "النطاق",
    mean: "المتوسط",
    distribution: "التوزيع",
    topValues: "أكثر القيم",
    freeSql: "SQL حر",
    freeSqlHint: "استعلام SELECT/WITH واحد للقراءة فقط. تبقى النتائج في هذا التبويب.",
    runQuery: "تشغيل الاستعلام",
    onlyReadOnly: "يُسمح باستعلام SELECT أو WITH واحد للقراءة فقط.",
    queryRows: "صفوف معادة",
    queryTruncated: "عرض أول 100 صف.",
    profileSqlTitle: "استعلام تحليل الأعمدة",
    distributionSqlTitle: "استعلام التوزيع",
  },
};

export function isLang(value: unknown): value is Lang {
  return value === "en" || value === "ar";
}

export function initialLanguage(stored: string | null, search: string): Lang {
  if (isLang(stored)) return stored;
  const requested = new URLSearchParams(search).get("lang");
  return isLang(requested) ? requested : "en";
}
