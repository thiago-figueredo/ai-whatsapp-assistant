import { Button } from "@/components/ui/button";
import { type SuggestedQuestion, suggestedQuestions } from "@/lib/chat/suggested-questions";

export function SuggestedQuestions({ onChoose }: { onChoose: (question: SuggestedQuestion) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {suggestedQuestions.map((question) => (
        <Button key={question.id} variant="outline" onClick={() => onChoose(question)}>
          {question.title}
        </Button>
      ))}
    </div>
  );
}
