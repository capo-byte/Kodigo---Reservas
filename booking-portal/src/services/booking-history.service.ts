import { z } from 'zod';
import type { SavedBooking } from '@/types/booking-view.contracts';

const STORAGE_KEY = 'kodigo_confirmed_bookings_v1';

const savedBookingSchema = z.object({
    id: z.string().uuid(),
    businessId: z.string().uuid(),
    branchId: z.string().uuid(),
    slug: z.string().min(1),
    businessName: z.string().min(1),
    branchName: z.string(),
    serviceName: z.string().min(1),
    startsAt: z.string().refine((value) => Number.isFinite(Date.parse(value))),
    timeZone: z.string().refine((value) => {
        try {
            new Intl.DateTimeFormat('es-SV', { timeZone: value });
            return true;
        } catch {
            return false;
        }
    }),
});

export function getSavedBookings(slug?: string): SavedBooking[] {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return [];
        const bookings = z.array(savedBookingSchema).parse(JSON.parse(raw));
        return bookings
            .filter((booking) => !slug || booking.slug === slug)
            .sort((a, b) => b.startsAt.localeCompare(a.startsAt));
    } catch {
        throw new Error('No se pudieron leer las citas guardadas en este navegador.');
    }
}

export function saveBooking(booking: SavedBooking): void {
    const validated = savedBookingSchema.parse(booking);
    const bookings = getSavedBookings().filter((existing) =>
        existing.businessId !== validated.businessId ||
        existing.branchId !== validated.branchId ||
        existing.id !== validated.id,
    );
    localStorage.setItem(STORAGE_KEY, JSON.stringify([...bookings, validated]));
}
