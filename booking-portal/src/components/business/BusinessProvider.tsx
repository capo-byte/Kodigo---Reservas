'use client';

import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useState,
    type ReactNode,
} from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { getTodayDateKey } from '@/lib/timezone';
import { businessKeys, businessService } from '@/services/business.service';
import {
    BusinessAgendaAppointment,
    BusinessConnection,
    BusinessProfile,
    CreateBusinessReservationPayload,
    CreatedBusinessReservation,
    RecordPaymentPayload,
    RecordPaymentResult,
    RefundResult,
} from '@/types/booking.contracts';

const SESSION_KEY = 'kodigo_business_connection';

function readStoredConnection(): BusinessConnection | null {
    try {
        const raw = window.sessionStorage.getItem(SESSION_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as Partial<BusinessConnection>;
        if (
            typeof parsed.businessId !== 'string' ||
            typeof parsed.branchId !== 'string' ||
            typeof parsed.publicSlug !== 'string' ||
            typeof parsed.token !== 'string'
        ) {
            return null;
        }
        return {
            businessId: parsed.businessId,
            branchId: parsed.branchId,
            publicSlug: parsed.publicSlug,
            token: parsed.token,
        };
    } catch {
        return null;
    }
}

interface BusinessActions {
    createReservation: (
        payload: CreateBusinessReservationPayload
    ) => Promise<CreatedBusinessReservation>;
    rescheduleAppointment: (
        appointmentId: string,
        startsAt: string
    ) => Promise<BusinessAgendaAppointment>;
    completeAppointment: (appointmentId: string) => Promise<void>;
    markNoShow: (appointmentId: string) => Promise<void>;
    recordPayment: (
        appointmentId: string,
        payload: RecordPaymentPayload
    ) => Promise<RecordPaymentResult>;
    authorizeRefund: (paymentId: string) => Promise<RefundResult>;
    issueRefund: (paymentId: string) => Promise<RefundResult>;
    updateServicePrice: (
        serviceId: string,
        priceMinor: number
    ) => Promise<{ id: string; priceMinor: number }>;
}

interface BusinessSessionContextValue {
    profile: BusinessProfile;
    connection: BusinessConnection | null;
    ready: boolean;
    connecting: boolean;
    connectError: string | null;
    connect: (connection: BusinessConnection) => Promise<void>;
    disconnect: () => void;
    actions: BusinessActions;
    refresh: () => Promise<void>;
}

const BusinessContext = createContext<BusinessSessionContextValue | null>(null);

interface BusinessProviderProps {
    profile: BusinessProfile;
    children: ReactNode;
}

export function BusinessProvider({ profile, children }: BusinessProviderProps) {
    const queryClient = useQueryClient();
    const [connection, setConnection] = useState<BusinessConnection | null>(null);
    const [ready, setReady] = useState(false);
    const [connecting, setConnecting] = useState(false);
    const [connectError, setConnectError] = useState<string | null>(null);

    useEffect(() => {
        // Se difiere el primer setState para no ejecutarlo durante el render.
        const timer = window.setTimeout(() => {
            setConnection(readStoredConnection());
            setReady(true);
        }, 0);
        return () => window.clearTimeout(timer);
    }, []);

    const refresh = useCallback(async () => {
        if (!connection) return;
        await queryClient.invalidateQueries({
            queryKey: businessKeys.root(connection),
        });
    }, [queryClient, connection]);

    const run = useCallback(
        async <T,>(operation: () => Promise<T>): Promise<T> => {
            const result = await operation();
            await refresh();
            return result;
        },
        [refresh]
    );

    const connect = useCallback(async (candidate: BusinessConnection) => {
        setConnecting(true);
        setConnectError(null);
        try {
            await businessService.testConnection(
                candidate,
                getTodayDateKey('America/El_Salvador')
            );
            window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(candidate));
            setConnection(candidate);
        } catch (error) {
            setConnectError(
                error instanceof Error
                    ? error.message
                    : 'No se pudo validar la conexión.'
            );
            throw error;
        } finally {
            setConnecting(false);
        }
    }, []);

    const disconnect = useCallback(() => {
        window.sessionStorage.removeItem(SESSION_KEY);
        setConnection(null);
        setConnectError(null);
        void queryClient.removeQueries({ queryKey: ['business'] });
    }, [queryClient]);

    const actions = useMemo<BusinessActions>(
        () => ({
            createReservation: (payload) =>
                run(() => {
                    if (!connection) {
                        throw new Error('Conecta la API antes de crear reservas.');
                    }
                    return businessService.createReservation({
                        connection,
                        payload,
                    });
                }),
            rescheduleAppointment: (appointmentId, startsAt) =>
                run(() => {
                    if (!connection) {
                        throw new Error('Conecta la API antes de reprogramar.');
                    }
                    return businessService.rescheduleAppointment(
                        connection,
                        appointmentId,
                        startsAt
                    );
                }),
            completeAppointment: (appointmentId) =>
                run(() => {
                    if (!connection) {
                        throw new Error('Conecta la API antes de completar citas.');
                    }
                    return businessService.completeAppointment(
                        connection,
                        appointmentId
                    );
                }),
            markNoShow: (appointmentId) =>
                run(() => {
                    if (!connection) {
                        throw new Error('Conecta la API antes de registrar inasistencias.');
                    }
                    return businessService.markNoShow(connection, appointmentId);
                }),
            recordPayment: (appointmentId, payload) =>
                run(() => {
                    if (!connection) {
                        throw new Error('Conecta la API antes de registrar pagos.');
                    }
                    return businessService.recordPayment(
                        connection,
                        appointmentId,
                        payload
                    );
                }),
            authorizeRefund: (paymentId) =>
                run(() => {
                    if (!connection) {
                        throw new Error('Conecta la API antes de autorizar reembolsos.');
                    }
                    return businessService.authorizeRefund(connection, paymentId);
                }),
            issueRefund: (paymentId) =>
                run(() => {
                    if (!connection) {
                        throw new Error('Conecta la API antes de emitir reembolsos.');
                    }
                    return businessService.issueRefund(connection, paymentId);
                }),
            updateServicePrice: (serviceId, priceMinor) =>
                run(() => {
                    if (!connection) {
                        throw new Error('Conecta la API antes de actualizar tarifas.');
                    }
                    return businessService.updateServicePrice(
                        connection,
                        serviceId,
                        priceMinor
                    );
                }),
        }),
        [run, connection]
    );

    const value = useMemo<BusinessSessionContextValue>(
        () => ({
            profile,
            connection,
            ready,
            connecting,
            connectError,
            connect,
            disconnect,
            actions,
            refresh,
        }),
        [
            profile,
            connection,
            ready,
            connecting,
            connectError,
            connect,
            disconnect,
            actions,
            refresh,
        ]
    );

    return (
        <BusinessContext.Provider value={value}>
            {children}
        </BusinessContext.Provider>
    );
}

/** Estado de sesión, incluido el caso sin conexión. */
export function useBusinessSession(): BusinessSessionContextValue {
    const context = useContext(BusinessContext);
    if (!context) {
        throw new Error('useBusinessSession debe usarse dentro de BusinessProvider');
    }
    return context;
}

/** Vista conectada: garantiza que la API esté configurada. */
export function useBusiness(): BusinessSessionContextValue & {
    connection: BusinessConnection;
} {
    const context = useBusinessSession();
    if (!context.connection) {
        throw new Error(
            'El panel necesita una conexión válida con la API administrativa.'
        );
    }
    return { ...context, connection: context.connection };
}
