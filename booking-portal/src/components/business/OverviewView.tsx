'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import {
    ArrowRight,
    CalendarDays,
    CalendarPlus,
    CheckCircle2,
    CircleDollarSign,
    Clock,
    Plus,
    ReceiptText,
    RefreshCw,
    Scissors,
    UserCheck,
    UserX,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useBusiness } from '@/components/business/BusinessProvider';
import { AppointmentDetailsSheet } from '@/components/business/AppointmentDetailsSheet';
import { ReservationFormSheet } from '@/components/business/ReservationFormSheet';
import {
    EmptyState,
    ErrorPanel,
    LoadingPanel,
    PageHeader,
    StatCard,
    StatusBadge,
    useNow,
} from '@/components/business/shared';
import {
    addDaysToDateKey,
    formatDateKey,
    formatMinorCurrency,
    formatSalonDateTime,
    getSalonDateKey,
    getTodayDateKey,
} from '@/lib/timezone';
import { cn } from '@/lib/utils';
import { businessKeys, businessService } from '@/services/business.service';
import {
    BusinessAgendaAppointment,
    BusinessPaymentReview,
} from '@/types/booking.contracts';

function capitalize(value: string): string {
    return value.charAt(0).toUpperCase() + value.slice(1);
}

function errorMessage(error: unknown): string {
    return error instanceof Error
        ? error.message
        : 'No se pudo consultar el resumen.';
}

function serviceLabel(serviceId: string): string {
    return `Servicio ${serviceId.slice(0, 8)}`;
}

const REVIEW_REASONS: Record<BusinessPaymentReview['reason'], string> = {
    pending: 'Pago pendiente',
    failed: 'Pago fallido',
    late: 'Pago tardío',
    duplicate: 'Posible duplicado',
};

export function OverviewView() {
    const { connection, profile } = useBusiness();
    const now = useNow();
    const todayKey = useMemo(
        () => getTodayDateKey(profile.timezone),
        [profile.timezone]
    );
    const nextDays = useMemo(
        () =>
            Array.from({ length: 7 }, (_, index) =>
                addDaysToDateKey(todayKey, index)
            ),
        [todayKey]
    );

    const [selectedAppointment, setSelectedAppointment] =
        useState<BusinessAgendaAppointment | null>(null);
    const [detailsOpen, setDetailsOpen] = useState(false);
    const [formOpen, setFormOpen] = useState(false);

    const overviewQuery = useQuery({
        queryKey: businessKeys.overview(connection, todayKey),
        queryFn: async () => {
            const [appointments, income, reviews] = await Promise.all([
                businessService.getAgendaRange(connection, nextDays),
                businessService.getIncome(connection),
                businessService.getPaymentReviews(connection),
            ]);
            return { appointments, income, reviews };
        },
        refetchInterval: 60_000,
    });

    const dashboard = useMemo(() => {
        if (!overviewQuery.data) return null;
        const { appointments, income, reviews } = overviewQuery.data;

        const todayAppointments = appointments
            .filter(
                (appointment) =>
                    getSalonDateKey(
                        appointment.startsAt,
                        profile.timezone
                    ) === todayKey
            )
            .sort(
                (a, b) =>
                    new Date(a.startsAt).getTime() -
                    new Date(b.startsAt).getTime()
            );

        const confirmedToday = todayAppointments.filter(
            (appointment) => appointment.status === 'confirmed'
        ).length;
        const completedToday = todayAppointments.filter(
            (appointment) => appointment.status === 'completed'
        ).length;
        const noShowToday = todayAppointments.filter(
            (appointment) => appointment.status === 'no_show'
        ).length;
        const pendingToday = todayAppointments.filter(
            (appointment) => appointment.status === 'pending'
        ).length;

        const gross = income.reduce(
            (total, entry) => total + entry.grossMinor,
            0
        );
        const refunded = income.reduce(
            (total, entry) => total + entry.refundedMinor,
            0
        );

        const upcoming = appointments
            .filter(
                (appointment) =>
                    ['confirmed', 'pending'].includes(appointment.status) &&
                    new Date(appointment.startsAt).getTime() >= now
            )
            .sort(
                (a, b) =>
                    new Date(a.startsAt).getTime() -
                    new Date(b.startsAt).getTime()
            )
            .slice(0, 5);

        const weekCounts = nextDays.map((dateKey) => {
            const count = appointments.filter(
                (appointment) =>
                    getSalonDateKey(
                        appointment.startsAt,
                        profile.timezone
                    ) === dateKey
            ).length;
            return {
                dateKey,
                count,
                label: capitalize(
                    formatDateKey(dateKey, profile.timezone, 'EEE').replace(
                        '.',
                        ''
                    )
                ),
                isToday: dateKey === todayKey,
            };
        });
        const maxCount = Math.max(...weekCounts.map((item) => item.count), 1);

        return {
            todayAppointments,
            confirmedToday,
            completedToday,
            noShowToday,
            pendingToday,
            gross,
            refunded,
            net: gross - refunded,
            income,
            reviews,
            upcoming,
            weekCounts,
            maxCount,
        };
    }, [overviewQuery.data, nextDays, profile.timezone, todayKey, now]);

    const knownServiceIds = useMemo(
        () =>
            Array.from(
                new Set(
                    (dashboard?.todayAppointments ?? []).map(
                        (appointment) => appointment.serviceId
                    )
                )
            ),
        [dashboard?.todayAppointments]
    );

    if (overviewQuery.isLoading) {
        return <LoadingPanel label="Cargando resumen del negocio…" />;
    }

    if (overviewQuery.isError || !dashboard) {
        return (
            <ErrorPanel
                message={errorMessage(overviewQuery.error)}
                onRetry={() => overviewQuery.refetch()}
            />
        );
    }

    const base = `/negocio/${profile.slug}`;
    const todayLabel = capitalize(
        formatDateKey(todayKey, profile.timezone, "EEEE d 'de' MMMM")
    );
    const hour = Number(
        formatSalonDateTime(new Date(now).toISOString(), profile.timezone, 'H')
    );
    const greeting =
        now === 0
            ? 'Buenos días'
            : hour < 12
              ? 'Buenos días'
              : hour < 19
                ? 'Buenas tardes'
                : 'Buenas noches';

    return (
        <div className="space-y-5">
            <PageHeader
                title={greeting}
                description={`${todayLabel} · Resumen operativo de ${profile.name}.`}
            >
                <Button
                    type="button"
                    variant="outline"
                    onClick={() => overviewQuery.refetch()}
                    disabled={overviewQuery.isFetching}
                >
                    <RefreshCw
                        className={cn(
                            'h-4 w-4',
                            overviewQuery.isFetching && 'animate-spin'
                        )}
                    />
                    Actualizar
                </Button>
                <Button type="button" onClick={() => setFormOpen(true)}>
                    <Plus className="h-4 w-4" />
                    Nueva reserva
                </Button>
            </PageHeader>

            <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
                <StatCard
                    label="Citas de hoy"
                    value={dashboard.todayAppointments.length}
                    helper={`${dashboard.pendingToday} con pago pendiente`}
                    icon={CalendarDays}
                    tone="violet"
                />
                <StatCard
                    label="Confirmadas"
                    value={dashboard.confirmedToday}
                    helper="Listas para atender"
                    icon={UserCheck}
                    tone="emerald"
                />
                <StatCard
                    label="Atendidas"
                    value={dashboard.completedToday}
                    helper="Registradas hoy"
                    icon={CheckCircle2}
                    tone="sky"
                />
                <StatCard
                    label="Inasistencias"
                    value={dashboard.noShowToday}
                    helper="Registradas hoy"
                    icon={UserX}
                    tone="rose"
                />
            </div>

            <div className="grid gap-4 xl:grid-cols-3">
                <div className="space-y-4 xl:col-span-2">
                    <section className="overflow-hidden rounded-xl border bg-card">
                        <div className="flex items-center justify-between gap-3 border-b px-4 py-3">
                            <div>
                                <h2 className="text-sm font-semibold">
                                    Agenda de hoy
                                </h2>
                                <p className="text-[11px] text-muted-foreground">
                                    {dashboard.todayAppointments.length} citas
                                    agendadas
                                </p>
                            </div>
                            <Link
                                href={`${base}/agenda`}
                                className="inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground"
                            >
                                Ver agenda
                                <ArrowRight className="h-3.5 w-3.5" />
                            </Link>
                        </div>

                        {dashboard.todayAppointments.length === 0 ? (
                            <div className="p-4">
                                <EmptyState
                                    icon={CalendarPlus}
                                    title="Sin citas para hoy"
                                    description="Crea una reserva con el flujo público de la API o comparte tu página de reservas."
                                    action={
                                        <Button
                                            type="button"
                                            size="sm"
                                            onClick={() => setFormOpen(true)}
                                        >
                                            <Plus className="h-4 w-4" />
                                            Nueva reserva
                                        </Button>
                                    }
                                />
                            </div>
                        ) : (
                            <div className="max-h-[28rem] divide-y overflow-y-auto">
                                {dashboard.todayAppointments.map(
                                    (appointment) => (
                                        <button
                                            key={appointment.id}
                                            type="button"
                                            onClick={() => {
                                                setSelectedAppointment(
                                                    appointment
                                                );
                                                setDetailsOpen(true);
                                            }}
                                            className="flex w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-muted/40"
                                        >
                                            <div className="w-14 shrink-0 text-[11px] font-semibold">
                                                {formatSalonDateTime(
                                                    appointment.startsAt,
                                                    profile.timezone,
                                                    'HH:mm'
                                                )}
                                            </div>
                                            <div className="min-w-0 flex-1">
                                                <p className="truncate text-xs font-medium">
                                                    {appointment.firstName}{' '}
                                                    {appointment.lastName}
                                                </p>
                                                <p className="truncate text-[10px] text-muted-foreground">
                                                    {serviceLabel(
                                                        appointment.serviceId
                                                    )}
                                                </p>
                                            </div>
                                            <StatusBadge
                                                status={appointment.status}
                                            />
                                        </button>
                                    )
                                )}
                            </div>
                        )}
                    </section>

                    <section className="overflow-hidden rounded-xl border bg-card">
                        <div className="flex items-center justify-between gap-3 border-b px-4 py-3">
                            <div>
                                <h2 className="text-sm font-semibold">
                                    Próximos 7 días
                                </h2>
                                <p className="text-[11px] text-muted-foreground">
                                    Citas registradas por día
                                </p>
                            </div>
                            <CalendarDays className="h-4 w-4 text-muted-foreground" />
                        </div>
                        <div className="flex h-40 items-end gap-2 px-4 pb-3 pt-5">
                            {dashboard.weekCounts.map((item) => (
                                <div
                                    key={item.dateKey}
                                    className="flex min-w-0 flex-1 flex-col items-center gap-1.5"
                                >
                                    <div
                                        className="flex w-full flex-1 items-end"
                                        title={`${item.label}: ${item.count} citas`}
                                    >
                                        <div
                                            className={cn(
                                                'w-full rounded-t-md transition-all',
                                                item.isToday
                                                    ? 'bg-rose-500'
                                                    : 'bg-zinc-200 dark:bg-zinc-700'
                                            )}
                                            style={{
                                                height: `${Math.max(
                                                    4,
                                                    (item.count /
                                                        dashboard.maxCount) *
                                                        100
                                                )}%`,
                                            }}
                                        />
                                    </div>
                                    <span
                                        className={cn(
                                            'text-[10px] font-medium',
                                            item.isToday
                                                ? 'text-rose-600 dark:text-rose-300'
                                                : 'text-muted-foreground'
                                        )}
                                    >
                                        {item.label}
                                    </span>
                                    <span className="text-[10px] text-muted-foreground">
                                        {item.count}
                                    </span>
                                </div>
                            ))}
                        </div>
                    </section>

                    <section className="overflow-hidden rounded-xl border bg-card">
                        <div className="flex items-center justify-between border-b px-4 py-3">
                            <div>
                                <h2 className="text-sm font-semibold">
                                    Próximas citas
                                </h2>
                                <p className="text-[11px] text-muted-foreground">
                                    Confirmadas o con pago pendiente
                                </p>
                            </div>
                            <Link
                                href={`${base}/agenda`}
                                className="text-[11px] font-medium text-muted-foreground hover:text-foreground"
                            >
                                Ver todas
                            </Link>
                        </div>
                        {dashboard.upcoming.length === 0 ? (
                            <p className="px-4 py-6 text-center text-[11px] text-muted-foreground">
                                No hay citas próximas en los siguientes 7 días.
                            </p>
                        ) : (
                            <div className="divide-y">
                                {dashboard.upcoming.map((appointment) => (
                                    <button
                                        key={appointment.id}
                                        type="button"
                                        onClick={() => {
                                            setSelectedAppointment(
                                                appointment
                                            );
                                            setDetailsOpen(true);
                                        }}
                                        className="flex w-full items-center gap-2.5 px-4 py-2.5 text-left transition-colors hover:bg-muted/40"
                                    >
                                        <div className="min-w-0 flex-1">
                                            <p className="truncate text-xs font-medium">
                                                {appointment.firstName}{' '}
                                                {appointment.lastName}
                                            </p>
                                            <p className="truncate text-[10px] capitalize text-muted-foreground">
                                                {formatDateKey(
                                                    getSalonDateKey(
                                                        appointment.startsAt,
                                                        profile.timezone
                                                    ),
                                                    profile.timezone,
                                                    'EEE d MMM'
                                                )}{' '}
                                                ·{' '}
                                                {formatSalonDateTime(
                                                    appointment.startsAt,
                                                    profile.timezone,
                                                    'HH:mm'
                                                )}
                                            </p>
                                        </div>
                                        <Clock className="h-3 w-3 shrink-0 text-muted-foreground" />
                                    </button>
                                ))}
                            </div>
                        )}
                    </section>
                </div>

                <div className="space-y-4">
                    <section className="overflow-hidden rounded-xl border bg-card">
                        <div className="border-b px-4 py-3">
                            <h2 className="flex items-center gap-2 text-sm font-semibold">
                                <CircleDollarSign className="h-4 w-4 text-muted-foreground" />
                                Ingresos registrados
                            </h2>
                            <p className="text-[11px] text-muted-foreground">
                                Totales históricos de la sucursal
                            </p>
                        </div>
                        <div className="space-y-3 px-4 py-3">
                            <div className="flex items-end justify-between gap-3">
                                <div>
                                    <p className="text-[11px] uppercase tracking-wide text-muted-foreground">
                                        Neto
                                    </p>
                                    <p className="text-2xl font-semibold">
                                        {formatMinorCurrency(
                                            dashboard.net,
                                            profile.currency
                                        )}
                                    </p>
                                </div>
                                <div className="text-right text-[11px] text-muted-foreground">
                                    <p>
                                        Bruto{' '}
                                        {formatMinorCurrency(
                                            dashboard.gross,
                                            profile.currency
                                        )}
                                    </p>
                                    <p>
                                        Reembolsado{' '}
                                        {formatMinorCurrency(
                                            dashboard.refunded,
                                            profile.currency
                                        )}
                                    </p>
                                </div>
                            </div>
                            <div className="space-y-1.5 border-t pt-2">
                                {dashboard.income.length === 0 ? (
                                    <p className="text-[11px] text-muted-foreground">
                                        La API no reporta pagos todavía.
                                    </p>
                                ) : (
                                    dashboard.income.map((entry) => (
                                        <div
                                            key={entry.recipient}
                                            className="flex items-center justify-between text-[11px]"
                                        >
                                            <span className="text-muted-foreground">
                                                {entry.recipient === 'branch'
                                                    ? 'Sucursal'
                                                    : 'Plataforma'}
                                            </span>
                                            <span className="font-medium">
                                                {formatMinorCurrency(
                                                    entry.grossMinor,
                                                    profile.currency
                                                )}
                                            </span>
                                        </div>
                                    ))
                                )}
                            </div>
                        </div>
                    </section>

                    <section className="overflow-hidden rounded-xl border bg-card">
                        <div className="flex items-center justify-between border-b px-4 py-3">
                            <div>
                                <h2 className="text-sm font-semibold">
                                    Pagos por revisar
                                </h2>
                                <p className="text-[11px] text-muted-foreground">
                                    {dashboard.reviews.length} incidencias abiertas
                                </p>
                            </div>
                            <Link
                                href={`${base}/pagos`}
                                className="text-[11px] font-medium text-muted-foreground hover:text-foreground"
                            >
                                Gestionar
                            </Link>
                        </div>
                        {dashboard.reviews.length === 0 ? (
                            <p className="px-4 py-6 text-center text-[11px] text-muted-foreground">
                                No hay pagos pendientes de revisión.
                            </p>
                        ) : (
                            <div className="divide-y">
                                {dashboard.reviews.slice(0, 4).map((review) => (
                                    <div
                                        key={review.id}
                                        className="flex items-center gap-2.5 px-4 py-2.5"
                                    >
                                        <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-300">
                                            <ReceiptText className="h-3.5 w-3.5" />
                                        </span>
                                        <div className="min-w-0 flex-1">
                                            <p className="truncate text-xs font-medium">
                                                {REVIEW_REASONS[review.reason]}
                                            </p>
                                            <p className="truncate text-[10px] text-muted-foreground">
                                                {review.reference}
                                            </p>
                                        </div>
                                        <span className="text-[11px] font-medium">
                                            {formatMinorCurrency(
                                                review.amountMinor,
                                                profile.currency
                                            )}
                                        </span>
                                    </div>
                                ))}
                            </div>
                        )}
                    </section>

                    <section className="overflow-hidden rounded-xl border bg-card">
                        <div className="border-b px-4 py-3">
                            <h2 className="text-sm font-semibold">
                                Acciones rápidas
                            </h2>
                            <p className="text-[11px] text-muted-foreground">
                                Atajos para la operación diaria
                            </p>
                        </div>
                        <div className="divide-y">
                            <button
                                type="button"
                                onClick={() => setFormOpen(true)}
                                className="flex w-full items-center gap-2.5 px-4 py-2.5 text-left transition-colors hover:bg-muted/40"
                            >
                                <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-300">
                                    <CalendarPlus className="h-3.5 w-3.5" />
                                </span>
                                <span className="min-w-0 flex-1">
                                    <span className="block text-xs font-medium">
                                        Nueva reserva
                                    </span>
                                    <span className="block text-[10px] text-muted-foreground">
                                        Flujo público de la API
                                    </span>
                                </span>
                                <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
                            </button>
                            <Link
                                href={`${base}/agenda`}
                                className="flex items-center gap-2.5 px-4 py-2.5 transition-colors hover:bg-muted/40"
                            >
                                <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-violet-50 text-violet-600 dark:bg-violet-500/10 dark:text-violet-300">
                                    <CalendarDays className="h-3.5 w-3.5" />
                                </span>
                                <span className="min-w-0 flex-1">
                                    <span className="block text-xs font-medium">
                                        Revisar agenda
                                    </span>
                                    <span className="block text-[10px] text-muted-foreground">
                                        Día y semana
                                    </span>
                                </span>
                                <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
                            </Link>
                            <Link
                                href={`${base}/pagos`}
                                className="flex items-center gap-2.5 px-4 py-2.5 transition-colors hover:bg-muted/40"
                            >
                                <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-300">
                                    <ReceiptText className="h-3.5 w-3.5" />
                                </span>
                                <span className="min-w-0 flex-1">
                                    <span className="block text-xs font-medium">
                                        Ingresos y reembolsos
                                    </span>
                                    <span className="block text-[10px] text-muted-foreground">
                                        Revisiones y totales
                                    </span>
                                </span>
                                <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
                            </Link>
                            <Link
                                href={`${base}/servicios`}
                                className="flex items-center gap-2.5 px-4 py-2.5 transition-colors hover:bg-muted/40"
                            >
                                <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-sky-50 text-sky-600 dark:bg-sky-500/10 dark:text-sky-300">
                                    <Scissors className="h-3.5 w-3.5" />
                                </span>
                                <span className="min-w-0 flex-1">
                                    <span className="block text-xs font-medium">
                                        Actualizar tarifa
                                    </span>
                                    <span className="block text-[10px] text-muted-foreground">
                                        Precio por UUID de servicio
                                    </span>
                                </span>
                                <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
                            </Link>
                        </div>
                    </section>
                </div>
            </div>

            <ReservationFormSheet
                open={formOpen}
                onOpenChange={setFormOpen}
                knownServiceIds={knownServiceIds}
            />

            <AppointmentDetailsSheet
                appointment={selectedAppointment}
                open={detailsOpen}
                onOpenChange={setDetailsOpen}
            />
        </div>
    );
}
