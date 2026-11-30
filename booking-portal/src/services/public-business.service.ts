import { ApiError } from '@/lib/api-client';
import { notFound } from 'next/navigation';
import type { SalonProfile } from '@/types/booking.contracts';
import { mockGetSalonProfile } from './mocks/salon.mock';

interface PublicBusiness {
    id: string;
    slug: string;
    branches: Array<{
        id: string;
        name: string;
        services: Array<{ id: string; name: string; priceMinor: string }>;
    }>;
}

export interface PortalBusiness {
    slug: string;
    name: string;
    branches: SalonProfile[];
}

// Solo se llama desde páginas de servidor; API_URL apunta a la red interna de Docker.
export async function getPublicBusiness(slug: string): Promise<PortalBusiness> {
    if (process.env.NEXT_PUBLIC_USE_MOCKS === 'true') {
        const salon = await mockGetSalonProfile(slug);
        return { slug: salon.slug, name: salon.name, branches: [salon] };
    }

    const baseUrl = (process.env.API_URL || process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000').replace(/\/$/, '');
    const response = await fetch(`${baseUrl}/negocios/${encodeURIComponent(slug)}`, { cache: 'no-store' });
    if (!response.ok) {
        throw new ApiError(response.status, 'No se pudo cargar el negocio');
    }
    const business = await response.json() as PublicBusiness;
    return {
        slug: business.slug,
        name: business.slug,
        branches: business.branches.map((branch) => ({
            id: business.id,
            business_id: business.id,
            branch_id: branch.id,
            slug: business.slug,
            name: business.slug,
            address: branch.name,
            currency: 'USD',
            timezone: 'America/El_Salvador',
            paymentPolicy: 'IN_PERSON',
            staff: [],
            services: branch.services.map((service) => ({
                id: service.id,
                category: 'Servicios',
                name: service.name,
                durationMinutes: 20,
                price: Number(service.priceMinor) / 100,
                staffIds: [],
            })),
        })),
    };
}

export async function getPublicBusinessOrNotFound(slug: string): Promise<PortalBusiness> {
    try {
        return await getPublicBusiness(slug);
    } catch (error) {
        if (error instanceof ApiError && error.status === 404) notFound();
        throw error;
    }
}
