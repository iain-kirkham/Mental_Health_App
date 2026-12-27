import type { Metadata } from 'next';
import React from 'react';
import PageInset from '@/components/PageInset';

export const metadata: Metadata = {
  title: 'Privacy policy - ADHD Focus Companion',
  description: 'What ADHD Focus Companion stores about you, why, and how to delete it.',
};

// Fill both in before publishing.
const OPERATOR = '[NAME]';
const CONTACT_EMAIL = '[CONTACT EMAIL]';

const LAST_UPDATED = '27 December 2026';

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-medium text-foreground">{title}</h2>
      {children}
    </section>
  );
}

function List({ children }: { children: React.ReactNode }) {
  return <ul className="list-disc space-y-2 pl-5">{children}</ul>;
}

function ExternalLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a href={href} className="text-primary underline underline-offset-4" target="_blank" rel="noreferrer">
      {children}
    </a>
  );
}

export default function PrivacyPolicy() {
  return (
    <main className="min-h-[calc(100vh-4rem)] bg-background py-16 sm:py-20">
      <PageInset size="wide">
        <article className="max-w-2xl space-y-10 text-base leading-relaxed text-muted-foreground">
          <header className="space-y-3">
            <h1 className="text-3xl font-semibold leading-tight tracking-tight text-foreground">Privacy policy</h1>
            <p className="text-sm">Last updated: {LAST_UPDATED}</p>
            <p>
              ADHD Focus Companion is a planner, focus timer and mood tracker. It stores what you put into it so it can
              show it back to you. It has no adverts or analytics, and your data is never sold.
            </p>
          </header>

          <Section title="Who runs it">
            <p>
              The app is run by {OPERATOR}, who is responsible for your data. For any question or request, email{' '}
              {CONTACT_EMAIL}.
            </p>
          </Section>

          <Section title="What is stored">
            <List>
              <li>
                <strong className="font-medium text-foreground">Your account:</strong> your name, email address and
                profile picture, if your sign-in method provides them, plus sign-in details such as your device, browser
                and IP address. Our sign-in provider, Clerk, holds these.
              </li>
              <li>
                <strong className="font-medium text-foreground">Tasks:</strong> titles, descriptions, categories and
                their colours, subtasks, dates, priorities and planned and tracked time.
              </li>
              <li>
                <strong className="font-medium text-foreground">Focus and time history:</strong> when you worked and for
                how long, and any notes or ratings you add.
              </li>
              <li>
                <strong className="font-medium text-foreground">Moods:</strong> your mood score, the date and time, and
                any factors and notes you add. This can say something about your health, so please only record what
                you&apos;re comfortable storing.
              </li>
              <li>
                <strong className="font-medium text-foreground">Technical logs:</strong> our hosting providers record
                requests to the app, including IP addresses, to keep it running and secure.
              </li>
            </List>
          </Section>

          <Section title="Signing in with Google">
            <p>
              If you sign in with Google, the app receives your name, email address and profile picture. They are used
              only to sign you in and show who is signed in. The app can&apos;t see your Gmail, calendar, files or
              contacts.
            </p>
          </Section>

          <Section title="Why it is used">
            <p>
              Your data is used only to provide the app, keep it secure and fix problems. Under UK data protection law,
              account, task and time data is used to provide the service you signed up for, and technical logs are used
              for our legitimate interest in keeping it secure. Mood data is only stored with your explicit consent,
              which the app asks for before saving your first entry, along with the date you gave it. Recording moods is
              optional. You can withdraw your consent from your journal at any time, which deletes all your mood entries.
            </p>
          </Section>

          <Section title="How it is protected">
            <p>
              Data is encrypted while it travels between your browser and the app. Task and subtask titles, task
              descriptions, categories, mood factors and all notes are also encrypted before they are saved to the
              database, with a separate key for each person.
            </p>
            <p>
              Mood scores, ratings, dates, times and durations don&apos;t have that extra encryption. This is also not
              end-to-end encryption: the server has to decrypt your data to show it to you, so whoever runs the app
              could technically access it.
            </p>
          </Section>

          <Section title="Who else handles it">
            <p>These companies process data so the app can work:</p>
            <List>
              <li>
                <ExternalLink href="https://clerk.com/legal/privacy">Clerk</ExternalLink> handles accounts and sign-in.
              </li>
              <li>
                <ExternalLink href="https://vercel.com/legal/privacy-policy">Vercel</ExternalLink> hosts the website.
              </li>
              <li>
                <ExternalLink href="https://www.salesforce.com/company/legal/privacy/">Heroku (Salesforce)</ExternalLink>{' '}
                hosts the server and database, in the United States.
              </li>
              <li>
                <ExternalLink href="https://policies.google.com/privacy">Google</ExternalLink> confirms who you are, if
                you sign in with it.
              </li>
            </List>
            <p>
              This means your data is stored and processed outside the UK. It isn&apos;t shared with anyone else unless
              the law requires it.
            </p>
          </Section>

          <Section title="Cookies and browser storage">
            <p>
              Clerk uses cookies to keep you signed in and protect your account. The app also keeps some data in your
              browser, including recent tasks and category colours, timer data, changes and mood entries that
              haven&apos;t been saved yet, and your light or dark theme. None of it is used for advertising or tracking.
            </p>
            <p>
              Signing out with the app&apos;s Sign Out button removes all of that from the browser except the theme. If
              something hasn&apos;t been saved yet, the app tries to save it first and warns you if it can&apos;t.
            </p>
          </Section>

          <Section title="How long it is kept">
            <p>
              Your data is kept until you delete it or your account. Archived tasks are hidden, not
              deleted. Focus and time history is kept when you delete the task it belongs to, but you can delete those
              entries separately. Our providers may keep logs and recovery copies for a limited time afterwards.
            </p>
          </Section>

          <Section title="Your choices and rights">
            <p>
              You can delete tasks, subtasks, mood entries and time entries in the app. To delete your account and
              everything in it, select your name in the menu and choose Delete account. If you can&apos;t sign in, email{' '}
              {CONTACT_EMAIL} from the address you signed up with.
            </p>
            <p>
              You can also ask for a copy of your data, ask for it to be corrected or deleted, or object to or restrict
              how it is used. You&apos;ll get a reply within one month. If you&apos;re unhappy with how your data is
              handled, you can complain to the{' '}
              <ExternalLink href="https://ico.org.uk/make-a-complaint/">Information Commissioner&apos;s Office</ExternalLink>.
            </p>
          </Section>

          <Section title="Changes to this policy">
            <p>If this policy changes, the new version will be posted here with a new date.</p>
          </Section>
        </article>
      </PageInset>
    </main>
  );
}
