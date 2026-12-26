'use client'

import Link from "next/link";
import { BookOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import MoodForm from "@/components/mood/MoodForm";
import PageHeader from "@/components/PageHeader";

export default function MoodTracker() {
    return (
        <>
            <PageHeader title="How are you feeling?">
                <Link href="/mood-tracker/history">
                    <Button variant="ghost" size="sm">
                        <BookOpen className="mr-2 h-4 w-4" />
                        View journal history
                    </Button>
                </Link>
            </PageHeader>

            <MoodForm />
        </>
    );
}
