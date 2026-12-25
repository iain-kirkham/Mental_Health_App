import { Pencil, Timer, Zap } from "lucide-react";
import { cn } from "@/lib/utils";
import type { TimeEntrySource } from "@/types";

const ICONS = { MANUAL: Pencil, FOCUS: Zap, STOPWATCH: Timer };

export default function SourceIcon({ source, className }: { source: TimeEntrySource; className?: string }) {
  const Icon = ICONS[source];
  return <Icon className={cn("shrink-0 text-muted-foreground", className)} aria-hidden="true" />;
}
