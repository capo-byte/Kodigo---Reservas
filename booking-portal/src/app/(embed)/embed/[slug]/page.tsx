import type { Metadata } from 'next';
import { getPublicBusinessOrNotFound } from '@/services/public-business.service';
import { BranchBooking } from '@/components/booking/BranchBooking';
import { EmbedIframeBridge } from '@/components/embed/EmbedIframeBridge';
import { CalendarCheck } from 'lucide-react';
import Link from 'next/link';

interface EmbedPageProps {
    params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: EmbedPageProps): Promise<Metadata> {
    const { slug } = await params;

    const business = await getPublicBusinessOrNotFound(slug);
    return {
        title: `${business.name} — Widget de Reserva`,
        description: `Agenda tu cita en ${business.name}.`,
    };
}

export default async function SalonEmbedPage({ params }: EmbedPageProps) {
    const { slug } = await params;

    const business = await getPublicBusinessOrNotFound(slug);

    return (
        <main className="mx-auto w-full max-w-5xl space-y-4 p-4">
            <header className="mb-6 flex flex-wrap items-center justify-between gap-4 border-b pb-4">
                <div className="flex min-w-0 items-center gap-3">
                    <div className="min-w-0">
                        <h1 className="truncate text-lg font-bold tracking-tight">{business.name}</h1>
                    </div>
                </div>
                <Link
                    href={`/booking/history?salon=${encodeURIComponent(business.slug)}`}
                    className="inline-flex shrink-0 items-center gap-2 rounded-xl border border-border bg-card px-4 py-2 text-xs font-semibold text-foreground shadow-xs transition-all hover:border-foreground/25 hover:bg-accent active:scale-[0.98]"
                >
                    <CalendarCheck className="h-3.5 w-3.5 text-primary" />
                    <span>Ver mis citas</span>
                </Link>
            </header>

            <BranchBooking branches={business.branches} embedded />
            <EmbedIframeBridge slug={business.slug} />
        </main>
    );
}
