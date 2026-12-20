# OpenSearch for observability, LangSmith for evals

We want one place to find and explain a production problem, so the live API logs, AI traces and app query records go to OpenSearch through OpenTelemetry. LangSmith keeps the evals and the prompt versions: they work today, they use test conversations, and a move means that we build an eval system again. Production sends its traces to LangSmith until OpenSearch runs in production.

## Considered Options

- Send the AI traces to both for comparison. Rejected: two screens and two copies of customer messages.
- Remove LangSmith. Rejected: the evals and prompt versions then need a new solution.
- Write documents to the OpenSearch API from the app. Rejected: we must write batching and retries, lose the standard trace screens, and tie the app code to one backend.
