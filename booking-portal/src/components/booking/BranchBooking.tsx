'use client';

import { useState } from 'react';
import type { SalonProfile } from '@/types/booking.contracts';
import { BookingWizard } from './BookingWizard';

export function BranchBooking({ branches, embedded = false }: { branches: SalonProfile[]; embedded?: boolean }) {
    const [branchId, setBranchId] = useState(branches[0]?.branch_id ?? '');
    const branch = branches.find((item) => item.branch_id === branchId);

    if (!branch) {
        return <p>Este negocio aún no tiene sucursales disponibles.</p>;
    }

    return (
        <div className="space-y-6">
            {branches.length > 1 ? (
                <label className="block text-sm font-medium">
                    Sucursal
                    <select
                        className="mt-2 block w-full rounded-md border bg-background p-2"
                        value={branchId}
                        onChange={(event) => setBranchId(event.target.value)}
                    >
                        {branches.map((item) => <option key={item.branch_id} value={item.branch_id}>{item.address}</option>)}
                    </select>
                </label>
            ) : <p className="text-sm text-muted-foreground">Sucursal: {branch.address}</p>}
            {branch.services.length > 0
                ? <BookingWizard key={branch.branch_id} salon={branch} embedded={embedded} />
                : <p>Esta sucursal aún no tiene servicios disponibles.</p>}
        </div>
    );
}
