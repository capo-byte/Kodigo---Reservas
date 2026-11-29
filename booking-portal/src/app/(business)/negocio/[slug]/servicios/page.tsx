import type { Metadata } from 'next';
import { ServicesView } from '@/components/business/ServicesView';

export const metadata: Metadata = {
    title: 'Tarifas — Panel de negocio',
};

export const instant = false;

export default function BusinessServicesPage() {
    return <ServicesView />;
}
