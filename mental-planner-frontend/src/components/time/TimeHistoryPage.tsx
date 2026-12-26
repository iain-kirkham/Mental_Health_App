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
                <Link href="/focus">
                    <Button variant="ghost" size="sm">
                        <ArrowLeft className="mr-2 h-4 w-4" />
                        Back to timer
                    </Button>
                </Link>
            </PageHeader>

            <div className="space-y-6 px-3 py-3 md:px-4">
                <PillToggle
                    label="View"
                    options={[
                        { label: 'Day', value: 'day' },
                        { label: 'All entries', value: 'all' },
                    ]}
                    value={view}
                    onChange={setView}
                />
                {view === 'all' ? <TimeHistory /> : inBrowser && <DayView />}
            </div>
        </>
    );
}
