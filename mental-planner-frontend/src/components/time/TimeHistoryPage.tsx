'use client'

import React, { useState } from 'react';
import Link from 'next/link';
import { ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import PillToggle from '@/components/PillToggle';
import DayView from '@/components/time/DayView';
import TimeHistory from '@/components/time/TimeHistory';
import PageHeader from '@/components/PageHeader';
import { useInBrowser } from '@/hooks/useInBrowser';

export default function TimeHistoryPage() {
    const [view, setView] = useState<'day' | 'all'>('day');
    const inBrowser = useInBrowser();

    return (
        <>
            <PageHeader title="Time history">
                <PillToggle
                    label="View"
                    options={[
                        { label: 'Day', value: 'day' },
                        { label: 'All entries', value: 'all' },
                    ]}
                    value={view}
                    onChange={setView}
                />
                <Button asChild variant="ghost" size="sm">
                    <Link href="/timer" aria-label="Back to timer">
                        <ArrowLeft aria-hidden="true" />
                        <span className="hidden sm:inline">Back to timer</span>
                    </Link>
                </Button>
            </PageHeader>

            <div className="mx-auto w-full max-w-3xl px-3 py-6 md:px-4 sm:py-8">
                {view === 'all' ? <TimeHistory /> : inBrowser && <DayView />}
            </div>
        </>
    );
}
