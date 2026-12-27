import Link from "next/link";
import { Button } from "@/components/ui/button";
import { useMoodConsent } from "@/mood/useMoodConsent";

/** Asks before the first mood entry is stored. Shows nothing once the user has agreed. */
export default function MoodConsentRequest() {
  const { given, give, isGiving } = useMoodConsent();
  if (given !== false) return null;

  return (
    <section aria-labelledby="mood-consent" className="mb-6 max-w-md lg:max-w-none mx-auto lg:mx-0 rounded-md border border-border p-4 space-y-3">
      <h2 id="mood-consent" className="text-sm font-semibold text-foreground">Before you save a mood</h2>
      <p className="text-sm text-muted-foreground">
        Your moods, and the factors and notes you add, can say something about your health. If you agree, they&apos;ll be
        stored with your account so you can look back on them. You can withdraw at any time from your journal, which
        deletes them all. The{" "}
        <Link href="/privacy" className="underline underline-offset-4 hover:text-foreground">privacy policy</Link>{" "}
        has the details.
      </p>
      <Button size="sm" onClick={give} disabled={isGiving}>
        {isGiving ? "Saving…" : "I agree to my moods being stored"}
      </Button>
    </section>
  );
}
