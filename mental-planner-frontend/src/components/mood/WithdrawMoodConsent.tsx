import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { useMoodConsent } from "@/mood/useMoodConsent";

/** Lets the user stop their moods being stored, after a warning that this deletes them all. */
export default function WithdrawMoodConsent({ hasEntries }: { hasEntries: boolean }) {
  const { given, withdraw, isWithdrawing } = useMoodConsent();
  const [open, setOpen] = useState(false);
  // Entries from before the app asked can be there without it.
  if (!given && !hasEntries) return null;

  return (
    <div className="mt-6 flex flex-wrap items-center justify-between gap-3 text-sm text-muted-foreground">
      <p>Don&apos;t want your moods stored any more?</p>
      <Dialog open={open} onOpenChange={(next) => !isWithdrawing && setOpen(next)}>
        <DialogTrigger asChild>
          <Button variant="outline" size="sm">Withdraw consent</Button>
        </DialogTrigger>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete all your mood entries?</DialogTitle>
            <DialogDescription>
              Withdrawing your consent permanently deletes every mood entry, including any that aren&apos;t saved yet.
              This can&apos;t be undone. Your tasks and time history aren&apos;t affected.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)} disabled={isWithdrawing}>Keep them</Button>
            <Button variant="destructive" onClick={() => withdraw({ onSuccess: () => setOpen(false) })} disabled={isWithdrawing}>
              {isWithdrawing ? "Deleting…" : "Withdraw and delete all"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
