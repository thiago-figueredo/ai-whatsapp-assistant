# WhatsApp AI assistant

An AI assistant that answers the customers of a business on WhatsApp.

## Language

**Eval Case**:
A fixed conversation that ends with a customer message, together with what a good answer to that message must satisfy. Only the answer to that last message is judged.
_Avoid_: Test case, scenario, simulation

**Critical Case**:
An Eval Case where one bad answer can harm a customer or the business, such as an invented price or a broken guardrail. It must pass every time.

**Normal Case**:
An Eval Case about quality, such as tone or message format. It may fail now and then.

**Judge**:
A model that decides if an answer satisfies the rules of an Eval Case that code cannot check.
_Avoid_: Grader, evaluator, critic
