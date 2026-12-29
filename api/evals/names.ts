export const BUSINESS_NAMES = ["solar", "store"] as const;

export type BusinessName = (typeof BUSINESS_NAMES)[number];

type ExperimentOptions = { business: BusinessName; startedAt: Date; runs: number; model: string };

const shortModel = (model: string) => model.replace(/^.*\//, "").replace(/:.*$/, "");

// LangSmith refuses a name that exists, so the name has the seconds.
export function experimentName({ business, startedAt, runs, model }: ExperimentOptions) {
  const [date, time] = startedAt.toISOString().split("T");
  return `${business}-${date}-${time!.slice(0, 8).replaceAll(":", "")}-${runs}x-${shortModel(model)}`;
}

type ResultsFile = { name: string; business: BusinessName; startedAt: string };

export const resultsFileName = ({ name, business, startedAt }: ResultsFile) =>
  name.startsWith(`${business}-`) ? `${name}.csv` : `${business}-${startedAt.slice(0, 10)}-${name}.csv`;
