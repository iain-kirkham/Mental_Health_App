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

const idOf = (title: string) => title.toLowerCase().replace(/[^a-z]+/g, '-');

/** `children` are its Sections, which are also listed beside it where there is room. */
export function PolicyPage({ title, lastUpdated, intro, children }: PolicyPageProps) {
  return (
    <main className="py-10 sm:py-16">
      <PageInset size="wide" className="grid gap-x-16 lg:grid-cols-[minmax(0,42rem)_1fr]">
        <article className="space-y-10 text-base leading-relaxed text-foreground">
          <header className="space-y-4">
            <h1 className="text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">{title}</h1>
            <p className="text-lg leading-relaxed">{intro}</p>
            <p className="text-sm text-muted-foreground">Last updated: {lastUpdated}</p>
          </header>
          {children}
        </article>
        <nav aria-label="On this page" className="sticky top-24 hidden self-start lg:block">
          <ul className="space-y-1 text-sm">
            {React.Children.toArray(children).map((child) => {
              if (!React.isValidElement<SectionProps>(child)) return null;
              return (
                <li key={child.props.title}>
                  <a
                    href={`#${idOf(child.props.title)}`}
                    className="block rounded-md px-3 py-1.5 text-muted-foreground transition-colors hover:bg-card hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    {child.props.title}
                  </a>
                </li>
              );
            })}
          </ul>
        </nav>
      </PageInset>
    </main>
  );
}

type SectionProps = { title: string; children: React.ReactNode };

export function Section({ title, children }: SectionProps) {
  return (
    <section id={idOf(title)} className="scroll-mt-24 space-y-3">
      <h2 className="text-xl font-semibold tracking-tight">{title}</h2>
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
