import type { Metadata } from 'next';
import { PaymentsView } from '@/components/business/PaymentsView';

export const metadata: Metadata = {
    title: 'Pagos — Panel de negocio',
};

export const instant = false;

export default function BusinessPaymentsPage() {
    return <PaymentsView />;
}
