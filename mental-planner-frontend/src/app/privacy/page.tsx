import type { Metadata } from 'next';
import { ContactEmail, ExternalLink, List, OPERATOR, PolicyPage, Section } from '@/components/PolicyPage';

export const metadata: Metadata = {
  title: 'Privacy policy - ADHD Focus Companion',
  description: 'What ADHD Focus Companion stores about you, why, and how to delete it.',
};

export default function PrivacyPolicy() {
  return (
    <PolicyPage
      title="Privacy policy"
      lastUpdated="27 December 2026"
      intro="ADHD Focus Companion is a planner and focus timer. It stores what you put into it so it can show it back to you. It has no adverts or analytics, and your data is never sold."
    >
      <Section title="Who runs it">
        <p>
          The app is run by {OPERATOR}, who is responsible for your data. For any question or request, email{' '}
          <ContactEmail />.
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
            <strong className="font-medium text-foreground">Tasks:</strong> titles, descriptions, categories, their
            colours and which are important to you, subtasks, dates, whether a task is important or urgent, and planned
            and tracked time.
          </li>
          <li>
            <strong className="font-medium text-foreground">Focus and time history:</strong> when you worked and for
            how long, and any notes or ratings you add.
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
          for our legitimate interest in keeping it secure.
        </p>
      </Section>

      <Section title="How it is protected">
        <p>
          Data is encrypted while it travels between your browser and the app. Task and subtask titles, task
          descriptions, categories and all notes are also encrypted before they are saved to the
          database, with a separate key for each person.
        </p>
        <p>
          Ratings, dates, times and durations don&apos;t have that extra encryption. This is also not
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
          This means your data is stored and processed outside the UK, mainly in the United States. Clerk, Vercel and
          Salesforce have each signed up to the UK-US data bridge (the UK Extension to the EU-US Data Privacy
          Framework), which the UK government has approved for protecting data sent there. Your data isn&apos;t
          shared with anyone else unless the law requires it.
        </p>
      </Section>

      <Section title="Cookies and browser storage">
        <p>
          Clerk uses cookies to keep you signed in and protect your account. The app also keeps some data in your
          browser, including recent tasks and category settings, timer data, changes that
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
          entries separately.
        </p>
        <p>
          Deleted data can stay in our database backups for up to two weeks. Our providers may also keep logs and
          recovery copies for a limited time.
        </p>
        <p>
          Trying the demo creates a temporary account with made-up details. After a day it is out of date, and it is
          deleted with everything in it the next time someone opens the demo. You can also delete it yourself.
        </p>
      </Section>

      <Section title="Your choices and rights">
        <p>
          You can delete tasks, subtasks and time entries in the app. To delete your account and
          everything in it, select your name in the menu and choose Delete account. If you can&apos;t sign in, email{' '}
          <ContactEmail /> from the address you signed up with.
        </p>
        <p>
          You can also ask for a copy of your data, ask for it to be corrected or deleted, or object to or restrict
          how it is used. You&apos;ll get a reply within one month.
        </p>
        <p>
          If you&apos;re unhappy with how your data is handled, you can complain by emailing <ContactEmail />.
          You&apos;ll hear that your complaint has arrived within 30 days, and then what was decided as soon as
          possible. You can also complain to the{' '}
          <ExternalLink href="https://ico.org.uk/make-a-complaint/">Information Commissioner&apos;s Office</ExternalLink>.
        </p>
      </Section>

      <Section title="Changes to this policy">
        <p>If this policy changes, the new version will be posted here with a new date.</p>
      </Section>
    </PolicyPage>
  );
}
