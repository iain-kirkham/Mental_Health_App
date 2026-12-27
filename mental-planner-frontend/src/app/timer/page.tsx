import type { Metadata } from "next";
import Timer from "@/components/Timer";

export const metadata: Metadata = { title: "Timer - ADHD Focus Companion" };

export default function TimerPage() {
    return (
        <main>
            <Timer/>
        </main>
    );
}
