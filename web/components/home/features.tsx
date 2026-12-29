import { HandoverCard, Reply, VisitorMessage } from "@/components/chat/message";
import { Button } from "@/components/ui/button";
import { brokenMugReply } from "@/lib/chat/sample-replies";
import { suggestedQuestions } from "@/lib/chat/suggested-questions";
import { DEMO_BUSINESS, PRODUCT } from "@/lib/product";
import { NewChatLink, SeeStepsButton } from "./demo-buttons";

type FeatureProps = { id?: string; title: string; example: React.ReactNode; children: React.ReactNode };

function Feature({ id, title, example, children }: FeatureProps) {
  return (
    <section id={id} className="grid scroll-mt-18 gap-8 border-t border-line py-14 wide:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] wide:gap-20 wide:py-20">
      <div className="grid max-w-[46ch] content-start justify-items-start gap-5 text-pretty text-soft">
        <h2 className="text-[30px] text-ink wide:text-xl">{title}</h2>
        {children}
      </div>
      <div className="grid min-w-0 content-start gap-4">{example}</div>
    </section>
  );
}

export function Features() {
  const [brokenMug] = suggestedQuestions;
  const { text, steps } = brokenMugReply.reply;
  return (
    <>
      <div className="bg-side">
        <div className="mx-auto w-full max-w-[1240px] px-4 wide:px-8">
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
          <Feature
            id="handover"
            title="Your team steps in with the full picture"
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
        </div>
      </div>
      <section className="mx-auto grid max-w-[760px] justify-items-center gap-6 px-4 py-24 text-center wide:py-32">
        <h2 className="text-2xl wide:text-3xl">Now be the customer</h2>
        <p className="text-lg text-soft">Return something, ask about a delivery, or insist on a person. {DEMO_BUSINESS} is fictional, so no real order changes.</p>
        <Button asChild size="large">
          <NewChatLink>Try the demo</NewChatLink>
        </Button>
      </section>
    </>
  );
}
