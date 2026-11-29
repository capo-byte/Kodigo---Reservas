'use client';

import { useState } from 'react';
import {
    Banknote,
    CalendarClock,
    CheckCircle2,
    Clock,
    Copy,
    Loader2,
    RotateCcw,
    Scissors,
    UserX,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
    Sheet,
    SheetContent,
    SheetDescription,
    SheetHeader,
    SheetTitle,
} from '@/components/ui/sheet';
import { Select } from '@/components/ui/select';
import { useBusiness } from '@/components/business/BusinessProvider';
import {
    FormField,
    StatusBadge,
    getInitials,
} from '@/components/business/shared';
import {
    dateKeyAndTimeToIso,
    formatDateKey,
    formatSalonDateTime,
    getSalonDateKey,
    getSalonTimeInputValue,
} from '@/lib/timezone';
import { BusinessAgendaAppointment } from '@/types/booking.contracts';

interface AppointmentDetailsSheetProps {
    appointment: BusinessAgendaAppointment | null;
    open: boolean;
    onOpenChange: (open: boolean) => void;
}

function errorMessage(error: unknown): string {
    return error instanceof Error
        ? error.message
        : 'No se pudo completar la operación.';
}

export function AppointmentDetailsSheet({
    appointment,
    open,
    onOpenChange,
}: AppointmentDetailsSheetProps) {
    if (!open || !appointment) {
        return null;
    }

    return (
        <AppointmentDetailsContent
            key={`${appointment.id}-${appointment.startsAt}-${appointment.status}`}
            appointment={appointment}
            onOpenChange={onOpenChange}
        />
    );
}

function AppointmentDetailsContent({
    appointment,
    onOpenChange,
}: {
    appointment: BusinessAgendaAppointment;
    onOpenChange: (open: boolean) => void;
}) {
    const { profile, actions } = useBusiness();
    const [rescheduleDate, setRescheduleDate] = useState(() =>
        getSalonDateKey(appointment.startsAt, profile.timezone)
    );
    const [rescheduleTime, setRescheduleTime] = useState(() =>
        getSalonTimeInputValue(appointment.startsAt, profile.timezone)
    );
    const [amount, setAmount] = useState('');
    const [reference, setReference] = useState('');
    const [recipient, setRecipient] = useState<'branch' | 'platform'>('branch');
    const [paymentStatus, setPaymentStatus] = useState<
        'paid' | 'pending' | 'failed'
    >('paid');
    const [method, setMethod] = useState<'cash' | 'external'>('cash');
    const [pendingAction, setPendingAction] = useState<string | null>(null);

    const isConfirmed = appointment.status === 'confirmed';
    const fullName = `${appointment.firstName} ${appointment.lastName}`.trim();

    const handleComplete = async () => {
        if (
            !window.confirm(
                '¿Marcar la cita como atendida? La API exige que hayan pasado al menos 20 minutos desde su inicio.'
            )
        ) {
            return;
        }

        setPendingAction('completed');
        try {
            await actions.completeAppointment(appointment.id);
            toast.success('Cita marcada como atendida');
            onOpenChange(false);
        } catch (error) {
            toast.error('No se pudo completar la cita', {
                description: errorMessage(error),
            });
        } finally {
            setPendingAction(null);
        }
    };

    const handleNoShow = async () => {
        if (
            !window.confirm(
                '¿Registrar que el cliente no asistió? El espacio se liberará para otra cita.'
            )
        ) {
            return;
        }

        setPendingAction('no-show');
        try {
            await actions.markNoShow(appointment.id);
            toast.success('Inasistencia registrada');
            onOpenChange(false);
        } catch (error) {
            toast.error('No se pudo registrar la inasistencia', {
                description: errorMessage(error),
            });
        } finally {
            setPendingAction(null);
        }
    };

    const handleReschedule = async () => {
        if (!rescheduleDate || !rescheduleTime) {
            toast.error('Selecciona la nueva fecha y hora.');
            return;
        }

        setPendingAction('reschedule');
        try {
            await actions.rescheduleAppointment(
                appointment.id,
                dateKeyAndTimeToIso(
                    rescheduleDate,
                    rescheduleTime,
                    profile.timezone
                )
            );
            toast.success('Cita reprogramada');
            onOpenChange(false);
        } catch (error) {
            toast.error('No se pudo reprogramar', {
                description: errorMessage(error),
            });
        } finally {
            setPendingAction(null);
        }
    };

    const handlePayment = async () => {
        const amountNumber = Number(amount);
        if (!Number.isFinite(amountNumber) || amountNumber <= 0) {
            toast.error('Ingresa un importe mayor que cero.');
            return;
        }
        if (!reference.trim()) {
            toast.error('Ingresa una referencia para el pago.');
            return;
        }

        setPendingAction('payment');
        try {
            const result = await actions.recordPayment(appointment.id, {
                reference: reference.trim(),
                recipient,
                status: paymentStatus,
                amountMinor: Math.round(amountNumber * 100),
                method,
            });
            toast.success('Pago registrado', {
                description: result.requiresReview
                    ? 'El pago quedó en revisión manual.'
                    : 'El pago se guardó correctamente.',
            });
            setReference('');
            setAmount('');
        } catch (error) {
            toast.error('No se pudo registrar el pago', {
                description: errorMessage(error),
            });
        } finally {
            setPendingAction(null);
        }
    };

    const copyServiceId = async () => {
        try {
            await navigator.clipboard.writeText(appointment.serviceId);
            toast.success('UUID del servicio copiado');
        } catch {
            toast.error('No se pudo copiar el UUID');
        }
    };

    return (
        <Sheet open onOpenChange={onOpenChange}>
            <SheetContent side="right" className="w-full gap-0 sm:max-w-md">
                <SheetHeader className="border-b">
                    <div className="flex items-start gap-3">
                        <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-zinc-900 text-sm font-semibold text-white">
                            {getInitials(fullName)}
                        </span>
                        <div className="min-w-0 flex-1 space-y-1">
                            <SheetTitle className="truncate">
                                {fullName || 'Cita'}
                            </SheetTitle>
                            <div className="flex flex-wrap items-center gap-2">
                                <StatusBadge status={appointment.status} />
                                <span className="text-[11px] text-muted-foreground">
                                    Cita de 20 minutos
                                </span>
                            </div>
                        </div>
                    </div>
                    <SheetDescription className="sr-only">
                        Detalle y acciones de la cita
                    </SheetDescription>
                </SheetHeader>

                <div className="flex-1 space-y-5 overflow-y-auto px-4 py-4">
                    <section className="space-y-2.5 rounded-xl border bg-muted/20 p-3.5">
                        <div className="flex items-center gap-2 text-sm font-medium">
                            <Scissors className="h-4 w-4 text-muted-foreground" />
                            Servicio
                            <button
                                type="button"
                                onClick={copyServiceId}
                                className="ml-auto inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground transition-colors hover:bg-background hover:text-foreground"
                                title={appointment.serviceId}
                            >
                                <Copy className="h-3 w-3" />
                                {appointment.serviceId.slice(0, 8)}
                            </button>
                        </div>
                        <div className="flex items-center gap-2 text-sm">
                            <CalendarClock className="h-4 w-4 text-muted-foreground" />
                            <span className="first-letter:uppercase">
                                {formatDateKey(
                                    getSalonDateKey(
                                        appointment.startsAt,
                                        profile.timezone
                                    ),
                                    profile.timezone,
                                    "EEEE d 'de' MMMM"
                                )}
                            </span>
                        </div>
                        <div className="flex items-center gap-2 text-sm">
                            <Clock className="h-4 w-4 text-muted-foreground" />
                            {formatSalonDateTime(
                                appointment.startsAt,
                                profile.timezone,
                                'HH:mm'
                            )}{' '}
                            –{' '}
                            {formatSalonDateTime(
                                appointment.endsAt,
                                profile.timezone,
                                'HH:mm'
                            )}
                        </div>
                    </section>

                    {isConfirmed && (
                        <section className="space-y-2 border-t pt-4">
                            <h3 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                                Acciones rápidas
                            </h3>
                            <div className="grid grid-cols-2 gap-2">
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    className="h-auto flex-col gap-1 py-2 text-[11px] text-emerald-700 hover:bg-emerald-50"
                                    onClick={handleComplete}
                                    disabled={Boolean(pendingAction)}
                                >
                                    {pendingAction === 'completed' ? (
                                        <Loader2 className="h-4 w-4 animate-spin" />
                                    ) : (
                                        <CheckCircle2 className="h-4 w-4" />
                                    )}
                                    Atendida
                                </Button>
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    className="h-auto flex-col gap-1 py-2 text-[11px] text-rose-700 hover:bg-rose-50"
                                    onClick={handleNoShow}
                                    disabled={Boolean(pendingAction)}
                                >
                                    {pendingAction === 'no-show' ? (
                                        <Loader2 className="h-4 w-4 animate-spin" />
                                    ) : (
                                        <UserX className="h-4 w-4" />
                                    )}
                                    No asistió
                                </Button>
                            </div>
                        </section>
                    )}

                    <section className="space-y-3 border-t pt-4">
                        <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                            <RotateCcw className="h-3.5 w-3.5" />
                            Reprogramar
                        </h3>
                        <p className="text-[11px] text-muted-foreground">
                            La API permite un solo cambio, a una hora posterior y
                            dentro de las 48 horas siguientes al inicio original.
                        </p>
                        <div className="grid grid-cols-2 gap-2">
                            <FormField
                                label="Nueva fecha"
                                htmlFor="reschedule-date"
                            >
                                <Input
                                    id="reschedule-date"
                                    type="date"
                                    value={rescheduleDate}
                                    onChange={(event) =>
                                        setRescheduleDate(event.target.value)
                                    }
                                    disabled={
                                        !isConfirmed || Boolean(pendingAction)
                                    }
                                />
                            </FormField>
                            <FormField
                                label="Nueva hora"
                                htmlFor="reschedule-time"
                            >
                                <Input
                                    id="reschedule-time"
                                    type="time"
                                    step={1800}
                                    value={rescheduleTime}
                                    onChange={(event) =>
                                        setRescheduleTime(event.target.value)
                                    }
                                    disabled={
                                        !isConfirmed || Boolean(pendingAction)
                                    }
                                />
                            </FormField>
                        </div>
                        <Button
                            type="button"
                            className="w-full"
                            onClick={handleReschedule}
                            disabled={!isConfirmed || Boolean(pendingAction)}
                        >
                            {pendingAction === 'reschedule' ? (
                                <>
                                    <Loader2 className="h-4 w-4 animate-spin" />
                                    Reprogramando…
                                </>
                            ) : (
                                'Guardar nueva fecha'
                            )}
                        </Button>
                    </section>

                    <section className="space-y-3 border-t pt-4">
                        <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                            <Banknote className="h-3.5 w-3.5" />
                            Registrar pago
                        </h3>
                        <p className="text-[11px] text-muted-foreground">
                            La API exige que el importe coincida con el precio
                            guardado en la cita. Puede quedar en revisión si el
                            pago es tardío o duplicado.
                        </p>
                        <div className="grid grid-cols-2 gap-2">
                            <FormField
                                label={`Importe (${profile.currency})`}
                                htmlFor="payment-amount"
                            >
                                <Input
                                    id="payment-amount"
                                    type="number"
                                    min={0}
                                    step={0.01}
                                    value={amount}
                                    onChange={(event) =>
                                        setAmount(event.target.value)
                                    }
                                    placeholder="0.00"
                                />
                            </FormField>
                            <FormField
                                label="Referencia"
                                htmlFor="payment-reference"
                            >
                                <Input
                                    id="payment-reference"
                                    value={reference}
                                    onChange={(event) =>
                                        setReference(event.target.value)
                                    }
                                    placeholder="recibo-001"
                                />
                            </FormField>
                            <FormField
                                label="Receptor"
                                htmlFor="payment-recipient"
                            >
                                <Select
                                    id="payment-recipient"
                                    value={recipient}
                                    onChange={(event) =>
                                        setRecipient(
                                            event.target.value as
                                                | 'branch'
                                                | 'platform'
                                        )
                                    }
                                >
                                    <option value="branch">Sucursal</option>
                                    <option value="platform">Plataforma</option>
                                </Select>
                            </FormField>
                            <FormField
                                label="Estado"
                                htmlFor="payment-status"
                            >
                                <Select
                                    id="payment-status"
                                    value={paymentStatus}
                                    onChange={(event) =>
                                        setPaymentStatus(
                                            event.target.value as
                                                | 'paid'
                                                | 'pending'
                                                | 'failed'
                                        )
                                    }
                                >
                                    <option value="paid">Pagado</option>
                                    <option value="pending">Pendiente</option>
                                    <option value="failed">Fallido</option>
                                </Select>
                            </FormField>
                            <FormField
                                label="Método"
                                htmlFor="payment-method"
                                className="col-span-2"
                            >
                                <Select
                                    id="payment-method"
                                    value={method}
                                    onChange={(event) =>
                                        setMethod(
                                            event.target.value as
                                                | 'cash'
                                                | 'external'
                                        )
                                    }
                                >
                                    <option value="cash">Efectivo</option>
                                    <option value="external">Externo</option>
                                </Select>
                            </FormField>
                        </div>
                        <Button
                            type="button"
                            variant="outline"
                            className="w-full"
                            onClick={handlePayment}
                            disabled={Boolean(pendingAction)}
                        >
                            {pendingAction === 'payment' ? (
                                <>
                                    <Loader2 className="h-4 w-4 animate-spin" />
                                    Registrando…
                                </>
                            ) : (
                                'Registrar pago'
                            )}
                        </Button>
                    </section>
                </div>
            </SheetContent>
        </Sheet>
    );
}
