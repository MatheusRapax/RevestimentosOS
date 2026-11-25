'use client';

import { useState, useEffect, useCallback } from 'react';
import api from '@/lib/api';
import { toast } from 'sonner';

/**
 * O modelo de orçamento padrão é a reserva do logo e dos contatos da loja na nota fiscal (A23). Se o serviço
 * fiscal recusar (logo em formato ou tamanho inválido), a API devolve `avisoFiscal`: mostra e não guarda.
 */
function semAvisoFiscal<T>(dados: T & { avisoFiscal?: string }): T {
    if (!dados || typeof dados !== 'object') return dados;
    const { avisoFiscal, ...resto } = dados;
    if (avisoFiscal) toast.warning(`Nota fiscal: ${avisoFiscal}`, { duration: 15000 });
    return resto as T;
}

export interface QuoteTemplate {
    id: string;
    clinicId: string;
    name: string;
    isDefault: boolean;
    // Dados da Empresa
    companyName?: string;
    companyLogo?: string;
    companyPhone?: string;
    companyEmail?: string;
    companyAddress?: string;
    companyCnpj?: string;
    // Dados Bancários
    bankName?: string;
    bankAgency?: string;
    bankAccount?: string;
    bankAccountHolder?: string;
    bankCnpj?: string;
    pixKey?: string;
    // Termos
    termsAndConditions?: string;
    validityDays: number;
    validityText?: string;
    defaultDeliveryDays?: string;
    // Visual
    primaryColor: string;
    accentColor: string;
    showSignatureLines: boolean;
    showBankDetails: boolean;
    showTerms: boolean;
    showQuantity: boolean;
    showUnitArea: boolean;
    showUnitPrice: boolean;
    footerText?: string;
    paymentMethodsInfo?: string;
    showPaymentMethods: boolean;
    createdAt: string;
    updatedAt: string;
}

export interface CreateQuoteTemplateData {
    name: string;
    isDefault?: boolean;
    companyName?: string;
    companyLogo?: string;
    companyPhone?: string;
    companyEmail?: string;
    companyAddress?: string;
    companyCnpj?: string;
    bankName?: string;
    bankAgency?: string;
    bankAccount?: string;
    bankAccountHolder?: string;
    bankCnpj?: string;
    pixKey?: string;
    termsAndConditions?: string;
    validityDays?: number;
    validityText?: string;
    defaultDeliveryDays?: string;
    primaryColor?: string;
    accentColor?: string;
    showSignatureLines?: boolean;
    showBankDetails?: boolean;
    showTerms?: boolean;
    showQuantity?: boolean;
    showUnitArea?: boolean;
    showUnitPrice?: boolean;
    footerText?: string;
    paymentMethodsInfo?: string;
    showPaymentMethods?: boolean;
}

export function useQuoteTemplates() {
    const [templates, setTemplates] = useState<QuoteTemplate[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const fetchTemplates = useCallback(async () => {
        setIsLoading(true);
        setError(null);
        try {
            const { data } = await api.get('/quotes/templates');
            setTemplates(Array.isArray(data) ? data : []);
        } catch (err: any) {
            // Only set error if it's a real error (not cancelled request or network issue during unmount)
            if (err?.response?.status) {
                setError(err.response?.data?.message || 'Erro ao carregar templates');
            }
            // Silently ignore cancelled/aborted requests
        } finally {
            setIsLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchTemplates();
    }, [fetchTemplates]);

    const createTemplate = async (data: CreateQuoteTemplateData) => {
        const newTemplate = semAvisoFiscal((await api.post('/quotes/templates', data)).data);
        setTemplates((prev) => [...prev, newTemplate]);
        return newTemplate;
    };

    const updateTemplate = async (id: string, data: Partial<CreateQuoteTemplateData>) => {
        const updated = semAvisoFiscal((await api.patch(`/quotes/templates/${id}`, data)).data);
        setTemplates((prev) => prev.map((t) => (t.id === id ? updated : t)));
        return updated;
    };

    const deleteTemplate = async (id: string) => {
        semAvisoFiscal((await api.delete(`/quotes/templates/${id}`)).data);
        setTemplates((prev) => prev.filter((t) => t.id !== id));
    };

    const setDefault = async (id: string) => {
        const updated = semAvisoFiscal((await api.post(`/quotes/templates/${id}/set-default`)).data);
        setTemplates((prev) =>
            prev.map((t) => ({
                ...t,
                isDefault: t.id === id,
            }))
        );
        return updated;
    };

    const getDefault = async (): Promise<QuoteTemplate | null> => {
        try {
            const { data } = await api.get('/quotes/templates/default');
            return data;
        } catch {
            return null;
        }
    };

    return {
        templates,
        isLoading,
        error,
        fetchTemplates,
        createTemplate,
        updateTemplate,
        deleteTemplate,
        setDefault,
        getDefault,
    };
}
