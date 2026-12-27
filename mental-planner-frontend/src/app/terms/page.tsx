import type { Metadata } from 'next';
import Link from 'next/link';
import { ContactEmail, List, OPERATOR, PolicyPage, Section } from '@/components/PolicyPage';

export const metadata: Metadata = {
  title: 'Terms of use - ADHD Focus Companion',
  description: 'The terms for using ADHD Focus Companion.',
};

export default function TermsOfUse() {
  return (
    <PolicyPage
      title="Terms of use"
      lastUpdated="27 December 2026"
      intro="These terms apply when you use ADHD Focus Companion, a free planner, focus timer and mood tracker. By creating an account or using the app, you agree to them. If you don't agree, please don't use it."
    >
      <Section title="Who runs it">
        <p>
          The app is run by {OPERATOR}, an individual based in England. For any question, email <ContactEmail />.
        </p>
      </Section>

      <Section title="Not medical advice or a crisis service">
        <p>
          The app is for planning and personal reflection. It doesn&apos;t diagnose or treat ADHD or any other
          condition, and it isn&apos;t a replacement for a doctor or therapist. Nobody monitors what you write in it,
          including your mood entries.
        </p>
        <p>
          If you or someone else is in danger, call 999 or your local emergency number. In the UK, you can also call
          NHS 111 for urgent help, or Samaritans free on 116 123, at any time of day.
        </p>
      </Section>

      <Section title="Your account">
        <List>
          <li>You must be 18 or over to use the app.</li>
          <li>Keep your sign-in details safe, and email us if you think someone else has used your account.</li>
          <li>Your account is for you alone, so please don&apos;t share it.</li>
        </List>
      </Section>

      <Section title="Using it fairly">
        <p>Please don&apos;t:</p>
        <List>
          <li>break the law with it, or use it to harm someone</li>
          <li>try to get into other people&apos;s accounts or data</li>
          <li>disrupt or overload it, or try to get around its security.</li>
        </List>
      </Section>

      <Section title="What you put in it">
        <p>
          Your tasks, notes, moods and everything else you add stay yours. You allow the app to store and process them
          only so it can work for you. The{' '}
          <Link href="/privacy" className="text-primary underline underline-offset-4">
            privacy policy
          </Link>{' '}
          explains how your data is handled.
        </p>
      </Section>

      <Section title="What to expect from the app">
        <p>
          The app is free and run by one person. It may change, have faults or be unavailable at times, and features may
          be added or removed.
        </p>
        <p>
          There are currently no routine backups of the database, so lost data might not be recoverable. Please keep
          your own copy of anything important, and don&apos;t rely on the app as your only reminder for things like
          medication or appointments.
        </p>
      </Section>

      <Section title="Responsibility if something goes wrong">
        <p>
          The app is provided as it is, without promises that it will always work or suit your needs. As far as the law
          allows, we aren&apos;t responsible for losses we couldn&apos;t reasonably have expected, for losses you could
          have avoided by taking reasonable care, or for business losses.
        </p>
        <p>
          Nothing in these terms limits responsibility for death or personal injury caused by negligence, for fraud, or
          for anything else the law doesn&apos;t allow to be limited. Your legal rights as a consumer aren&apos;t
          affected.
        </p>
      </Section>

      <Section title="Ending your use">
        <p>
          You can stop at any time. To delete your account and everything in it, select your name in the menu and choose
          Delete account.
        </p>
        <p>
          We may suspend or close an account that seriously or repeatedly breaks these terms. If the app is ever shut
          down, we&apos;ll try to give you reasonable notice so you can copy anything you want to keep.
        </p>
      </Section>

      <Section title="Changes to these terms">
        <p>
          If these terms change, the new version will be posted here with a new date. If you don&apos;t agree with a
          change, you can stop using the app and delete your account.
        </p>
      </Section>

      <Section title="Which law applies">
        <p>
          These terms are governed by the law of England and Wales, and its courts can deal with any dispute. If you
          live somewhere else, you keep any consumer rights and access to local courts that the law there gives you.
        </p>
      </Section>
    </PolicyPage>
  );
}
