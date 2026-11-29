'use client';

import { useState, type FormEvent, type ReactNode } from 'react';
import {
    Building2,
    GitBranch,
    Globe2,
    KeyRound,
    Loader2,
    PlugZap,
    ShieldCheck,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { FormField, LoadingPanel } from '@/components/business/shared';
import { useBusinessSession } from '@/components/business/BusinessProvider';
import { BusinessProfile } from '@/types/booking.contracts';

const UUID_PATTERN =
    /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

interface BusinessGateProps {
    profile: BusinessProfile;
    children: ReactNode;
}

export function BusinessGate({ profile, children }: BusinessGateProps) {
    const { ready, connection } = useBusinessSession();

    if (!ready) {
        return (
            <div className="mx-auto flex min-h-screen w-full max-w-xl items-center px-4">
                <LoadingPanel label="Cargando sesión del panel…" />
            </div>
        );
    }

    if (!connection) {
        return <ConnectionScreen profile={profile} />;
    }

    return <>{children}</>;
}

function ConnectionScreen({ profile }: { profile: BusinessProfile }) {
    const { connect, connecting, connectError } = useBusinessSession();
    const [businessId, setBusinessId] = useState(
        process.env.NEXT_PUBLIC_BUSINESS_ID ?? ''
    );
    const [branchId, setBranchId] = useState(
        process.env.NEXT_PUBLIC_BRANCH_ID ?? ''
    );
    const [publicSlug, setPublicSlug] = useState(
        process.env.NEXT_PUBLIC_BUSINESS_SLUG ?? profile.slug
    );
    const [token, setToken] = useState('');
    const [localError, setLocalError] = useState<string | null>(null);

    const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        setLocalError(null);

        if (!UUID_PATTERN.test(businessId.trim())) {
            setLocalError('El businessId debe ser un UUID válido.');
            return;
        }
        if (!UUID_PATTERN.test(branchId.trim())) {
            setLocalError('El branchId debe ser un UUID válido.');
            return;
        }
        if (!publicSlug.trim()) {
            setLocalError('Indica el identificador público del negocio.');
            return;
        }
        if (token.trim().length < 43 || token.trim().length > 128) {
            setLocalError(
                'El token debe tener entre 43 y 128 caracteres (formato de la API).'
            );
            return;
        }

        try {
            await connect({
                businessId: businessId.trim(),
                branchId: branchId.trim(),
                publicSlug: publicSlug.trim(),
                token: token.trim(),
            });
        } catch {
            // connect() ya expone el error en connectError.
        }
    };

    const error = localError ?? connectError;
    const apiUrl = process.env.NEXT_PUBLIC_API_URL;

    return (
        <div className="flex min-h-screen items-center justify-center bg-zinc-50 px-4 py-10 dark:bg-background">
            <div className="w-full max-w-lg space-y-4">
                <div className="flex items-center gap-3">
                    <span className="inline-flex h-11 w-11 items-center justify-center rounded-xl bg-zinc-900 text-white">
                        <PlugZap className="h-5 w-5" />
                    </span>
                    <div>
                        <h1 className="text-lg font-semibold">
                            Conectar con la API
                        </h1>
                        <p className="text-xs text-muted-foreground">
                            Panel de {profile.name}
                        </p>
                    </div>
                </div>

                <Card className="gap-0 overflow-hidden p-0">
                    <form onSubmit={handleSubmit} className="space-y-4 p-4">
                        {error && (
                            <div className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs font-medium text-destructive">
                                {error}
                            </div>
                        )}

                        <FormField
                            label="Business ID"
                            htmlFor="connection-business"
                            hint="UUID del negocio en la tabla businesses."
                        >
                            <div className="relative">
                                <Building2 className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                                <Input
                                    id="connection-business"
                                    value={businessId}
                                    onChange={(event) =>
                                        setBusinessId(event.target.value)
                                    }
                                    placeholder="00000000-0000-0000-0000-000000000000"
                                    className="pl-8 font-mono text-xs"
                                    autoComplete="off"
                                />
                            </div>
                        </FormField>

                        <FormField
                            label="Branch ID"
                            htmlFor="connection-branch"
                            hint="UUID de la sucursal en la tabla branches."
                        >
                            <div className="relative">
                                <GitBranch className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                                <Input
                                    id="connection-branch"
                                    value={branchId}
                                    onChange={(event) =>
                                        setBranchId(event.target.value)
                                    }
                                    placeholder="00000000-0000-0000-0000-000000000000"
                                    className="pl-8 font-mono text-xs"
                                    autoComplete="off"
                                />
                            </div>
                        </FormField>

                        <FormField
                            label="Identificador público"
                            htmlFor="connection-slug"
                            hint="Se usa en las rutas públicas de reservas y disponibilidad."
                        >
                            <div className="relative">
                                <Globe2 className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                                <Input
                                    id="connection-slug"
                                    value={publicSlug}
                                    onChange={(event) =>
                                        setPublicSlug(event.target.value)
                                    }
                                    placeholder="mibarberia503"
                                    className="pl-8"
                                    autoComplete="off"
                                />
                            </div>
                        </FormField>

                        <FormField
                            label="Token de acceso"
                            htmlFor="connection-token"
                            hint="El token lo emite el backend. Se guarda solo en sessionStorage de esta pestaña."
                        >
                            <div className="relative">
                                <KeyRound className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
                                <Input
                                    id="connection-token"
                                    type="password"
                                    value={token}
                                    onChange={(event) =>
                                        setToken(event.target.value)
                                    }
                                    placeholder="Bearer token de la API"
                                    className="pl-8 font-mono text-xs"
                                    autoComplete="off"
                                />
                            </div>
                        </FormField>

                        <div className="flex items-start gap-2 rounded-lg bg-muted/50 px-3 py-2.5 text-[11px] text-muted-foreground">
                            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                            <p>
                                La API valida el negocio, la sucursal y el rol del
                                token en cada operación. El panel no sustituye esos
                                permisos. Para reembolsos, el token debe tener rol{' '}
                                <code>admin</code> para autorizar o{' '}
                                <code>receptionist</code> para emitir.
                            </p>
                        </div>

                        <Button
                            type="submit"
                            className="w-full"
                            disabled={connecting}
                        >
                            {connecting ? (
                                <>
                                    <Loader2 className="h-4 w-4 animate-spin" />
                                    Validando conexión…
                                </>
                            ) : (
                                <>
                                    <PlugZap className="h-4 w-4" />
                                    Conectar panel
                                </>
                            )}
                        </Button>
                    </form>

                    <div className="border-t bg-muted/20 px-4 py-3 text-[11px] text-muted-foreground">
                        API:{' '}
                        <code className="break-all">
                            {apiUrl || 'NEXT_PUBLIC_API_URL no configurada'}
                        </code>
                        . El token no se guarda en el repositorio ni en variables
                        públicas.
                    </div>
                </Card>
            </div>
        </div>
    );
}
