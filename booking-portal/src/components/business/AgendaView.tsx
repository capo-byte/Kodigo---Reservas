'use client';

import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
    CalendarDays,
    ChevronLeft,
    ChevronRight,
    Clock3,
    Info,
    Plus,
    RefreshCw,
    UserCheck,
    UserX,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { useBusiness } from '@/components/business/BusinessProvider';
import { AgendaCalendar } from '@/components/business/AgendaCalendar';
import { AppointmentDetailsSheet } from '@/components/business/AppointmentDetailsSheet';
import { ReservationFormSheet } from '@/components/business/ReservationFormSheet';
import {
    ErrorPanel,
    LoadingPanel,
    PageHeader,
    APPOINTMENT_STATUS_META,
} from '@/components/business/shared';
import {
    addDaysToDateKey,
    dateKeyAndTimeToIso,
    formatDateKey,
    getTodayDateKey,
    getWeekDateKeys,
} from '@/lib/timezone';
import { cn } from '@/lib/utils';
import { businessKeys, businessService } from '@/services/business.service';
import { BusinessAgendaAppointment } from '@/types/booking.contracts';

function capitalize(value: string): string {
    return value.charAt(0).toUpperCase() + value.slice(1);
}

function errorMessage(error: unknown): string {
    return error instanceof Error
        ? error.message
        : 'No se pudo consultar la agenda.';
}

export function AgendaView() {
    const { connection, profile, actions } = useBusiness();
    const timezone = profile.timezone;

    const [view, setView] = useState<'day' | 'week'>('day');
    const [date, setDate] = useState(() => getTodayDateKey(timezone));
    const [showCancelled, setShowCancelled] = useState(false);
    const [selectedAppointment, setSelectedAppointment] =
        useState<BusinessAgendaAppointment | null>(null);
    const [detailsOpen, setDetailsOpen] = useState(false);
    const [formOpen, setFormOpen] = useState(false);
    const [formDate, setFormDate] = useState<string | undefined>(undefined);
    const [formTime, setFormTime] = useState<string | undefined>(undefined);

    const rangeDates = useMemo(
        () => (view === 'week' ? getWeekDateKeys(date, 1) : [date]),
        [view, date]
    );

    const agendaQuery = useQuery({
        queryKey: businessKeys.agendaRange(connection, rangeDates),
        queryFn: () => businessService.getAgendaRange(connection, rangeDates),
        refetchInterval: 60_000,
    });

    const appointments = useMemo(
        () => agendaQuery.data ?? [],
        [agendaQuery.data]
    );

    const visibleAppointments = useMemo(
        () =>
            appointments.filter(
                (appointment) =>
                    showCancelled || appointment.status !== 'cancelled'
            ),
        [appointments, showCancelled]
    );

    const stats = useMemo(() => {
        const confirmed = visibleAppointments.filter(
            (appointment) => appointment.status === 'confirmed'
        ).length;
        const completed = visibleAppointments.filter(
            (appointment) => appointment.status === 'completed'
        ).length;
        const noShows = visibleAppointments.filter(
            (appointment) => appointment.status === 'no_show'
        ).length;
        const pending = visibleAppointments.filter(
            (appointment) => appointment.status === 'pending'
        ).length;

        return {
            total: visibleAppointments.length,
            confirmed,
            completed,
            noShows,
            pending,
        };
    }, [visibleAppointments]);

    const knownServiceIds = useMemo(
        () =>
            Array.from(
                new Set(appointments.map((appointment) => appointment.serviceId))
            ),
        [appointments]
    );

    const title = useMemo(() => {
        if (view === 'day') {
            return capitalize(
                formatDateKey(date, timezone, "EEEE d 'de' MMMM 'de' yyyy")
            );
        }

        const week = getWeekDateKeys(date, 1);
        const start = week[0];
        const end = week[6];
        const sameMonth =
            formatDateKey(start, timezone, 'MM') ===
            formatDateKey(end, timezone, 'MM');

        return sameMonth
            ? `${capitalize(formatDateKey(start, timezone, 'd'))} – ${capitalize(
                  formatDateKey(end, timezone, "d 'de' MMMM 'de' yyyy")
              )}`
            : `${capitalize(formatDateKey(start, timezone, 'd MMM'))} – ${capitalize(
                  formatDateKey(end, timezone, "d MMM 'de' yyyy")
              )}`;
    }, [view, date, timezone]);

    const moveDate = (direction: -1 | 1) => {
        const days = view === 'week' ? 7 : 1;
        setDate((current) => addDaysToDateKey(current, direction * days));
    };

    const handleReschedule = async (
        appointmentId: string,
        targetDate: string,
        time: string
    ) => {
        try {
            await actions.rescheduleAppointment(
                appointmentId,
                dateKeyAndTimeToIso(targetDate, time, timezone)
            );
            toast.success('Cita reprogramada', {
                description: `${capitalize(
                    formatDateKey(targetDate, timezone, "EEEE d 'de' MMMM")
                )} · ${time}`,
            });
        } catch (error) {
            toast.error('No se pudo reprogramar la cita', {
                description: errorMessage(error),
            });
        }
    };

    const openNewReservation = (
        initialDate?: string,
        initialTime?: string
    ) => {
        setFormDate(initialDate ?? date);
        setFormTime(initialTime);
        setFormOpen(true);
    };

    if (agendaQuery.isLoading) {
        return <LoadingPanel label="Cargando agenda…" />;
    }

    if (agendaQuery.isError) {
        return (
            <ErrorPanel
                message={errorMessage(agendaQuery.error)}
                onRetry={() => agendaQuery.refetch()}
            />
        );
    }

    return (
        <div className="space-y-5">
            <PageHeader
                title="Agenda"
                description="Citas de la API administrativa. Arrastra una cita confirmada para reprogramarla o haz clic en un espacio libre para crear una reserva."
            >
                <Button
                    type="button"
                    variant="outline"
                    onClick={() => agendaQuery.refetch()}
                    disabled={agendaQuery.isFetching}
                >
                    <RefreshCw
                        className={cn(
                            'h-4 w-4',
                            agendaQuery.isFetching && 'animate-spin'
                        )}
                    />
                    Actualizar
                </Button>
                <Button
                    type="button"
                    onClick={() => openNewReservation()}
                >
                    <Plus className="h-4 w-4" />
                    Nueva reserva
                </Button>
            </PageHeader>

            <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-5">
                <div className="flex items-center gap-3 rounded-xl border bg-card px-3.5 py-3">
                    <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-zinc-100 text-zinc-700 dark:bg-zinc-800 dark:text-zinc-200">
                        <CalendarDays className="h-4 w-4" />
                    </span>
                    <div>
                        <p className="text-[11px] text-muted-foreground">Citas</p>
                        <p className="text-lg font-semibold leading-tight">
                            {stats.total}
                        </p>
                    </div>
                </div>
                <div className="flex items-center gap-3 rounded-xl border bg-card px-3.5 py-3">
                    <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-300">
                        <UserCheck className="h-4 w-4" />
                    </span>
                    <div>
                        <p className="text-[11px] text-muted-foreground">
                            Confirmadas
                        </p>
                        <p className="text-lg font-semibold leading-tight">
                            {stats.confirmed}
                        </p>
                    </div>
                </div>
                <div className="flex items-center gap-3 rounded-xl border bg-card px-3.5 py-3">
                    <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-600 dark:bg-amber-500/10 dark:text-amber-300">
                        <Clock3 className="h-4 w-4" />
                    </span>
                    <div>
                        <p className="text-[11px] text-muted-foreground">
                            Pago pendiente
                        </p>
                        <p className="text-lg font-semibold leading-tight">
                            {stats.pending}
                        </p>
                    </div>
                </div>
                <div className="flex items-center gap-3 rounded-xl border bg-card px-3.5 py-3">
                    <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-sky-50 text-sky-600 dark:bg-sky-500/10 dark:text-sky-300">
                        <UserCheck className="h-4 w-4" />
                    </span>
                    <div>
                        <p className="text-[11px] text-muted-foreground">
                            Atendidas
                        </p>
                        <p className="text-lg font-semibold leading-tight">
                            {stats.completed}
                        </p>
                    </div>
                </div>
                <div className="flex items-center gap-3 rounded-xl border bg-card px-3.5 py-3">
                    <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-rose-50 text-rose-600 dark:bg-rose-500/10 dark:text-rose-300">
                        <UserX className="h-4 w-4" />
                    </span>
                    <div>
                        <p className="text-[11px] text-muted-foreground">
                            Inasistencias
                        </p>
                        <p className="text-lg font-semibold leading-tight">
                            {stats.noShows}
                        </p>
                    </div>
                </div>
            </div>

            <div className="rounded-xl border bg-card">
                <div className="flex flex-col gap-3 border-b p-3 lg:flex-row lg:items-center lg:justify-between">
                    <div className="flex items-center gap-2">
                        <div className="flex items-center rounded-lg border bg-background">
                            <button
                                type="button"
                                onClick={() => moveDate(-1)}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-l-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                                aria-label="Periodo anterior"
                            >
                                <ChevronLeft className="h-4 w-4" />
                            </button>
                            <button
                                type="button"
                                onClick={() =>
                                    setDate(getTodayDateKey(timezone))
                                }
                                className="border-x px-2.5 py-1.5 text-xs font-medium transition-colors hover:bg-muted"
                            >
                                Hoy
                            </button>
                            <button
                                type="button"
                                onClick={() => moveDate(1)}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-r-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                                aria-label="Periodo siguiente"
                            >
                                <ChevronRight className="h-4 w-4" />
                            </button>
                        </div>
                        <p className="text-sm font-semibold">{title}</p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <label className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium text-muted-foreground">
                            <input
                                type="checkbox"
                                checked={showCancelled}
                                onChange={(event) =>
                                    setShowCancelled(event.target.checked)
                                }
                                className="h-3.5 w-3.5 accent-zinc-900"
                            />
                            Canceladas
                        </label>

                        <div className="inline-flex rounded-lg border bg-background p-0.5">
                            <button
                                type="button"
                                onClick={() => setView('day')}
                                className={cn(
                                    'rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                                    view === 'day'
                                        ? 'bg-zinc-900 text-white'
                                        : 'text-muted-foreground hover:text-foreground'
                                )}
                            >
                                Día
                            </button>
                            <button
                                type="button"
                                onClick={() => setView('week')}
                                className={cn(
                                    'rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                                    view === 'week'
                                        ? 'bg-zinc-900 text-white'
                                        : 'text-muted-foreground hover:text-foreground'
                                )}
                            >
                                Semana
                            </button>
                        </div>
                    </div>
                </div>

                <AgendaCalendar
                    view={view}
                    date={date}
                    appointments={visibleAppointments}
                    timezone={timezone}
                    onSelectAppointment={(appointment) => {
                        setSelectedAppointment(appointment);
                        setDetailsOpen(true);
                    }}
                    onSlotClick={(slotDate, time) =>
                        openNewReservation(slotDate, time)
                    }
                    onReschedule={handleReschedule}
                />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground">
                <div className="flex flex-wrap items-center gap-3">
                    {(
                        [
                            'pending',
                            'confirmed',
                            'completed',
                            'no_show',
                            'cancelled',
                            'expired',
                        ] as const
                    ).map((status) => (
                        <span key={status} className="inline-flex items-center gap-1.5">
                            <span
                                className={cn(
                                    'h-2 w-2 rounded-full',
                                    APPOINTMENT_STATUS_META[status].dot
                                )}
                            />
                            {APPOINTMENT_STATUS_META[status].label}
                        </span>
                    ))}
                </div>
                <div className="flex items-center gap-1.5">
                    <Info className="h-3.5 w-3.5" />
                    Horario operativo 08:00–17:00 · domingos cerrado
                </div>
            </div>

            <ReservationFormSheet
                open={formOpen}
                onOpenChange={setFormOpen}
                initialDate={formDate}
                initialTime={formTime}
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
