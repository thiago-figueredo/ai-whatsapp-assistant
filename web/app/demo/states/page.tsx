import { notFound } from "next/navigation";
import { Suspense } from "react";
import { DemoStates } from "@/components/chat/demo-states";

/** For the review of the states that a visitor cannot reach with sample replies. */
export default function DemoStatesPage() {
  if (process.env.NODE_ENV === "production") notFound();
  return (
    <Suspense>
      <DemoStates />
    </Suspense>
  );
}
