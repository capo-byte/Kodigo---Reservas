export type PaymentPolicy = 'FREE' | 'DEPOSIT' | 'FULL_PREPAYMENT' | 'IN_PERSON';

export interface StaffMember {
    id: string;
    name: string;
    role: string;
    avatarUrl?: string;
    /** Datos de contacto visibles solo en el panel de negocio */
    phone?: string;
    email?: string;
    /** Color de identificación usado en la agenda */
    color?: string;
    isActive?: boolean;
    /** Días de la semana en los que trabaja (0 = domingo) */
    workDays?: number[];
}

export interface ServiceItem {
    id: string;
    category: string;
    name: string;
    description?: string;
    durationMinutes: number;
    price: number; // En centavos o unidad decimal acordada (ej. 15.00)
    staffIds: string[]; // IDs de empleados habilitados para este servicio
}

export interface SalonProfile {
    id: string;
    business_id: string;
    branch_id: string;
    slug: string;
    name: string;
    tagline?: string;         // Ej. "Cortes de precisión, barbería clásica y cuidado capilar"
    logoUrl?: string;
    coverImageUrl?: string;   // Banner superior del salón
    address: string;
    googleMapsUrl?: string;
    phone?: string;           // Contacto rápido del salón
    currency: string;
    timezone: string;
    paymentPolicy: PaymentPolicy;
    depositPercentage?: number;
    services: ServiceItem[];
    staff: StaffMember[];
}

export interface TimeSlot {
    startTime: string; // ISO 8601 UTC, ej. "2026-11-25T15:00:00Z"
    endTime: string;
    availableStaffIds: string[];
}

export type PaymentMode = 'online' | 'in_person';

export interface CreateBookingPayload {
    slug: string;
    branchId: string;
    firstName: string;
    lastName: string;
    serviceId: string;
    startsAt: string; // ISO 8601 con offset, ej. "2026-11-25T15:00:00-06:00"
    paymentMode?: PaymentMode;
}

export interface CreateBookingResponse {
    id: string;
    status: 'confirmed' | 'pending' | 'completed' | 'cancelled' | 'expired' | 'no_show';
    starts_at: string;
    expires_at: string | null;
}

export interface PaymentIntentPayload {
    appointmentId: string;
}

export interface PaymentIntentResponse {
    paymentId: string;
    clientSecret: string;
    amountMinor: number;
    status: string;
}

export type BookingStatus = 'CONFIRMED' | 'PENDING_PAYMENT' | 'CANCELLED';

export interface BookingDetails {
    id: string;
    manageToken: string;
    status: BookingStatus;
    paymentMethod?: 'LOCAL' | 'CARD';
    createdAt: string;
    startTime: string; // ISO 8601 UTC
    endTime: string;   // ISO 8601 UTC
    salon: {
        id: string;
        name: string;
        slug: string;
        address: string;
        timezone: string;
        googleMapsUrl?: string;
        logoUrl?: string;
        currency: string;
    };
    service: {
        id: string;
        name: string;
        durationMinutes: number;
        price: number;
        currency: string;
    };
    additionalServices?: Array<{
        id: string;
        name: string;
        durationMinutes: number;
        price: number;
        currency: string;
    }>;
    staff: {
        id: string;
        name: string;
        role: string;
        avatarUrl?: string;
    };
    customer: {
        name: string;
        phone: string;
        email: string;
    };
    paymentPolicy: PaymentPolicy;
    depositAmount?: number;
    cancelledAt?: string;
    cancellationReason?: string;
}

export interface CancelBookingPayload {
    manageToken: string;
    reason?: string;
}

export interface CancelBookingResponse {
    success: boolean;
    message: string;
    booking: BookingDetails;
}

/* -------------------------------------------------------------------------- */
/*          Contratos del panel de negocio (API administrativa real)          */
/* -------------------------------------------------------------------------- */

/** Estados persistidos por la API en `appointments.status`. */
export type BusinessAppointmentStatus =
    | 'pending'
    | 'confirmed'
    | 'completed'
    | 'cancelled'
    | 'expired'
    | 'no_show';

/** Cita tal como la devuelve `GET /admin/.../agenda`. */
export interface BusinessAppointment {
    id: string;
    firstName: string;
    lastName: string;
    serviceId: string;
    startsAt: string; // ISO 8601 UTC
    status: BusinessAppointmentStatus;
}

/** Cita con la duración operativa de 20 minutos aplicada para la agenda. */
export interface BusinessAgendaAppointment extends BusinessAppointment {
    endsAt: string; // ISO 8601 UTC
}

export type PaymentRecipient = 'branch' | 'platform';
export type PaymentStatus = 'pending' | 'failed' | 'paid';
export type PaymentMethod = 'external' | 'cash';
export type PaymentReviewReason = 'pending' | 'failed' | 'late' | 'duplicate';

/** Fila de `GET /admin/.../ingresos`. Los importes llegan en unidades menores. */
export interface BusinessIncomeEntry {
    recipient: PaymentRecipient;
    grossMinor: number;
    refundedMinor: number;
}

/** Fila de `GET /admin/.../pagos/revisiones`. */
export interface BusinessPaymentReview {
    id: string;
    reason: PaymentReviewReason;
    createdAt: string;
    paymentId: string;
    appointmentId: string;
    reference: string;
    amountMinor: number;
}

/** Cuerpo de `POST /admin/.../reservas/:id/pagos`. */
export interface RecordPaymentPayload {
    reference: string;
    recipient: PaymentRecipient;
    status: PaymentStatus;
    amountMinor: number;
    method: PaymentMethod;
}

export interface RecordPaymentResult {
    id: string;
    status: PaymentStatus;
    requiresReview: boolean;
}

export type RefundStatus =
    | 'authorized'
    | 'pending'
    | 'succeeded'
    | 'failed'
    | 'manual';

export interface RefundResult {
    id: string;
    authorizedBy: string;
    issuedBy: string | null;
    status: RefundStatus;
    stripeRefundId: string | null;
}

/** Horario ofrecido por `GET /negocios/:slug/sucursales/:branchId/disponibilidad`. */
export interface BusinessAvailabilitySlot {
    time: string; // HH:mm local
    startsAt: string; // ISO 8601 UTC
}

/** Reserva creada por el flujo público de la API. */
export interface CreateBusinessReservationPayload {
    firstName: string;
    lastName: string;
    serviceId: string;
    startsAt: string;
    paymentMode?: PaymentMode;
}

export interface CreatedBusinessReservation {
    id: string;
    status: BusinessAppointmentStatus;
    startsAt: string;
    expiresAt: string | null;
}

/** Datos de presentación que no expone la API; provienen del entorno. */
export interface BusinessProfile {
    slug: string;
    name: string;
    timezone: string;
    currency: string;
}

/**
 * Credenciales de la sesión del panel. El token es el que la API valida con
 * RBAC; se guarda solo en sessionStorage y nunca en el bundle.
 */
export interface BusinessConnection {
    businessId: string;
    branchId: string;
    publicSlug: string;
    token: string;
}
