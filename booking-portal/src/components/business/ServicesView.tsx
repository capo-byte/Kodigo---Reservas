'use client';

import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
    CalendarDays,
    DollarSign,
    Info,
    Loader2,
    RefreshCw,
    Save,
    Scissors,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useBusiness } from '@/components/business/BusinessProvider';
import {
    EmptyState,
    ErrorPanel,
    FormField,
    LoadingPanel,
    PageHeader,
    StatCard,
} from '@/components/business/shared';
import {
    getSalonDateKey,
    getTodayDateKey,
    getWeekDateKeys,
} from '@/lib/timezone';
import { cn } from '@/lib/utils';
import { businessKeys, businessService } from '@/services/business.service';

const UUID_PATTERN =
    /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

function errorMessage(error: unknown): string {
    return error instanceof Error
        ? error.message
        : 'No se pudo consultar la información de servicios.';
}

export function ServicesView() {
    const { connection, profile, actions } = useBusiness();
    const todayKey = useMemo(
        () => getTodayDateKey(profile.timezone),
        [profile.timezone]
    );
    const weekDates = useMemo(
        () => getWeekDateKeys(todayKey, 1),
        [todayKey]
    );

    const [serviceId, setServiceId] = useState('');
    const [price, setPrice] = useState('');
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const agendaQuery = useQuery({
        queryKey: businessKeys.agendaRange(connection, weekDates),
        queryFn: () => businessService.getAgendaRange(connection, weekDates),
        refetchInterval: 60_000,
    });

    const detected = useMemo(() => {
        const counts = new Map<string, number>();
        (agendaQuery.data ?? []).forEach((appointment) => {
            counts.set(
                appointment.serviceId,
                (counts.get(appointment.serviceId) ?? 0) + 1
            );
        });
        return Array.from(counts.entries())
            .map(([id, count]) => ({ id, count }))
            .sort((a, b) => b.count - a.count);
    }, [agendaQuery.data]);

    const handleSubmit = async () => {
        setError(null);

        if (!UUID_PATTERN.test(serviceId.trim())) {
            setError('Ingresa un UUID de servicio válido.');
            return;
        }
        const priceNumber = Number(price);
        if (!Number.isFinite(priceNumber) || priceNumber < 0) {
            setError('El precio debe ser un número mayor o igual a cero.');
            return;
        }

        setSaving(true);
        try {
            const result = await actions.updateServicePrice(
                serviceId.trim(),
                Math.round(priceNumber * 100)
            );
            toast.success('Tarifa actualizada', {
                description: `Servicio ${result.id.slice(
                    0,
                    8
                )} · nuevo precio ${(result.priceMinor / 100).toFixed(2)} ${
                    profile.currency
                }`,
            });
            setPrice('');
        } catch (submitError) {
            const message = errorMessage(submitError);
            setError(message);
            toast.error('No se pudo actualizar la tarifa', {
                description: message,
            });
        } finally {
            setSaving(false);
        }
    };

    if (agendaQuery.isLoading) {
        return <LoadingPanel label="Buscando servicios en la agenda…" />;
    }

    if (agendaQuery.isError) {
        return (
            <ErrorPanel
                message={errorMessage(agendaQuery.error)}
                onRetry={() => agendaQuery.refetch()}
            />
        );
    }

    const daysWithAppointments = new Set(
        (agendaQuery.data ?? []).map((appointment) =>
            getSalonDateKey(appointment.startsAt, profile.timezone)
        )
    ).size;

    return (
        <div className="space-y-5">
            <PageHeader
                title="Tarifas"
                description="La API administrativa solo permite actualizar el precio de un servicio. No expone el catálogo, la creación, el renombrado ni la eliminación de servicios."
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
            </PageHeader>

            <div className="grid gap-2 sm:grid-cols-3">
                <StatCard
                    label="Servicios detectados"
                    value={detected.length}
                    helper="UUID vistos en la semana actual"
                    icon={Scissors}
                />
                <StatCard
                    label="Citas esta semana"
                    value={agendaQuery.data?.length ?? 0}
                    helper="Del lunes al domingo"
                    icon={CalendarDays}
                    tone="violet"
                />
                <StatCard
                    label="Días con citas"
                    value={daysWithAppointments}
                    helper="Dentro de la semana"
                    icon={DollarSign}
                    tone="emerald"
                />
            </div>

            <div className="grid gap-4 xl:grid-cols-2">
                <section className="overflow-hidden rounded-xl border bg-card">
                    <div className="border-b px-4 py-3">
                        <h2 className="text-sm font-semibold">
                            Actualizar precio
                        </h2>
                        <p className="text-[11px] text-muted-foreground">
                            El cambio aplica a las próximas reservas. Cada cita
                            conserva el importe registrado al reservar.
                        </p>
                    </div>
                    <div className="space-y-3 px-4 py-4">
                        {error && (
                            <div className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs font-medium text-destructive">
                                {error}
                            </div>
                        )}
                        <FormField
                            label="UUID del servicio"
                            htmlFor="service-id"
                            hint="Puedes copiarlo desde una cita en la agenda."
                        >
                            <Input
                                id="service-id"
                                value={serviceId}
                                onChange={(event) =>
                                    setServiceId(event.target.value)
                                }
                                placeholder="00000000-0000-0000-0000-000000000000"
                                autoComplete="off"
                            />
                        </FormField>
                        <FormField
                            label={`Nuevo precio (${profile.currency})`}
                            htmlFor="service-price"
                            hint="Se envía a la API en unidades menores (centavos)."
                        >
                            <Input
                                id="service-price"
                                type="number"
                                min={0}
                                step={0.01}
                                value={price}
                                onChange={(event) =>
                                    setPrice(event.target.value)
                                }
                                placeholder="0.00"
                            />
                        </FormField>
                        <Button
                            type="button"
                            onClick={handleSubmit}
                            disabled={saving}
                            className="w-full"
                        >
                            {saving ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                                <Save className="h-4 w-4" />
                            )}
                            {saving ? 'Guardando…' : 'Guardar tarifa'}
                        </Button>
                    </div>
                </section>

                <section className="overflow-hidden rounded-xl border bg-card">
                    <div className="border-b px-4 py-3">
                        <h2 className="text-sm font-semibold">
                            Servicios vistos en la agenda
                        </h2>
                        <p className="text-[11px] text-muted-foreground">
                            La API devuelve el UUID, no el nombre del servicio.
                        </p>
                    </div>

                    {detected.length === 0 ? (
                        <div className="p-4">
                            <EmptyState
                                icon={Scissors}
                                title="Sin servicios en la semana"
                                description="No hay citas en la semana actual. Puedes escribir un UUID manualmente si lo conoces."
                            />
                        </div>
                    ) : (
                        <div className="divide-y">
                            {detected.map((service) => (
                                <div
                                    key={service.id}
                                    className="flex items-center gap-3 px-4 py-2.5"
                                >
                                    <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-zinc-100 font-mono text-[10px] text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                                        {service.id.slice(0, 2)}
                                    </span>
                                    <div className="min-w-0 flex-1">
                                        <p className="truncate font-mono text-[11px] font-medium">
                                            {service.id}
                                        </p>
                                        <p className="text-[10px] text-muted-foreground">
                                            {service.count}{' '}
                                            {service.count === 1
                                                ? 'cita esta semana'
                                                : 'citas esta semana'}
                                        </p>
                                    </div>
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        onClick={() => {
                                            setServiceId(service.id);
                                            setError(null);
                                        }}
                                    >
                                        Usar
                                    </Button>
                                </div>
                            ))}
                        </div>
                    )}

                    <div className="flex items-start gap-2 border-t bg-muted/20 px-4 py-3 text-[11px] text-muted-foreground">
                        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                        <p>
                            Para crear servicios, cambiar su nombre o eliminarlos
                            hace falta una ruta administrativa que el backend aún
                            no expone. El panel no simula esas operaciones.
                        </p>
                    </div>
                </section>
            </div>
        </div>
    );
}
