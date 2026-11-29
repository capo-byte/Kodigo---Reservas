'use client';

import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
    CircleDollarSign,
    Loader2,
    ReceiptText,
    RefreshCw,
    ShieldCheck,
    Undo2,
} from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { useBusiness } from '@/components/business/BusinessProvider';
import {
    EmptyState,
    ErrorPanel,
    LoadingPanel,
    PageHeader,
    StatCard,
} from '@/components/business/shared';
import {
    formatMinorCurrency,
    formatSalonDateTime,
} from '@/lib/timezone';
import { cn } from '@/lib/utils';
import { businessKeys, businessService } from '@/services/business.service';
import {
    BusinessPaymentReview,
    PaymentReviewReason,
    RefundResult,
} from '@/types/booking.contracts';

const REVIEW_META: Record<
    PaymentReviewReason,
    { label: string; classes: string }
> = {
    pending: {
        label: 'Pago pendiente',
        classes:
            'bg-amber-50 text-amber-700 ring-amber-200 dark:bg-amber-500/10 dark:text-amber-300 dark:ring-amber-500/20',
    },
    failed: {
        label: 'Pago fallido',
        classes:
            'bg-rose-50 text-rose-700 ring-rose-200 dark:bg-rose-500/10 dark:text-rose-300 dark:ring-rose-500/20',
    },
    late: {
        label: 'Pago tardío',
        classes:
            'bg-orange-50 text-orange-700 ring-orange-200 dark:bg-orange-500/10 dark:text-orange-300 dark:ring-orange-500/20',
    },
    duplicate: {
        label: 'Posible duplicado',
        classes:
            'bg-violet-50 text-violet-700 ring-violet-200 dark:bg-violet-500/10 dark:text-violet-300 dark:ring-violet-500/20',
    },
};

const REFUND_STATUS_LABEL: Record<RefundResult['status'], string> = {
    authorized: 'Autorizado',
    pending: 'Pendiente en Stripe',
    succeeded: 'Reembolsado',
    failed: 'Falló en Stripe',
    manual: 'Reembolso manual',
};

function errorMessage(error: unknown): string {
    return error instanceof Error
        ? error.message
        : 'No se pudo consultar la información de pagos.';
}

export function PaymentsView() {
    const { connection, profile, actions } = useBusiness();
    const [pendingAction, setPendingAction] = useState<string | null>(null);

    const incomeQuery = useQuery({
        queryKey: businessKeys.income(connection),
        queryFn: () => businessService.getIncome(connection),
        refetchInterval: 60_000,
    });

    const reviewsQuery = useQuery({
        queryKey: businessKeys.reviews(connection),
        queryFn: () => businessService.getPaymentReviews(connection),
        refetchInterval: 60_000,
    });

    const summary = useMemo(() => {
        const income = incomeQuery.data ?? [];
        const gross = income.reduce(
            (total, entry) => total + entry.grossMinor,
            0
        );
        const refunded = income.reduce(
            (total, entry) => total + entry.refundedMinor,
            0
        );
        return { income, gross, refunded, net: gross - refunded };
    }, [incomeQuery.data]);

    const reviews = reviewsQuery.data ?? [];

    const handleRefund = async (
        review: BusinessPaymentReview,
        step: 'autorizar' | 'emitir'
    ) => {
        if (
            !window.confirm(
                step === 'autorizar'
                    ? '¿Autorizar el reembolso de este pago? Solo el administrador de sucursal puede hacerlo.'
                    : '¿Emitir el reembolso autorizado? La API validará el rol del token.'
            )
        ) {
            return;
        }

        const key = `${review.id}:${step}`;
        setPendingAction(key);
        try {
            const result =
                step === 'autorizar'
                    ? await actions.authorizeRefund(review.paymentId)
                    : await actions.issueRefund(review.paymentId);
            toast.success(
                step === 'autorizar'
                    ? 'Reembolso autorizado'
                    : 'Reembolso emitido',
                { description: REFUND_STATUS_LABEL[result.status] }
            );
        } catch (error) {
            toast.error('No se pudo procesar el reembolso', {
                description: errorMessage(error),
            });
        } finally {
            setPendingAction(null);
        }
    };

    const refreshAll = async () => {
        await Promise.all([incomeQuery.refetch(), reviewsQuery.refetch()]);
    };

    const isLoading = incomeQuery.isLoading || reviewsQuery.isLoading;
    const isError = incomeQuery.isError || reviewsQuery.isError;
    const error = incomeQuery.error ?? reviewsQuery.error;
    const fetching = incomeQuery.isFetching || reviewsQuery.isFetching;

    if (isLoading) {
        return <LoadingPanel label="Cargando pagos e ingresos…" />;
    }

    if (isError) {
        return (
            <ErrorPanel
                message={errorMessage(error)}
                onRetry={() => {
                    void refreshAll();
                }}
            />
        );
    }

    return (
        <div className="space-y-5">
            <PageHeader
                title="Pagos"
                description="Ingresos por receptor y revisiones manuales de pagos. La API exige autorización del administrador y emisión de la recepcionista para los reembolsos."
            >
                <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                        void refreshAll();
                    }}
                    disabled={fetching}
                >
                    <RefreshCw
                        className={cn('h-4 w-4', fetching && 'animate-spin')}
                    />
                    Actualizar
                </Button>
            </PageHeader>

            <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-4">
                <StatCard
                    label="Ingresos brutos"
                    value={formatMinorCurrency(
                        summary.gross,
                        profile.currency
                    )}
                    helper="Pagos registrados como pagados"
                    icon={CircleDollarSign}
                    tone="emerald"
                />
                <StatCard
                    label="Reembolsado"
                    value={formatMinorCurrency(
                        summary.refunded,
                        profile.currency
                    )}
                    helper="Incluye emisiones registradas"
                    icon={Undo2}
                    tone="rose"
                />
                <StatCard
                    label="Ingreso neto"
                    value={formatMinorCurrency(
                        summary.net,
                        profile.currency
                    )}
                    helper="Bruto menos reembolsos"
                    icon={ShieldCheck}
                    tone="sky"
                />
                <StatCard
                    label="Revisiones abiertas"
                    value={reviews.length}
                    helper="Requieren resolución manual"
                    icon={ReceiptText}
                    tone="amber"
                />
            </div>

            <section className="overflow-hidden rounded-xl border bg-card">
                <div className="border-b px-4 py-3">
                    <h2 className="text-sm font-semibold">
                        Ingresos por receptor
                    </h2>
                    <p className="text-[11px] text-muted-foreground">
                        Los totales son históricos; la API no permite filtrar por
                        fecha.
                    </p>
                </div>
                {summary.income.length === 0 ? (
                    <p className="px-4 py-6 text-center text-[11px] text-muted-foreground">
                        Todavía no hay pagos registrados.
                    </p>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[520px] text-left text-xs">
                            <thead className="bg-muted/40 text-[10px] uppercase tracking-wide text-muted-foreground">
                                <tr>
                                    <th className="px-4 py-2 font-medium">
                                        Receptor
                                    </th>
                                    <th className="px-4 py-2 text-right font-medium">
                                        Bruto
                                    </th>
                                    <th className="px-4 py-2 text-right font-medium">
                                        Reembolsado
                                    </th>
                                    <th className="px-4 py-2 text-right font-medium">
                                        Neto
                                    </th>
                                </tr>
                            </thead>
                            <tbody className="divide-y">
                                {summary.income.map((entry) => (
                                    <tr key={entry.recipient}>
                                        <td className="px-4 py-2.5 font-medium capitalize">
                                            {entry.recipient === 'branch'
                                                ? 'Sucursal'
                                                : 'Plataforma'}
                                        </td>
                                        <td className="px-4 py-2.5 text-right">
                                            {formatMinorCurrency(
                                                entry.grossMinor,
                                                profile.currency
                                            )}
                                        </td>
                                        <td className="px-4 py-2.5 text-right text-muted-foreground">
                                            {formatMinorCurrency(
                                                entry.refundedMinor,
                                                profile.currency
                                            )}
                                        </td>
                                        <td className="px-4 py-2.5 text-right font-semibold">
                                            {formatMinorCurrency(
                                                entry.grossMinor -
                                                    entry.refundedMinor,
                                                profile.currency
                                            )}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </section>

            <section className="overflow-hidden rounded-xl border bg-card">
                <div className="border-b px-4 py-3">
                    <h2 className="text-sm font-semibold">
                        Revisiones de pago
                    </h2>
                    <p className="text-[11px] text-muted-foreground">
                        Pagos pendientes, fallidos, tardíos o duplicados que la API
                        dejó para resolución manual.
                    </p>
                </div>

                {reviews.length === 0 ? (
                    <div className="p-4">
                        <EmptyState
                            icon={ShieldCheck}
                            title="Sin revisiones pendientes"
                            description="La API no reporta pagos que requieran revisión manual."
                        />
                    </div>
                ) : (
                    <div className="divide-y">
                        {reviews.map((review) => {
                            const meta = REVIEW_META[review.reason];
                            const authorizing =
                                pendingAction === `${review.id}:autorizar`;
                            const issuing =
                                pendingAction === `${review.id}:emitir`;

                            return (
                                <div
                                    key={review.id}
                                    className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center"
                                >
                                    <div className="min-w-0 flex-1 space-y-1">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <span
                                                className={cn(
                                                    'inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-medium ring-1 ring-inset',
                                                    meta.classes
                                                )}
                                            >
                                                {meta.label}
                                            </span>
                                            <span className="text-xs font-semibold">
                                                {formatMinorCurrency(
                                                    review.amountMinor,
                                                    profile.currency
                                                )}
                                            </span>
                                        </div>
                                        <p className="truncate text-[11px] text-muted-foreground">
                                            Ref. {review.reference} · cita{' '}
                                            {review.appointmentId.slice(0, 8)} ·{' '}
                                            {formatSalonDateTime(
                                                review.createdAt,
                                                profile.timezone,
                                                'd MMM HH:mm'
                                            )}
                                        </p>
                                    </div>

                                    <div className="flex flex-wrap items-center gap-2">
                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            onClick={() =>
                                                handleRefund(
                                                    review,
                                                    'autorizar'
                                                )
                                            }
                                            disabled={Boolean(pendingAction)}
                                        >
                                            {authorizing ? (
                                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                            ) : (
                                                <ShieldCheck className="h-3.5 w-3.5" />
                                            )}
                                            Autorizar
                                        </Button>
                                        <Button
                                            type="button"
                                            size="sm"
                                            onClick={() =>
                                                handleRefund(
                                                    review,
                                                    'emitir'
                                                )
                                            }
                                            disabled={Boolean(pendingAction)}
                                        >
                                            {issuing ? (
                                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                            ) : (
                                                <Undo2 className="h-3.5 w-3.5" />
                                            )}
                                            Emitir
                                        </Button>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}

                <div className="border-t bg-muted/20 px-4 py-2.5 text-[11px] text-muted-foreground">
                    Autorizar requiere rol <code>admin</code>; emitir requiere rol{' '}
                    <code>receptionist</code>. La API valida el token del panel y
                    devuelve 403 si el rol no coincide.
                </div>
            </section>
        </div>
    );
}
