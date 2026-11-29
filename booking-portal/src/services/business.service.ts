import { ApiError } from '@/lib/api-client';
import { addMinutesToIso } from '@/lib/timezone';
import {
    BusinessAgendaAppointment,
    BusinessAppointmentStatus,
    BusinessAvailabilitySlot,
    BusinessConnection,
    BusinessIncomeEntry,
    BusinessPaymentReview,
    CreateBusinessReservationPayload,
    CreatedBusinessReservation,
    RecordPaymentPayload,
    RecordPaymentResult,
    RefundResult,
    RefundStatus,
} from '@/types/booking.contracts';

/** La API agenda una cita de 20 minutos, con 10 minutos de separación. */
export const APPOINTMENT_DURATION_MINUTES = 20;

const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? '').replace(/\/+$/, '');

function apiUrl(): string {
    if (!API_URL) {
        throw new ApiError(
            503,
            'Falta NEXT_PUBLIC_API_URL. Configura la URL de la API en booking-portal/.env.local.'
        );
    }
    return API_URL;
}

function connectionKey(connection: BusinessConnection): string {
    return `${connection.businessId}:${connection.branchId}`;
}

export const businessKeys = {
    root: (connection: BusinessConnection) =>
        ['business', connectionKey(connection)] as const,
    agenda: (connection: BusinessConnection, date: string) =>
        ['business', connectionKey(connection), 'agenda', date] as const,
    agendaRange: (connection: BusinessConnection, dates: string[]) =>
        ['business', connectionKey(connection), 'agenda-range', ...dates] as const,
    income: (connection: BusinessConnection) =>
        ['business', connectionKey(connection), 'income'] as const,
    reviews: (connection: BusinessConnection) =>
        ['business', connectionKey(connection), 'reviews'] as const,
    overview: (connection: BusinessConnection, today: string) =>
        ['business', connectionKey(connection), 'overview', today] as const,
};

interface BackendErrorBody {
    error?: string;
    message?: string;
}

async function parseError(response: Response): Promise<never> {
    const body = (await response.json().catch(() => ({}))) as BackendErrorBody;
    throw new ApiError(
        response.status,
        body.error ?? body.message ?? 'No se pudo completar la solicitud.'
    );
}

function generateIdempotencyKey(): string {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
        return `web_${crypto.randomUUID().replace(/-/g, '')}`;
    }
    return `web_${Date.now()}_${Math.random().toString(36).slice(2, 14)}`;
}

async function adminRequest<T>(
    connection: BusinessConnection,
    path: string,
    options: { method?: 'GET' | 'POST' | 'PATCH'; body?: unknown } = {}
): Promise<T> {
    const { method = 'GET', body } = options;
    const headers: Record<string, string> = {
        Authorization: `Bearer ${connection.token}`,
        Accept: 'application/json',
    };
    if (body !== undefined) {
        headers['Content-Type'] = 'application/json';
    }
    if (method === 'POST') {
        headers['idempotency-key'] = generateIdempotencyKey();
    }

    let response: Response;
    try {
        response = await fetch(
            `${apiUrl()}/admin/negocios/${connection.businessId}/sucursales/${
                connection.branchId
            }/${path}`,
            {
                method,
                cache: 'no-store',
                headers,
                body: body === undefined ? undefined : JSON.stringify(body),
            }
        );
    } catch {
        throw new ApiError(
            0,
            'No se pudo conectar con la API. Revisa NEXT_PUBLIC_API_URL y que el backend esté activo.'
        );
    }

    if (!response.ok) {
        return parseError(response);
    }

    return (await response.json()) as T;
}

interface BackendAppointment {
    id: string;
    first_name: string;
    last_name: string;
    service_id: string;
    starts_at: string;
    status: BusinessAppointmentStatus;
}

function toAppointment(row: BackendAppointment): BusinessAgendaAppointment {
    return {
        id: row.id,
        firstName: row.first_name,
        lastName: row.last_name,
        serviceId: row.service_id,
        startsAt: row.starts_at,
        status: row.status,
        endsAt: addMinutesToIso(row.starts_at, APPOINTMENT_DURATION_MINUTES),
    };
}

interface BackendIncomeEntry {
    recipient: 'branch' | 'platform';
    gross_minor: string;
    refunded_minor: string;
}

interface BackendPaymentReview {
    id: string;
    reason: BusinessPaymentReview['reason'];
    created_at: string;
    payment_id: string;
    appointment_id: string;
    reference: string;
    amount_minor: string;
}

interface BackendPaymentResult {
    id: string;
    status: RecordPaymentResult['status'];
    requires_review: boolean;
}

interface BackendRefundResult {
    id: string;
    authorized_by: string;
    issued_by: string | null;
    status: RefundStatus;
    stripe_refund_id: string | null;
}

interface BackendReservation {
    id: string;
    status: BusinessAppointmentStatus;
    starts_at: string;
    expires_at: string | null;
}

function toReservation(row: BackendReservation): CreatedBusinessReservation {
    return {
        id: row.id,
        status: row.status,
        startsAt: row.starts_at,
        expiresAt: row.expires_at,
    };
}

async function publicRequest<T>(
    path: string,
    options: RequestInit = {}
): Promise<T> {
    let response: Response;
    try {
        response = await fetch(`${apiUrl()}${path}`, {
            ...options,
            cache: 'no-store',
            headers: {
                'Content-Type': 'application/json',
                ...options.headers,
            },
        });
    } catch {
        throw new ApiError(
            0,
            'No se pudo conectar con la API. Revisa NEXT_PUBLIC_API_URL y que el backend esté activo.'
        );
    }

    if (!response.ok) {
        return parseError(response);
    }

    return (await response.json()) as T;
}

async function getAgendaForDate(
    connection: BusinessConnection,
    date: string
): Promise<BusinessAgendaAppointment[]> {
    const data = await adminRequest<{ appointments: BackendAppointment[] }>(
        connection,
        `agenda?date=${encodeURIComponent(date)}`
    );
    return (data.appointments ?? []).map(toAppointment);
}

export interface BusinessService {
    testConnection(connection: BusinessConnection, date: string): Promise<void>;
    getAgenda(
        connection: BusinessConnection,
        date: string
    ): Promise<BusinessAgendaAppointment[]>;
    getAgendaRange(
        connection: BusinessConnection,
        dates: string[]
    ): Promise<BusinessAgendaAppointment[]>;
    getIncome(connection: BusinessConnection): Promise<BusinessIncomeEntry[]>;
    getPaymentReviews(
        connection: BusinessConnection
    ): Promise<BusinessPaymentReview[]>;
    getAvailability(params: {
        connection: BusinessConnection;
        date: string;
        serviceId: string;
    }): Promise<BusinessAvailabilitySlot[]>;
    createReservation(params: {
        connection: BusinessConnection;
        payload: CreateBusinessReservationPayload;
    }): Promise<CreatedBusinessReservation>;
    rescheduleAppointment(
        connection: BusinessConnection,
        appointmentId: string,
        startsAt: string
    ): Promise<BusinessAgendaAppointment>;
    completeAppointment(
        connection: BusinessConnection,
        appointmentId: string
    ): Promise<void>;
    markNoShow(
        connection: BusinessConnection,
        appointmentId: string
    ): Promise<void>;
    recordPayment(
        connection: BusinessConnection,
        appointmentId: string,
        payload: RecordPaymentPayload
    ): Promise<RecordPaymentResult>;
    authorizeRefund(
        connection: BusinessConnection,
        paymentId: string
    ): Promise<RefundResult>;
    issueRefund(
        connection: BusinessConnection,
        paymentId: string
    ): Promise<RefundResult>;
    updateServicePrice(
        connection: BusinessConnection,
        serviceId: string,
        priceMinor: number
    ): Promise<{ id: string; priceMinor: number }>;
}

export const businessService: BusinessService = {
    async testConnection(connection, date) {
        await adminRequest<{ appointments: BackendAppointment[] }>(
            connection,
            `agenda?date=${encodeURIComponent(date)}`
        );
    },

    async getAgenda(connection, date) {
        return getAgendaForDate(connection, date);
    },

    async getAgendaRange(connection, dates) {
        const days = await Promise.all(
            dates.map((date) => getAgendaForDate(connection, date))
        );
        const unique = new Map<string, BusinessAgendaAppointment>();
        days.flat().forEach((appointment) => unique.set(appointment.id, appointment));
        return Array.from(unique.values()).sort(
            (a, b) =>
                new Date(a.startsAt).getTime() - new Date(b.startsAt).getTime()
        );
    },

    async getIncome(connection) {
        const data = await adminRequest<{ income: BackendIncomeEntry[] }>(
            connection,
            'ingresos'
        );
        return (data.income ?? []).map((entry) => ({
            recipient: entry.recipient,
            grossMinor: Number(entry.gross_minor),
            refundedMinor: Number(entry.refunded_minor),
        }));
    },

    async getPaymentReviews(connection) {
        const data = await adminRequest<{ reviews: BackendPaymentReview[] }>(
            connection,
            'pagos/revisiones'
        );
        return (data.reviews ?? []).map((review) => ({
            id: review.id,
            reason: review.reason,
            createdAt: review.created_at,
            paymentId: review.payment_id,
            appointmentId: review.appointment_id,
            reference: review.reference,
            amountMinor: Number(review.amount_minor),
        }));
    },

    async getAvailability({ connection, date, serviceId }) {
        const query = new URLSearchParams({ date, serviceId });
        const data = await publicRequest<{ slots: BusinessAvailabilitySlot[] }>(
            `/negocios/${connection.publicSlug}/sucursales/${connection.branchId}/disponibilidad?${query}`
        );
        return data.slots ?? [];
    },

    async createReservation({ connection, payload }) {
        const data = await publicRequest<BackendReservation>(
            `/negocios/${connection.publicSlug}/sucursales/${connection.branchId}/reservas`,
            {
                method: 'POST',
                headers: {
                    'idempotency-key': generateIdempotencyKey(),
                },
                body: JSON.stringify({
                    firstName: payload.firstName,
                    lastName: payload.lastName,
                    serviceId: payload.serviceId,
                    startsAt: payload.startsAt,
                    paymentMode: payload.paymentMode ?? 'in_person',
                }),
            }
        );
        return toReservation(data);
    },

    async rescheduleAppointment(connection, appointmentId, startsAt) {
        const row = await adminRequest<BackendAppointment>(
            connection,
            `reservas/${appointmentId}/reprogramacion`,
            { method: 'POST', body: { startsAt } }
        );
        return toAppointment(row);
    },

    async completeAppointment(connection, appointmentId) {
        await adminRequest(connection, `reservas/${appointmentId}/completar`, {
            method: 'POST',
        });
    },

    async markNoShow(connection, appointmentId) {
        await adminRequest(connection, `reservas/${appointmentId}/inasistencia`, {
            method: 'POST',
        });
    },

    async recordPayment(connection, appointmentId, payload) {
        const data = await adminRequest<BackendPaymentResult>(
            connection,
            `reservas/${appointmentId}/pagos`,
            { method: 'POST', body: payload }
        );
        return {
            id: data.id,
            status: data.status,
            requiresReview: data.requires_review,
        };
    },

    async authorizeRefund(connection, paymentId) {
        const data = await adminRequest<BackendRefundResult>(
            connection,
            `pagos/${paymentId}/reembolso/autorizar`,
            { method: 'POST' }
        );
        return {
            id: data.id,
            authorizedBy: data.authorized_by,
            issuedBy: data.issued_by,
            status: data.status,
            stripeRefundId: data.stripe_refund_id,
        };
    },

    async issueRefund(connection, paymentId) {
        const data = await adminRequest<BackendRefundResult>(
            connection,
            `pagos/${paymentId}/reembolso/emitir`,
            { method: 'POST' }
        );
        return {
            id: data.id,
            authorizedBy: data.authorized_by,
            issuedBy: data.issued_by,
            status: data.status,
            stripeRefundId: data.stripe_refund_id,
        };
    },

    async updateServicePrice(connection, serviceId, priceMinor) {
        // El CORS del backend no admite PATCH desde el navegador; este puente
        // same-origin reenvía el token del usuario y mantiene el RBAC de la API.
        let response: Response;
        try {
            response = await fetch(
                `/api/business/servicios/${serviceId}/precio`,
                {
                    method: 'PATCH',
                    cache: 'no-store',
                    headers: {
                        'Content-Type': 'application/json',
                        Authorization: `Bearer ${connection.token}`,
                        'x-business-id': connection.businessId,
                        'x-branch-id': connection.branchId,
                    },
                    body: JSON.stringify({ priceMinor }),
                }
            );
        } catch {
            throw new ApiError(
                0,
                'No se pudo conectar con el puente de tarifas. Revisa que Next.js esté activo.'
            );
        }

        if (!response.ok) {
            return parseError(response);
        }

        const data = (await response.json()) as {
            id: string;
            price_minor: string;
        };
        return { id: data.id, priceMinor: Number(data.price_minor) };
    },
};
