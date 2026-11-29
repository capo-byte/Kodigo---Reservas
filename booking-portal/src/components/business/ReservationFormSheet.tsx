'use client';

import { useState } from 'react';
import {
    CalendarPlus,
    Clock,
    Loader2,
    Search,
    Users,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
    Sheet,
    SheetContent,
    SheetDescription,
    SheetFooter,
    SheetHeader,
    SheetTitle,
} from '@/components/ui/sheet';
import { useBusiness } from '@/components/business/BusinessProvider';
import { FormField } from '@/components/business/shared';
import {
    dateKeyAndTimeToIso,
    formatDateKey,
    getTodayDateKey,
} from '@/lib/timezone';
import {
    APPOINTMENT_DURATION_MINUTES,
    businessService,
} from '@/services/business.service';
import { BusinessAvailabilitySlot } from '@/types/booking.contracts';
import { cn } from '@/lib/utils';

interface ReservationFormSheetProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    initialDate?: string;
    initialTime?: string;
    knownServiceIds?: string[];
}

const UUID_PATTERN =
    /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

function errorMessage(error: unknown): string {
    return error instanceof Error
        ? error.message
        : 'No se pudo completar la operación.';
}

export function ReservationFormSheet({
    open,
    onOpenChange,
    initialDate,
    initialTime,
    knownServiceIds = [],
}: ReservationFormSheetProps) {
    if (!open) {
        return null;
    }

    return (
        <ReservationForm
            key={`${initialDate ?? ''}-${initialTime ?? ''}`}
            onOpenChange={onOpenChange}
            initialDate={initialDate}
            initialTime={initialTime}
            knownServiceIds={knownServiceIds}
        />
    );
}

function ReservationForm({
    onOpenChange,
    initialDate,
    initialTime,
    knownServiceIds,
}: {
    onOpenChange: (open: boolean) => void;
    initialDate?: string;
    initialTime?: string;
    knownServiceIds: string[];
}) {
    const { connection, profile, actions } = useBusiness();

    const [firstName, setFirstName] = useState('');
    const [lastName, setLastName] = useState('');
    const [serviceId, setServiceId] = useState('');
    const [date, setDate] = useState(
        initialDate ?? getTodayDateKey(profile.timezone)
    );
    const [time, setTime] = useState(initialTime ?? '');
    const [selectedSlot, setSelectedSlot] = useState<string | null>(null);
    const [slots, setSlots] = useState<BusinessAvailabilitySlot[] | null>(null);
    const [lookingUp, setLookingUp] = useState(false);
    const [lookupError, setLookupError] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [saving, setSaving] = useState(false);

    const lookupAvailability = async () => {
        setLookupError(null);
        setSlots(null);
        setSelectedSlot(null);

        if (!UUID_PATTERN.test(serviceId.trim())) {
            setLookupError('Ingresa un UUID de servicio válido.');
            return;
        }
        if (!date) {
            setLookupError('Selecciona una fecha.');
            return;
        }

        setLookingUp(true);
        try {
            const available = await businessService.getAvailability({
                connection,
                date,
                serviceId: serviceId.trim(),
            });
            setSlots(available);
            if (available.length === 0) {
                setLookupError(
                    'No hay horarios disponibles para ese servicio y fecha.'
                );
            }
        } catch (lookupFailure) {
            setLookupError(errorMessage(lookupFailure));
        } finally {
            setLookingUp(false);
        }
    };

    const handleSubmit = async () => {
        setError(null);

        if (!firstName.trim() || !lastName.trim()) {
            setError('Ingresa el nombre y el apellido del cliente.');
            return;
        }
        if (!UUID_PATTERN.test(serviceId.trim())) {
            setError('Ingresa un UUID de servicio válido.');
            return;
        }
        if (!date) {
            setError('Selecciona la fecha de la reserva.');
            return;
        }

        const startsAt =
            selectedSlot ??
            (time ? dateKeyAndTimeToIso(date, time, profile.timezone) : null);

        if (!startsAt) {
            setError('Selecciona un horario disponible o escribe una hora.');
            return;
        }

        setSaving(true);
        try {
            const created = await actions.createReservation({
                firstName: firstName.trim(),
                lastName: lastName.trim(),
                serviceId: serviceId.trim(),
                startsAt,
                paymentMode: 'in_person',
            });
            toast.success('Reserva creada', {
                description: `Cita ${created.id.slice(0, 8)} · ${created.status}`,
            });
            onOpenChange(false);
        } catch (submitError) {
            const message = errorMessage(submitError);
            setError(message);
            toast.error('No se pudo crear la reserva', {
                description: message,
            });
        } finally {
            setSaving(false);
        }
    };

    return (
        <Sheet open onOpenChange={onOpenChange}>
            <SheetContent side="right" className="w-full gap-0 sm:max-w-lg">
                <SheetHeader className="border-b">
                    <SheetTitle className="flex items-center gap-2">
                        <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-zinc-900 text-white">
                            <CalendarPlus className="h-3.5 w-3.5" />
                        </span>
                        Nueva reserva
                    </SheetTitle>
                    <SheetDescription>
                        Usa el flujo público de la API. La cita ocupa el espacio al
                        confirmarse y se registra como pago en sucursal.
                    </SheetDescription>
                </SheetHeader>

                <div className="flex-1 space-y-5 overflow-y-auto px-4 py-4">
                    {error && (
                        <div className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs font-medium text-destructive">
                            {error}
                        </div>
                    )}

                    <section className="space-y-3">
                        <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                            Cliente
                        </h3>
                        <div className="grid gap-3 sm:grid-cols-2">
                            <FormField label="Nombre" htmlFor="reservation-first-name">
                                <Input
                                    id="reservation-first-name"
                                    value={firstName}
                                    onChange={(event) =>
                                        setFirstName(event.target.value)
                                    }
                                    placeholder="Ana"
                                />
                            </FormField>
                            <FormField
                                label="Apellido"
                                htmlFor="reservation-last-name"
                            >
                                <Input
                                    id="reservation-last-name"
                                    value={lastName}
                                    onChange={(event) =>
                                        setLastName(event.target.value)
                                    }
                                    placeholder="Pérez"
                                />
                            </FormField>
                        </div>
                    </section>

                    <section className="space-y-3 border-t pt-4">
                        <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                            Servicio
                        </h3>
                        <FormField
                            label="UUID del servicio"
                            htmlFor="reservation-service"
                            hint="La API no expone el catálogo; usa el identificador visible en la agenda o en la página de tarifas."
                        >
                            <Input
                                id="reservation-service"
                                value={serviceId}
                                onChange={(event) =>
                                    setServiceId(event.target.value)
                                }
                                placeholder="00000000-0000-0000-0000-000000000000"
                                list="reservation-service-options"
                                autoComplete="off"
                            />
                            <datalist id="reservation-service-options">
                                {knownServiceIds.map((id) => (
                                    <option key={id} value={id} />
                                ))}
                            </datalist>
                        </FormField>
                    </section>

                    <section className="space-y-3 border-t pt-4">
                        <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                            Fecha y hora
                        </h3>
                        <div className="grid gap-3 sm:grid-cols-2">
                            <FormField label="Fecha" htmlFor="reservation-date">
                                <Input
                                    id="reservation-date"
                                    type="date"
                                    value={date}
                                    onChange={(event) => {
                                        setDate(event.target.value);
                                        setSlots(null);
                                        setSelectedSlot(null);
                                    }}
                                />
                            </FormField>
                            <FormField
                                label="Hora"
                                htmlFor="reservation-time"
                                hint={
                                    selectedSlot
                                        ? 'Horario seleccionado de la disponibilidad.'
                                        : `Cada cita ocupa ${APPOINTMENT_DURATION_MINUTES} minutos.`
                                }
                            >
                                <Input
                                    id="reservation-time"
                                    type="time"
                                    step={1800}
                                    value={time}
                                    onChange={(event) => {
                                        setTime(event.target.value);
                                        setSelectedSlot(null);
                                    }}
                                />
                            </FormField>
                        </div>

                        <Button
                            type="button"
                            variant="outline"
                            className="w-full"
                            onClick={lookupAvailability}
                            disabled={lookingUp}
                        >
                            {lookingUp ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                                <Search className="h-4 w-4" />
                            )}
                            Consultar disponibilidad
                        </Button>

                        {lookupError && (
                            <p className="text-xs text-destructive">
                                {lookupError}
                            </p>
                        )}

                        {slots && slots.length > 0 && (
                            <div className="space-y-2">
                                <p className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
                                    <Clock className="h-3 w-3" />
                                    Horarios ofrecidos para el{' '}
                                    {formatDateKey(
                                        date,
                                        profile.timezone,
                                        'EEEE d MMMM'
                                    )}
                                </p>
                                <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-4">
                                    {slots.map((slot) => {
                                        const active =
                                            selectedSlot === slot.startsAt;
                                        return (
                                            <button
                                                key={slot.startsAt}
                                                type="button"
                                                onClick={() => {
                                                    setSelectedSlot(
                                                        slot.startsAt
                                                    );
                                                    setTime(slot.time);
                                                }}
                                                className={cn(
                                                    'rounded-lg border px-2 py-1.5 text-xs font-medium transition-colors',
                                                    active
                                                        ? 'border-zinc-900 bg-zinc-900 text-white'
                                                        : 'hover:border-foreground/30'
                                                )}
                                            >
                                                {slot.time}
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        )}
                    </section>

                    <div className="flex items-start gap-2 rounded-lg bg-muted/50 px-3 py-2.5 text-[11px] text-muted-foreground">
                        <Users className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        <p>
                            El backend no modela especialistas, salas ni equipos:
                            la reserva se asigna al espacio de la sucursal. El
                            precio lo toma del servicio y no se puede editar desde
                            la cita.
                        </p>
                    </div>
                </div>

                <SheetFooter className="border-t bg-muted/20">
                    <div className="flex w-full gap-2">
                        <Button
                            type="button"
                            variant="outline"
                            className="flex-1"
                            onClick={() => onOpenChange(false)}
                            disabled={saving}
                        >
                            Cancelar
                        </Button>
                        <Button
                            type="button"
                            className="flex-1"
                            onClick={handleSubmit}
                            disabled={saving}
                        >
                            {saving ? (
                                <>
                                    <Loader2 className="h-4 w-4 animate-spin" />
                                    Creando…
                                </>
                            ) : (
                                <>
                                    <CalendarPlus className="h-4 w-4" />
                                    Crear reserva
                                </>
                            )}
                        </Button>
                    </div>
                </SheetFooter>
            </SheetContent>
        </Sheet>
    );
}
