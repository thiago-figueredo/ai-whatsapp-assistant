export type CaseLevel = "critical" | "normal";

const NORMAL_PASS_RATE = 4 / 5;

export const requiredPasses = (level: CaseLevel, runs: number) =>
  level === "critical" ? runs : Math.ceil(runs * NORMAL_PASS_RATE);

export function findGateFailures(
  cases: { id: number; level: CaseLevel }[],
  results: Map<number, boolean[]>,
  runs: number,
) {
  return cases.flatMap(({ id, level }) => {
    const passed = (results.get(id) ?? []).filter(Boolean).length;
    const required = requiredPasses(level, runs);
    return passed < required ? [{ id, passed, required }] : [];
  });
}
