'use client';

import { CreditCard } from 'lucide-react';
import { TaxasMaquininhaCard } from '@/components/pagamentos/taxas-maquininha-card';

// Atalho no menu Financeiro para o mesmo cartão das Configurações Globais (lá ficava no fim da página).
export default function TaxasMaquininhaPage() {
    return (
        <div className="space-y-6 max-w-4xl mx-auto">
            <div>
                <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
                    <CreditCard className="h-6 w-6" />
                    Taxas da Maquininha
                </h1>
                <p className="text-gray-500 mt-1">
                    Taxa de débito, crédito por número de parcelas, PIX etc., e se a loja absorve ou repassa ao cliente.
                </p>
            </div>
            <TaxasMaquininhaCard />
        </div>
    );
}
