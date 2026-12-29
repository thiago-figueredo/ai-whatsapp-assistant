import type { Client, TracerSession } from "langsmith";
import type { BusinessName } from "./names";
import type { Experiment, ExperimentFeedback, ExperimentRun } from "./results-rows";
import { SUITES } from "./suites";

// LangSmith can repeat and lose scores between pages, so the scores of a batch must fit in one page of 100.
const FEEDBACK_BATCH_SIZE = 5;

const startTime = (project: TracerSession) => new Date(project.start_time).getTime();

async function findProject(client: Client, dataset: string, name?: string) {
  let newest: TracerSession | undefined;
  for await (const project of client.listProjects({ referenceDatasetName: dataset, name })) {
    if (!newest || startTime(project) > startTime(newest)) newest = project;
  }
  if (!newest) throw new Error(`LangSmith has no experiment ${name ?? ""} for the dataset ${dataset}`);
  return newest;
}

async function readFeedback(client: Client, runIds: string[]) {
  const feedback: ExperimentFeedback[] = [];
  for await (const item of client.listFeedback({ runIds })) feedback.push(item as ExperimentFeedback);
  return feedback;
}

export async function readExperiment(client: Client, business: BusinessName, name?: string) {
  const project = await findProject(client, SUITES[business].dataset, name);
  const experiment: Experiment = {
    id: project.id,
    name: project.name ?? project.id,
    business,
    startedAt: new Date(project.start_time).toISOString(),
    metadata: project.extra?.metadata ?? {},
  };
  console.log(`Found the experiment ${experiment.name}, started at ${experiment.startedAt}`);

  const runs: ExperimentRun[] = [];
  for await (const run of client.runs.query({
    project_ids: [experiment.id],
    is_root: true,
    // Without a start time, LangSmith gives only the runs of the last day.
    min_start_time: experiment.startedAt,
    selects: ["ID", "NAME", "START_TIME", "OUTPUTS", "METADATA"],
    page_size: 100,
  })) {
    runs.push(run as ExperimentRun);
  }
  console.log(`Read ${runs.length} runs`);
  if (runs.length === 0) throw new Error(`The experiment ${experiment.name} has no runs`);

  const batches = Array.from({ length: Math.ceil(runs.length / FEEDBACK_BATCH_SIZE) }, (_, i) =>
    runs.slice(i * FEEDBACK_BATCH_SIZE, (i + 1) * FEEDBACK_BATCH_SIZE).map(({ id }) => id),
  );
  const feedback = (await Promise.all(batches.map((runIds) => readFeedback(client, runIds)))).flat();
  console.log(`Read ${feedback.length} scores`);

  return { experiment, runs, feedback };
}
