import { cn } from "cn";
import { HandoverCard, Reply, VisitorMessage } from "@/components/chat/message";
import { brokenMugReply } from "@/lib/chat/sample-replies";
import { suggestedQuestions } from "@/lib/chat/suggested-questions";
import { PRODUCT } from "@/lib/product";
import { SeeStepsButton } from "./demo-buttons";

type FeatureProps = { id?: string; title: string; example: React.ReactNode; isExampleFirst?: boolean; children: React.ReactNode };

function Feature({ id, title, example, isExampleFirst = false, children }: FeatureProps) {
  return (
    <section
      id={id}
      className={cn(
        "mx-auto grid w-full max-w-[1200px] scroll-mt-8 items-center gap-6 px-4 pb-16 wide:gap-16 wide:px-8 wide:pb-24",
        isExampleFirst ? "wide:grid-cols-[minmax(0,7fr)_minmax(0,5fr)]" : "wide:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]",
      )}
    >
      <div className="grid max-w-[60ch] justify-items-start gap-4 text-pretty">
        <h2 className="text-xl tracking-[-0.015em]">{title}</h2>
        {children}
      </div>
      <div className={cn("grid min-w-0 gap-4 rounded-xl border p-4 wide:p-6", isExampleFirst && "wide:order-first")}>{example}</div>
    </section>
  );
}

export function Features() {
  const [brokenMug] = suggestedQuestions;
  const { text, steps } = brokenMugReply.reply;
  return (
    <>
      <Feature
        id="how"
        title="Every reply is checked before it goes out"
        example={
          <>
            <VisitorMessage text={brokenMug.text} />
            <Reply text={text} steps={steps} showSteps />
          </>
        }
      >
        <p>{PRODUCT} works out what the customer needs, then code checks the answer before it is sent. You can open any reply and see what happened.</p>
        <SeeStepsButton />
      </Feature>
      <Feature
        id="handover"
        title="Your team steps in with the full picture"
        isExampleFirst
        example={
          <>
            <VisitorMessage text="Can I just talk to someone, please?" />
            <HandoverCard summary={{ Request: "Talk to someone", "Details given": "None", Reason: "Asked for a person twice" }} />
          </>
        }
      >
        <p>When a request is ready for review, falls outside your policies or could be dangerous, {PRODUCT} hands it over.</p>
        <p>Your team gets a short summary, so customers don't have to repeat themselves.</p>
      </Feature>
      <Feature
        title="One clear answer, even to five quick messages"
        example={
          <>
            {["Hi", "My order came today", "But the mug is broken"].map((message) => (
              <VisitorMessage key={message} text={message} />
            ))}
            <Reply text={text} />
          </>
        }
      >
        <p>Customers write the way they talk. {PRODUCT} waits for them to finish, reads everything together and sends one reply.</p>
        <p>It works on WhatsApp and on the web.</p>
      </Feature>
    </>
  );
}
