const MONTHS = [
  "2025-01", "2025-02", "2025-03", "2025-04", "2025-05", "2025-06",
  "2025-07", "2025-08", "2025-09", "2025-10", "2025-11", "2025-12",
];
const COHORTS = ["2025-01", "2025-02", "2025-03", "2025-04", "2025-05", "2025-06"];
const BASE_ACCOUNTS = [420, 510, 600, 690, 780, 860];
const PLANS = [
  { name: "Starter", price: 29, share: 0.5 },
  { name: "Growth", price: 79, share: 0.32 },
  { name: "Scale", price: 199, share: 0.18 },
];

export interface DemoResult {
  label: string;
  csv: string;
  months: string[];
  cohorts: string[];
  plans: string[];
}

export function generateDemoCsv(): DemoResult {
  const lines = ["month,cohort,plan,accounts,mrr,churned_accounts"];
  COHORTS.forEach((cohort, cohortIndex) => {
    const cohortStart = MONTHS.indexOf(cohort);
    const previous = new Map<string, number>();
    for (let monthIndex = cohortStart; monthIndex < MONTHS.length; monthIndex += 1) {
      const offset = monthIndex - cohortStart;
      const retention =
        Math.pow(0.94, offset) * (1 - 0.012 * cohortIndex) * (1 - 0.005 * offset);
      const total = Math.max(0, Math.round(BASE_ACCOUNTS[cohortIndex]! * retention));
      let assigned = 0;
      PLANS.forEach((plan, planIndex) => {
        const accounts =
          planIndex === PLANS.length - 1
            ? Math.max(0, total - assigned)
            : Math.round(total * plan.share);
        assigned += accounts;
        const prior = previous.get(plan.name) ?? accounts;
        const churned = Math.max(0, prior - accounts);
        const mrr = Math.round(accounts * plan.price * 100) / 100;
        lines.push(`${MONTHS[monthIndex]},${cohort},${plan.name},${accounts},${mrr},${churned}`);
        previous.set(plan.name, accounts);
      });
    }
  });
  return {
    label: "Synthetic subscription demo",
    csv: lines.join("\n") + "\n",
    months: MONTHS,
    cohorts: COHORTS,
    plans: PLANS.map((plan) => plan.name),
  };
}
