import { HandoverCard, Reply, VisitorMessage } from "@/components/chat/message";
import { brokenMugReply } from "@/lib/chat/sample-replies";

const after = (seconds: number) => ({ animationDelay: `${seconds}s` });

/** The page opens with what the product does: the last messages of a request, and the moment a person gets it. */
export function HeroConversation() {
  return (
    <figure aria-label="An example conversation" className="grid content-end">
      <div className="fade-from-black grid gap-4 pt-10">
        <VisitorMessage text="Hi! My order came today, but the mug is broken" className="arrive" style={after(0.1)} />
        <Reply text={brokenMugReply.reply.text} className="arrive" style={after(0.6)} />
        <VisitorMessage text="It's CW-1042" className="arrive" style={after(1.2)} />
      </div>
      <HandoverCard
        note="Your team gets the full request:"
        summary={{ Item: "Mug", Reason: "Arrived broken", "Order number": "CW-1042" }}
        className="arrive mt-4"
        style={after(1.8)}
      />
    </figure>
  );
}
