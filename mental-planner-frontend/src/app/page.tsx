import Link from 'next/link';
import { CalendarDays, Timer } from 'lucide-react';
import DemoButton from '@/components/demo/DemoButton';
import PlannerSample from '@/components/home/PlannerSample';
import PageInset from '@/components/PageInset';

const tools = [
  {
    href: '/planner',
    icon: CalendarDays,
    name: 'Planner',
    description: 'Lay tasks across the week, drag them where they fit, break them into subtasks.',
    cta: 'Open planner',
  },
  {
    href: '/timer',
    icon: Timer,
    name: 'Focus sessions',
    description: 'Run a focus timer against a task, or just start one and see where it goes.',
    cta: 'Start a session',
  },
];

export default function Home() {
  return (
    <main className="min-h-[calc(100vh-4rem)] bg-background py-12 sm:py-16">
      <PageInset size="wide">
        <div className="grid gap-x-12 gap-y-6 lg:grid-cols-[1.4fr_1fr] lg:items-end">
          <h1 className="text-balance text-5xl font-semibold leading-none tracking-tighter text-foreground sm:text-7xl">
            A calmer way to get through the day.
          </h1>
          <div>
            <p className="max-w-md text-base leading-relaxed text-muted-foreground">
              Built for brains that don&apos;t do rigid time-blocking - flexible tools instead of a schedule that falls apart the moment something interrupts it.
            </p>
            <DemoButton />
          </div>
        </div>

        <section aria-labelledby="sample-heading" className="mt-12 rounded-xl bg-card p-4 sm:mt-16 sm:p-6">
          <h2 id="sample-heading" className="px-1 text-lg font-semibold tracking-tight text-foreground">
            Something came up? Move a task.
          </h2>
          <p className="mb-6 mt-1 px-1 text-sm text-muted-foreground">
            <span className="pointer-coarse:hidden">Drag any of these to another day.</span>
            <span className="hidden pointer-coarse:inline">Hold any of these, then drag it to another day.</span>
            {' '}It&apos;s only a sample, so nothing is saved.
          </p>
          <PlannerSample />
        </section>

        <div className="mt-12 grid gap-x-12 gap-y-8 sm:mt-16 sm:grid-cols-2">
          {tools.map(({ href, icon: Icon, name, description, cta }) => (
            <Link
              key={href}
              href={href}
              className="group flex items-start gap-4 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-4 focus-visible:ring-offset-background"
            >
              <Icon className="mt-1 h-5 w-5 shrink-0 text-primary" aria-hidden />
              <div>
                <h2 className="text-lg font-semibold tracking-tight text-foreground">{name}</h2>
                <p className="mt-1 max-w-sm text-sm leading-relaxed text-muted-foreground">{description}</p>
                <span className="mt-3 block text-sm font-medium text-primary underline-offset-4 group-hover:underline">{cta}</span>
              </div>
            </Link>
          ))}
        </div>

        <footer className="mt-16 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-t border-border pt-6 text-sm text-muted-foreground/80">
          <p>Made by one ADHD brain, for others like it.</p>
          <div className="flex flex-wrap gap-x-6 gap-y-2">
            <Link href="/privacy" className="underline underline-offset-4 hover:text-foreground">
              Privacy policy
            </Link>
            <Link href="/terms" className="underline underline-offset-4 hover:text-foreground">
              Terms of use
            </Link>
          </div>
        </footer>
      </PageInset>
    </main>
  );
}
