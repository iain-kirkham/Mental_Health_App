import type { Metadata } from "next";
import TimeHistoryPage from "@/components/time/TimeHistoryPage";

export const metadata: Metadata = { title: "Time history - ADHD Focus Companion" };

export default function TimeHistoryRoute() {
    return (
        <main>
            <TimeHistoryPage />
        </main>
    );
}
