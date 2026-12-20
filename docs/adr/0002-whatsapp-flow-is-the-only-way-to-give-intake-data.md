# A WhatsApp Flow is the only way to give intake data

Each Workflow needs data from the customer (Intake Fields). We collect it with a WhatsApp Flow made from those fields, not from typed messages: the form returns exact values with their keys, so the code saves them without a model call. The model still answers questions and asks the customer to fill the form, but it does not take data from text. Text collection stays only as a fallback while a Workflow has no Flow because Meta returned an error.

## Considered Options

- Collect the data from text with the model (the earlier behavior). Rejected: the model must extract and copy each value, and it can forget to ask for a field.
- Reply buttons and lists, one field at a time. Rejected: they cannot collect typed values such as a name or a city.
- Accept both the form and typed values. Rejected: two paths save the same data, and they can disagree.
- A model tool that decides when to show the form. Rejected: code already knows that fields are missing.

## Consequences

- A published Flow cannot be changed. A change to the Intake Fields publishes a new Flow and deprecates the old one, so a form that is already in a chat no longer opens.
- Workflows are created and changed through the API. A change made with SQL creates no Flow.
