'use client';

import { useEffect, useMemo, useState, type DragEvent } from 'react';
import { APPOINTMENT_STATUS_META } from '@/components/business/shared';
import {
    formatDateKey,
    formatSalonDateTime,
    getDayOfWeek,
    getSalonDateKey,
    getSalonMinutes,
    getTodayDateKey,
    getWeekDateKeys,
    minutesToTimeLabel,
} from '@/lib/timezone';
import { cn } from '@/lib/utils';
import { BusinessAgendaAppointment } from '@/types/booking.contracts';

/** La API opera de 8:00 a 17:00; los domingos no hay disponibilidad. */
const CALENDAR_START_MINUTES = 8 * 60;
const CALENDAR_END_MINUTES = 17 * 60;
const PIXELS_PER_MINUTE = 1.2;
const SLOT_MINUTES = 30;
const SLOT_PIXELS = SLOT_MINUTES * PIXELS_PER_MINUTE;
const CALENDAR_HEIGHT =
    (CALENDAR_END_MINUTES - CALENDAR_START_MINUTES) * PIXELS_PER_MINUTE;

interface AgendaCalendarProps {
    view: 'day' | 'week';
    date: string;
    appointments: BusinessAgendaAppointment[];
    timezone: string;
    onSelectAppointment: (appointment: BusinessAgendaAppointment) => void;
    onSlotClick: (dateKey: string, time: string) => void;
    onReschedule: (
        appointmentId: string,
        dateKey: string,
        time: string
    ) => Promise<void>;
}

function getGeometry(startTime: string, endTime: string, timezone: string) {
    const startMinutes = getSalonMinutes(startTime, timezone);
    const endMinutes = getSalonMinutes(endTime, timezone);
    const top = Math.max(
        0,
        (startMinutes - CALENDAR_START_MINUTES) * PIXELS_PER_MINUTE
    );
    const bottom = Math.min(
        CALENDAR_HEIGHT,
        (endMinutes - CALENDAR_START_MINUTES) * PIXELS_PER_MINUTE
    );
    return { top, height: Math.max(26, bottom - top) };
}

function shortService(serviceId: string): string {
    return `Servicio ${serviceId.slice(0, 8)}`;
}

export function AgendaCalendar({
    view,
    date,
    appointments,
    timezone,
    onSelectAppointment,
    onSlotClick,
    onReschedule,
}: AgendaCalendarProps) {
    const [draggingId, setDraggingId] = useState<string | null>(null);
    const [dragOverKey, setDragOverKey] = useState<string | null>(null);
    const [nowMinutes, setNowMinutes] = useState<number | null>(null);

    useEffect(() => {
        const updateNow = () =>
            setNowMinutes(getSalonMinutes(new Date().toISOString(), timezone));
        updateNow();
        const interval = window.setInterval(updateNow, 60_000);
        return () => window.clearInterval(interval);
    }, [timezone]);

    const todayKey = useMemo(() => getTodayDateKey(timezone), [timezone]);
    const weekDates = useMemo(() => getWeekDateKeys(date, 1), [date]);
    const columns = view === 'week' ? weekDates : [date];

    const handleDrop = async (
        event: DragEvent,
        columnDate: string,
        minutes: number
    ) => {
        event.preventDefault();
        const appointmentId =
            event.dataTransfer.getData('text/x-appointment-id') ||
            event.dataTransfer.getData('text/plain');
        setDragOverKey(null);
        setDraggingId(null);

        if (!appointmentId) return;
        const appointment = appointments.find(
            (item) => item.id === appointmentId
        );
        if (!appointment || appointment.status !== 'confirmed') return;

        await onReschedule(
            appointmentId,
            columnDate,
            minutesToTimeLabel(minutes)
        );
    };

    const minWidth = view === 'week' ? 'min-w-[900px]' : 'min-w-[420px]';
    const gridTemplate = `64px repeat(${columns.length}, minmax(${
        view === 'week' ? '150px' : '320px'
    }, 1fr))`;

    return (
        <div className="overflow-hidden rounded-xl border bg-card">
            <div className="overflow-x-auto">
                <div className={minWidth}>
                    <div
                        className="grid border-b bg-muted/40"
                        style={{ gridTemplateColumns: gridTemplate }}
                    >
                        <div className="px-2 py-3 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                            Hora
                        </div>
                        {columns.map((columnDate) => {
                            const isToday = columnDate === todayKey;
                            const isClosed = getDayOfWeek(columnDate) === 0;
                            const dayAppointments = appointments.filter(
                                (appointment) =>
                                    getSalonDateKey(
                                        appointment.startsAt,
                                        timezone
                                    ) === columnDate
                            );

                            return (
                                <div
                                    key={columnDate}
                                    className={cn(
                                        'flex flex-col items-center gap-0.5 border-l px-2 py-2 text-center',
                                        isToday &&
                                            'bg-rose-50/70 dark:bg-rose-500/5'
                                    )}
                                >
                                    <span className="text-[10px] font-medium uppercase text-muted-foreground">
                                        {formatDateKey(
                                            columnDate,
                                            timezone,
                                            'EEE'
                                        ).replace('.', '')}
                                    </span>
                                    <span
                                        className={cn(
                                            'inline-flex h-7 min-w-7 items-center justify-center rounded-full px-1 text-sm font-semibold',
                                            isToday &&
                                                'bg-rose-500 text-white'
                                        )}
                                    >
                                        {formatDateKey(
                                            columnDate,
                                            timezone,
                                            'd'
                                        )}
                                    </span>
                                    <span className="text-[10px] text-muted-foreground">
                                        {isClosed
                                            ? 'Cerrado'
                                            : `${dayAppointments.length} citas`}
                                    </span>
                                </div>
                            );
                        })}
                    </div>

                    <div
                        className="grid"
                        style={{ gridTemplateColumns: gridTemplate }}
                    >
                        <div
                            className="relative bg-muted/20"
                            style={{ height: CALENDAR_HEIGHT }}
                        >
                            {Array.from({
                                length:
                                    (CALENDAR_END_MINUTES -
                                        CALENDAR_START_MINUTES) /
                                    60,
                            }).map((_, index) => {
                                const minutes =
                                    CALENDAR_START_MINUTES + index * 60;
                                return (
                                    <div
                                        key={minutes}
                                        className="absolute inset-x-0 -translate-y-1/2 pr-2 text-right text-[10px] font-medium text-muted-foreground"
                                        style={{
                                            top: Math.max(
                                                0,
                                                index * 60 * PIXELS_PER_MINUTE
                                            ),
                                        }}
                                    >
                                        {minutesToTimeLabel(minutes)}
                                    </div>
                                );
                            })}
                        </div>

                        {columns.map((columnDate) => {
                            const columnAppointments = appointments.filter(
                                (appointment) =>
                                    getSalonDateKey(
                                        appointment.startsAt,
                                        timezone
                                    ) === columnDate
                            );
                            const isToday = columnDate === todayKey;
                            const showCurrentTime =
                                isToday &&
                                nowMinutes !== null &&
                                nowMinutes >= CALENDAR_START_MINUTES &&
                                nowMinutes <= CALENDAR_END_MINUTES;

                            return (
                                <div
                                    key={columnDate}
                                    className={cn(
                                        'relative border-l',
                                        isToday &&
                                            'bg-rose-50/20 dark:bg-rose-500/[0.02]'
                                    )}
                                    style={{ height: CALENDAR_HEIGHT }}
                                >
                                    {Array.from({
                                        length:
                                            (CALENDAR_END_MINUTES -
                                                CALENDAR_START_MINUTES) /
                                            SLOT_MINUTES,
                                    }).map((_, index) => {
                                        const minutes =
                                            CALENDAR_START_MINUTES +
                                            index * SLOT_MINUTES;
                                        const slotKey = `${columnDate}-${minutes}`;
                                        const isDragOver =
                                            dragOverKey === slotKey;

                                        return (
                                            <div
                                                key={slotKey}
                                                role="button"
                                                tabIndex={-1}
                                                aria-label={`Crear reserva el ${columnDate} a las ${minutesToTimeLabel(
                                                    minutes
                                                )}`}
                                                className={cn(
                                                    'absolute inset-x-0 border-b border-dashed border-border/60 transition-colors',
                                                    isDragOver
                                                        ? 'bg-rose-100/80 dark:bg-rose-500/10'
                                                        : 'hover:bg-muted/50'
                                                )}
                                                style={{
                                                    top: index * SLOT_PIXELS,
                                                    height: SLOT_PIXELS,
                                                }}
                                                onClick={() =>
                                                    onSlotClick(
                                                        columnDate,
                                                        minutesToTimeLabel(
                                                            minutes
                                                        )
                                                    )
                                                }
                                                onDragOver={(event) => {
                                                    event.preventDefault();
                                                    event.dataTransfer.dropEffect =
                                                        'move';
                                                    if (
                                                        dragOverKey !== slotKey
                                                    ) {
                                                        setDragOverKey(slotKey);
                                                    }
                                                }}
                                                onDragLeave={() =>
                                                    setDragOverKey((current) =>
                                                        current === slotKey
                                                            ? null
                                                            : current
                                                    )
                                                }
                                                onDrop={(event) =>
                                                    handleDrop(
                                                        event,
                                                        columnDate,
                                                        minutes
                                                    )
                                                }
                                            />
                                        );
                                    })}

                                    {columnAppointments.map((appointment) => {
                                        const geometry = getGeometry(
                                            appointment.startsAt,
                                            appointment.endsAt,
                                            timezone
                                        );
                                        const isCancelled =
                                            appointment.status === 'cancelled';
                                        const isNoShow =
                                            appointment.status === 'no_show';
                                        const isActive =
                                            appointment.status === 'confirmed';

                                        return (
                                            <button
                                                key={appointment.id}
                                                type="button"
                                                draggable={isActive}
                                                onDragStart={(event) => {
                                                    if (!isActive) return;
                                                    event.dataTransfer.setData(
                                                        'text/x-appointment-id',
                                                        appointment.id
                                                    );
                                                    event.dataTransfer.setData(
                                                        'text/plain',
                                                        appointment.id
                                                    );
                                                    event.dataTransfer.effectAllowed =
                                                        'move';
                                                    setDraggingId(
                                                        appointment.id
                                                    );
                                                }}
                                                onDragEnd={() => {
                                                    setDraggingId(null);
                                                    setDragOverKey(null);
                                                }}
                                                onClick={() =>
                                                    onSelectAppointment(
                                                        appointment
                                                    )
                                                }
                                                title={`${appointment.firstName} ${
                                                    appointment.lastName
                                                } · ${shortService(
                                                    appointment.serviceId
                                                )} · ${formatSalonDateTime(
                                                    appointment.startsAt,
                                                    timezone,
                                                    'HH:mm'
                                                )}`}
                                                className={cn(
                                                    'absolute inset-x-1 z-10 overflow-hidden rounded-md border border-l-[3px] border-l-zinc-500 bg-background px-1.5 py-1 text-left shadow-sm transition-shadow hover:shadow-md',
                                                    draggingId ===
                                                        appointment.id &&
                                                        'opacity-50',
                                                    isCancelled &&
                                                        'opacity-50 grayscale',
                                                    isNoShow &&
                                                        'border-dashed'
                                                )}
                                                style={{
                                                    top: geometry.top,
                                                    height: geometry.height,
                                                }}
                                            >
                                                <div className="flex items-center gap-1">
                                                    <span
                                                        className={cn(
                                                            'h-1.5 w-1.5 shrink-0 rounded-full',
                                                            APPOINTMENT_STATUS_META[
                                                                appointment
                                                                    .status
                                                            ].dot
                                                        )}
                                                    />
                                                    <p
                                                        className={cn(
                                                            'truncate text-[11px] font-semibold leading-tight',
                                                            isCancelled &&
                                                                'line-through'
                                                        )}
                                                    >
                                                        {
                                                            appointment.firstName
                                                        }{' '}
                                                        {
                                                            appointment.lastName
                                                        }
                                                    </p>
                                                    <span className="ml-auto text-[9px] font-medium text-muted-foreground">
                                                        {formatSalonDateTime(
                                                            appointment.startsAt,
                                                            timezone,
                                                            'HH:mm'
                                                        )}
                                                    </span>
                                                </div>
                                                {geometry.height > 42 && (
                                                    <p className="truncate text-[10px] leading-tight text-muted-foreground">
                                                        {shortService(
                                                            appointment.serviceId
                                                        )}
                                                    </p>
                                                )}
                                            </button>
                                        );
                                    })}

                                    {showCurrentTime && nowMinutes !== null && (
                                        <div
                                            className="pointer-events-none absolute inset-x-0 z-20"
                                            style={{
                                                top:
                                                    (nowMinutes -
                                                        CALENDAR_START_MINUTES) *
                                                    PIXELS_PER_MINUTE,
                                            }}
                                        >
                                            <div className="relative border-t border-rose-500">
                                                <span className="absolute -left-1 -top-1 h-2 w-2 rounded-full bg-rose-500" />
                                            </div>
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                </div>
            </div>
        </div>
    );
}
