# WhatsApp AI assistant

An AI assistant that answers the customers of a business on WhatsApp.

## Language

**Demo Business**:
A brand made for the public demo, with policies modeled on the public policies of real companies. It is not a client.
_Avoid_: Client, partner, marketplace business

**Visit**:
The time from when a person opens the demo in a browser tab until that tab closes. The demo shows a person only the conversations of the current Visit.
_Avoid_: Session, login

**Workflow**:
A kind of request that the business handles for a customer, such as a quote.

**Workflow Title**:
The short name of a Workflow that the customer sees as an option.

**Welcome Message**:
The first message that the business sends to a customer. It greets the customer and shows the ways to continue. It does not start a Workflow.

**Message Group**:
The customer messages that have no reply yet. One reply answers all of them together. A message that arrives before that reply is sent joins the group.
_Avoid_: Batch, buffer

**Intake Field**:
One piece of data that a Workflow needs from the customer.

**Intake Form**:
A form that the customer fills inside WhatsApp to give the values of Intake Fields. A Workflow has at most one current Intake Form, and it has the same Intake Fields as the Workflow.
_Avoid_: Menu, choice list

**Handover**:
The point where a request passes from the assistant to a person of the business. It comes when a Workflow has all its data, or at once when no Workflow covers a problem or there is a danger.
_Avoid_: Escalation, transfer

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
