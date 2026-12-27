import React, { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import StatusAlerts from "@/components/StatusAlerts";
import MoodConsentRequest from "@/components/mood/MoodConsentRequest";
import MoodSelector from "@/components/mood/MoodSelector";
import DateTimePickers from "@/components/mood/DateTimePickers";
import FactorsSection from "@/components/mood/FactorsSection";
import { toFriendlyMessage } from "@/lib/connectivity";
import { moodJournal } from "@/mood/moodJournal";
import { useMoodConsent } from "@/mood/useMoodConsent";
import { useWaitingMoodEntries } from "@/mood/useMoodJournal";

const SUCCESS_SHOWN_MS = 3_000;

const timeNow = () => new Date().toTimeString().slice(0, 5);

function formatDate(date: Date | undefined): string {
  if (!date) return "Pick a date";
  return date.toLocaleDateString('en-GB', { weekday: 'short', year: 'numeric', month: 'short', day: 'numeric' });
}

/** The chosen day and minute, or null if either is missing. */
function combine(date: Date | undefined, time: string): Date | null {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(time);
  if (!date || !match) return null;
  // The seconds are the current ones: they tell apart two entries for the same minute.
  const now = new Date();
  const combined = new Date(date);
  combined.setHours(Number(match[1]), Number(match[2]), now.getSeconds(), now.getMilliseconds());
  return combined;
}

/** Records how the user feels. What they wrote stays here until it is safely saved. */
export default function MoodForm() {
  const [date, setDate] = useState<Date | undefined>(() => new Date());
  const [time, setTime] = useState(timeNow);
  const [selectedMood, setSelectedMood] = useState<number | null>(null);
  const [notes, setNotes] = useState("");
  const [factors, setFactors] = useState<string[]>([]);
  const [status, setStatus] = useState<'idle' | 'saving' | 'success' | 'error'>('idle');
  const [errorMessage, setErrorMessage] = useState("");
  const [savedCount, setSavedCount] = useState(0);
  const waiting = useWaitingMoodEntries().length;
  const needsConsent = useMoodConsent().given === false;
  const isSubmitting = status === 'saving';
  const dateTime = combine(date, time);

  useEffect(() => {
    if (status !== 'success') return;
    const timeout = setTimeout(() => setStatus('idle'), SUCCESS_SHOWN_MS);
    return () => clearTimeout(timeout);
  }, [status]);

  const save = async () => {
    const at = combine(date, time);
    if (selectedMood === null || !at) return;
    setStatus('saving');
    try {
      const result = await moodJournal.save({ moodScore: selectedMood, dateTime: at.toISOString(), factors, notes: notes.trim() });
      setSelectedMood(null);
      setNotes("");
      setFactors([]);
      setDate(new Date());
      setTime(timeNow());
      setSavedCount((count) => count + 1);
      setStatus(result === 'saved' ? 'success' : 'idle');
    } catch (error) {
      setErrorMessage(toFriendlyMessage(error, "We couldn't save your entry right now. Please try again."));
      setStatus('error');
    }
  };

  return (
    <div className="w-full px-3 py-3 md:px-4">
      <StatusAlerts
        submitStatus={status === 'saving' ? 'idle' : status}
        errorMessage={errorMessage}
        className="mb-6 max-w-md lg:max-w-none mx-auto lg:mx-0"
        successMessage="Mood entry saved."
        errorFallback="We couldn't save your mood entry — please try again."
        errorAction={<Button size="sm" variant="outline" onClick={save} disabled={isSubmitting} aria-label="Retry save">Try again</Button>}
      />
      {waiting > 0 && !isSubmitting && (
        <p role="status" className="mb-6 max-w-md lg:max-w-none mx-auto lg:mx-0 rounded-md border border-chart-4/40 bg-chart-4/10 px-3 py-2 text-sm text-foreground">
          {waiting === 1 ? "1 mood entry isn't" : `${waiting} mood entries aren't`} saved yet. {waiting === 1 ? "It's" : "They're"} kept in this browser, and will be saved {needsConsent ? "if you agree below" : "as soon as possible"}.
        </p>
      )}
      <MoodConsentRequest />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch max-w-md lg:max-w-none mx-auto lg:mx-0">
        <div className="space-y-6">
          <div className="border-b border-border pb-6">
            <h3 className="text-sm font-semibold text-foreground mb-4">Select your mood</h3>
            <MoodSelector selectedMood={selectedMood} setSelectedMood={setSelectedMood} isSubmitting={isSubmitting} />
            {selectedMood === null && <p className="text-sm mt-2 text-muted-foreground">How were you feeling? Tap an emoji to choose.</p>}
          </div>

          <div className="border-b border-border pb-6">
            <h3 className="text-sm font-semibold text-foreground mb-4">When</h3>
            <DateTimePickers date={date} setDate={setDate} time={time} setTime={setTime} isSubmitting={isSubmitting} formatDate={formatDate} />
            {!dateTime && (
              <p className="mt-2 text-sm text-destructive">
                {date ? 'Use 24-hour time, e.g. 14:30.' : 'Please pick a date using the calendar.'}
              </p>
            )}
          </div>

          <FactorsSection key={savedCount} factors={factors} setFactors={setFactors} isSubmitting={isSubmitting} />
        </div>

        <div className="lg:border-l border-border lg:pl-6 flex flex-col">
          <label className="text-sm font-semibold text-foreground mb-3 block">Notes</label>
          <Textarea placeholder="How are you feeling? What happened today?" value={notes} onChange={(e) => setNotes(e.target.value)} className="mt-1 min-h-[100px] lg:min-h-[240px] resize-none lg:flex-1" disabled={isSubmitting} aria-label="Mood notes" />
          <Button className="mt-4 h-11 font-medium disabled:opacity-50" onClick={save} disabled={selectedMood === null || !dateTime || isSubmitting || needsConsent} aria-label="Save mood entry">{isSubmitting ? 'Saving…' : 'Save entry'}</Button>
        </div>
      </div>
    </div>
  );
}
