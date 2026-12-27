import React from 'react';
import PageInset from '@/components/PageInset';

/** Who runs the app and how to reach them, as shown on the privacy policy and terms of use. */
export const OPERATOR = 'Iain Kirkham';
const CONTACT_EMAIL = 'hello@iainkirkham.dev';

interface PolicyPageProps {
  title: string;
  lastUpdated: string;
  intro: React.ReactNode;
  children: React.ReactNode;
}

export function PolicyPage({ title, lastUpdated, intro, children }: PolicyPageProps) {
  return (
    <main className="min-h-[calc(100vh-4rem)] bg-background py-16 sm:py-20">
      <PageInset size="wide">
        <article className="max-w-2xl space-y-10 text-base leading-relaxed text-muted-foreground">
          <header className="space-y-3">
            <h1 className="text-3xl font-semibold leading-tight tracking-tight text-foreground">{title}</h1>
            <p className="text-sm">Last updated: {lastUpdated}</p>
            <p>{intro}</p>
          </header>
          {children}
        </article>
      </PageInset>
    </main>
  );
}

export function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-medium text-foreground">{title}</h2>
      {children}
    </section>
  );
}

export function List({ children }: { children: React.ReactNode }) {
  return <ul className="list-disc space-y-2 pl-5">{children}</ul>;
}

export function ExternalLink({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a href={href} className="text-primary underline underline-offset-4" target="_blank" rel="noreferrer">
      {children}
    </a>
  );
}

export function ContactEmail() {
  return (
    <a href={`mailto:${CONTACT_EMAIL}`} className="text-primary underline underline-offset-4">
      {CONTACT_EMAIL}
    </a>
  );
}
