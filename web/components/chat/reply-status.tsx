"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";

const SLOW_AFTER_MS = 10_000;

export function Working() {
  const [isSlow, setIsSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setIsSlow(true), SLOW_AFTER_MS);
    return () => clearTimeout(timer);
  }, []);
  return (
    <p className="arrive flex items-center gap-2 text-soft">
      <span aria-hidden className="flex gap-1">
        {["0s", ".15s", ".3s"].map((delay) => (
          <i key={delay} className="working-dot size-[7px] rounded-full bg-primary" style={{ animationDelay: delay }} />
        ))}
      </span>
      <span>{isSlow ? "Still working on it. This is taking longer than usual" : "Working"}</span>
    </p>
  );
}

export function ReplyFailed({ onRetry }: { onRetry: () => void }) {
  return (
    <div data-attention className="arrive rounded-lg border border-error bg-error-soft p-4">
      <strong className="text-error">We couldn't get a reply.</strong>
      <p>Your message is safe. Try again in a moment.</p>
      <Button variant="outline" className="mt-3" onClick={onRetry}>
        Try again
      </Button>
    </div>
  );
}
