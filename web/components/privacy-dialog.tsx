"use client";

import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { DEMO_BUSINESS } from "@/lib/product";

export function PrivacyDialog({ className }: { className?: string }) {
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="link" size="text" className={className}>
          Privacy
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogTitle>Your privacy</DialogTitle>
        <DialogDescription>
          {DEMO_BUSINESS} is a fictional store, so please don't share names, addresses, card numbers or other personal information.
        </DialogDescription>
        <h3>Where your messages go</h3>
        <p>This is a sample version. Your messages stay in this browser tab, and no AI model or server receives them.</p>
        <h3>How long we keep them</h3>
        <p>Your browser deletes them when you close the tab.</p>
        <DialogClose asChild>
          <Button>Got it</Button>
        </DialogClose>
      </DialogContent>
    </Dialog>
  );
}

export function PrivacyLine({ className }: { className?: string }) {
  return (
    <p className={className}>
      <span className="text-sm text-soft">
        Please don't share personal information. <PrivacyDialog />
      </span>
    </p>
  );
}
