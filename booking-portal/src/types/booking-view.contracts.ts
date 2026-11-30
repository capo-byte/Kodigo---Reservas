import type { BookingDetails, CreateBookingResponse } from './booking.contracts';
import type { MockCreateBookingResponse } from '@/services/mocks/salon.mock';

export type BookingViewResult =
    | ({ source: 'api' } & CreateBookingResponse)
    | ({ source: 'mock' } & MockCreateBookingResponse);

export interface SavedBooking {
    id: string;
    businessId: string;
    branchId: string;
    slug: string;
    businessName: string;
    branchName: string;
    serviceName: string;
    startsAt: string;
    timeZone: string;
}

export type BookingHistoryItem =
    | { source: 'api'; booking: SavedBooking }
    | { source: 'mock'; booking: BookingDetails };
