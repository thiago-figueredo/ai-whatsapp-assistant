# Search policies in Postgres and measure it against the full prompt

Status: proposed. We decide the search design after we choose the business and how we get and store its documents. The first release has no search.

The assistant must answer from business policies that can be long. We split each policy into sections, keep them in Postgres, and search them by meaning and by exact words, so each reply gets only the sections that it needs. Short policies can also fit whole in the prompt, so the evals compare both ways on correct answers, correct section found, tokens and reply time. If the full prompt wins for short policies, we use it for them.

## Considered Options

- Always put the full policies in the prompt. Rejected as the only way: the cost of each reply grows with the text, and long documents do not fit. It stays as the baseline of the comparison.
- A separate vector database. Rejected: one more service to run, and its data must stay in sync with Postgres.
- Search without a comparison. Rejected: we could not show that the search is better than the simpler way.
