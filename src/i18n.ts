export type Lang = "en" | "ar";

export interface Strings {
  brand: string;
  tagline: string;
  switchLanguage: string;
  dataSource: string;
  demoSource: string;
  uploadCsv: string;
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
}

export const strings: Record<Lang, Strings> = {
  en: {
    brand: "Sovereign BI",
    tagline: "Zero-upload dashboards with replayable SQL proofs.",
    switchLanguage: "العربية",
    dataSource: "Data source",
    demoSource: "Synthetic subscription demo",
    uploadCsv: "Upload CSV",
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
  },
  ar: {
    brand: "Sovereign BI",
    tagline: "لوحة تحكم بلا رفع للبيانات، مع إثباتات SQL قابلة لإعادة التشغيل.",
    switchLanguage: "English",
    dataSource: "مصدر البيانات",
    demoSource: "بيانات اشتراكات تجريبية",
    uploadCsv: "رفع CSV",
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
