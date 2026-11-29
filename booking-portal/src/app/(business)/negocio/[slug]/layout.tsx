import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { BusinessGate } from '@/components/business/BusinessGate';
import { BusinessProvider } from '@/components/business/BusinessProvider';
import { BusinessShell } from '@/components/business/BusinessShell';
import type { BusinessProfile } from '@/types/booking.contracts';

/**
 * El panel depende de la sesión del navegador y de la API administrativa, por
 * lo que la ruta se renderiza en cada solicitud en lugar de prerenderizarse.
 */
export const instant = false;

interface BusinessLayoutProps {
    children: ReactNode;
    params: Promise<{ slug: string }>;
}

export const metadata: Metadata = {
    title: 'Panel de negocio',
    description:
        'Consulta la agenda, las citas, los pagos y las tarifas del negocio.',
};

function getProfile(slug: string): BusinessProfile {
    return {
        slug,
        name: process.env.BUSINESS_NAME?.trim() || slug,
        // La API opera en UTC−6 y usa esta zona para interpretar las fechas.
        timezone: 'America/El_Salvador',
        currency: process.env.BUSINESS_CURRENCY?.trim() || 'USD',
    };
}

export default async function BusinessLayout({
    children,
    params,
}: BusinessLayoutProps) {
    const { slug } = await params;
    const profile = getProfile(slug);

    return (
        <BusinessProvider profile={profile}>
            <BusinessGate profile={profile}>
                <BusinessShell profile={profile}>{children}</BusinessShell>
            </BusinessGate>
        </BusinessProvider>
    );
}
