'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState } from 'react';
import { useAuth } from '@/hooks/use-auth';
import {
    ArrowRightLeft,
    Users,
    Package,
    Shield,
    ClipboardList,
    ArrowLeftRight,
    Home,
    FileText,
    Building2,
    ShoppingCart,
    DollarSign,
    Truck,
    ChevronRight,
    ChevronLeft,
    LucideIcon,
    Percent,
    Search,
    Settings,
    // New differentiated icons:
    PenTool,
    LayoutDashboard,
    AlertTriangle,
    Factory,
    ShoppingBag,
    CreditCard,
    Wallet,
    Landmark,
    Tags,
    Activity,
    LayoutGrid,
    BookOpen,
    Receipt,
} from 'lucide-react';
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from '@/components/ui/popover';
import {
    Sheet,
    SheetContent,
    SheetHeader,
    SheetTitle,
    SheetDescription,
} from '@/components/ui/sheet';
import { ChangelogDialog } from './changelog-dialog';
import latestRelease from '@/data/latest-release.json';

// Menu sections organized by business area
type MenuItem = {
    href: string;
    label: string;
    icon: LucideIcon;
    module?: string;
    permission?: string;
};
type MenuSection = { title: string; icon: LucideIcon; items: MenuItem[] };

const menuSections: MenuSection[] = [
    {
        title: 'Comercial',
        icon: ShoppingBag,
        items: [
            { href: '/dashboard/clientes', label: 'Clientes', icon: Users, module: 'SALES', permission: 'customer.read' },
            { href: '/dashboard/arquitetos', label: 'Arquitetos', icon: PenTool, module: 'ARCHITECTS', permission: 'architect.read' },
            { href: '/dashboard/orcamentos', label: 'Orçamentos', icon: FileText, module: 'SALES', permission: 'quote.read' },
            { href: '/dashboard/pedidos', label: 'Pedidos', icon: ShoppingCart, module: 'SALES', permission: 'order.read' },
            { href: '/dashboard/vendas/catalogo', label: 'Catálogo de Produtos', icon: Tags, module: 'SALES', permission: 'product.read' },
            { href: '/dashboard/vendas/promocoes', label: 'Promoções', icon: Percent, module: 'PROMOTIONS', permission: 'promotion.read' },
            { href: '/dashboard/vendas/transferencias', label: 'Transferir vendas', icon: ArrowRightLeft, module: 'SALES', permission: 'sales.transfer' },
        ],
    },
    {
        title: 'Estoque & Logística',
        icon: Package,
        items: [
            { href: '/dashboard/estoque', label: 'Visão Geral', icon: LayoutDashboard, module: 'STOCK', permission: 'stock.view' },
            { href: '/dashboard/estoque/produtos', label: 'Produtos', icon: Package, module: 'STOCK', permission: 'product.update' },
            { href: '/dashboard/estoque/movimentacoes', label: 'Movimentações', icon: ArrowLeftRight, module: 'STOCK', permission: 'stock.view' },
            { href: '/dashboard/estoque/ocorrencias', label: 'Avarias (RMA)', icon: AlertTriangle, module: 'RMA', permission: 'rma.read' },
            { href: '/dashboard/entregas', label: 'Expedição / Entregas', icon: Truck, module: 'DELIVERIES', permission: 'delivery.read' },
        ],
    },
    {
        title: 'Compras',
        icon: ClipboardList,
        items: [
            { href: '/dashboard/fornecedores', label: 'Fornecedores', icon: Factory, module: 'PURCHASES', permission: 'supplier.read' },
            { href: '/dashboard/compras', label: 'Pedidos de Compra', icon: ShoppingCart, module: 'PURCHASES', permission: 'purchase.read' },
        ],
    },
    {
        title: 'Financeiro',
        icon: DollarSign,
        items: [
            { href: '/dashboard/financeiro', label: 'Visão Geral', icon: DollarSign, module: 'FINANCE', permission: 'finance.read' },
            { href: '/dashboard/financeiro/contas-a-pagar', label: 'Contas a Pagar', icon: CreditCard, module: 'FINANCE', permission: 'finance.read' },
            { href: '/dashboard/financeiro/taxas-maquininha', label: 'Taxas da Maquininha', icon: Percent, module: 'FINANCE', permission: 'clinic.settings.manage' },
            { href: '/dashboard/financeiro/notas-servico', label: 'Notas de Serviço', icon: Landmark, module: 'FINANCE', permission: 'finance.read' },
            { href: '/dashboard/financeiro/vendedores', label: 'Comissões Vendedores', icon: Wallet, module: 'FINANCE', permission: 'commission.report.read' },
            { href: '/dashboard/financeiro/arquitetos', label: 'Comissões Arquitetos', icon: Landmark, module: 'FINANCE', permission: 'commission.report.read' },
        ],
    },
    {
        title: 'Administração',
        icon: Shield,
        items: [
            { href: '/dashboard/admin/configuracoes', label: 'Configurações Globais', icon: Settings, module: 'ADMIN', permission: 'clinic.settings.manage' },
            { href: '/dashboard/configuracoes/comissoes', label: 'Regras de Comissão', icon: Percent, module: 'ADMIN', permission: 'commission.manage' },
            { href: '/dashboard/configuracoes/fiscal', label: 'Configuração Fiscal', icon: Receipt, module: 'ADMIN', permission: 'fiscal.config' },
            { href: '/dashboard/admin/catalogo', label: 'Config. de Catálogo', icon: Tags, module: 'STOCK', permission: 'catalogue.settings' },
            { href: '/dashboard/admin/usuarios', label: 'Usuários', icon: Users, module: 'ADMIN', permission: 'role.manage' },
            { href: '/dashboard/admin/papeis', label: 'Papéis e Acessos', icon: Shield, module: 'ADMIN', permission: 'role.read' },
            { href: '/dashboard/configuracoes/templates', label: 'Templates', icon: FileText, module: 'ADMIN', permission: 'clinic.settings.manage' },
            { href: '/dashboard/configuracoes/ambientes', label: 'Ambientes', icon: LayoutGrid, module: 'ADMIN', permission: 'environment.read' },
            { href: '/dashboard/admin/auditoria', label: 'Auditoria', icon: Activity, module: 'ADMIN', permission: 'audit.read' },
        ],
    },
    {
        title: 'Ajuda',
        icon: BookOpen,
        items: [
            // sem `module`: visível para todos os usuários
            { href: '/dashboard/ajuda', label: 'Manual do Operador', icon: BookOpen },
        ],
    },
];

interface SectionPopoverProps {
    section: MenuSection;
    isActive: (href: string) => boolean;
    enabledModules: string[];
    userPermissions: string[];
    isSuperAdmin: boolean;
}

function SectionPopover({ section, isActive, enabledModules, userPermissions, isSuperAdmin }: SectionPopoverProps) {
    const [open, setOpen] = useState(false);
    const Icon = section.icon;

    const filteredItems = section.items.filter(item => {
        if (isSuperAdmin) return true;
        if (item.module && !enabledModules.includes(item.module)) return false;
        // Removed validation to allow the user to click the item and see the restricted pop-up
        return true;
    });

    if (filteredItems.length === 0) return null;

    const hasActiveItem = filteredItems.some(item => isActive(item.href));

    return (
        <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
                <button
                    className={`w-full flex items-center justify-center p-3 rounded-lg transition ${hasActiveItem
                        ? 'bg-blue-600 text-white'
                        : 'text-gray-300 hover:bg-gray-800'
                        }`}
                    title={section.title}
                >
                    <Icon size={22} />
                </button>
            </PopoverTrigger>
            <PopoverContent
                side="right"
                align="start"
                className="w-48 p-2 bg-gray-900 border-gray-700"
                sideOffset={8}
            >
                <div className="text-xs font-semibold text-gray-400 uppercase tracking-wider px-2 py-1 mb-1">
                    {section.title}
                </div>
                {filteredItems.map((item) => {
                    const ItemIcon = item.icon;
                    const active = isActive(item.href);

                    return (
                        <Link
                            key={item.href}
                            href={item.href}
                            onClick={() => setOpen(false)}
                            className={`flex items-center gap-2 px-3 py-2 rounded-lg transition text-sm ${active
                                ? 'bg-blue-600 text-white'
                                : 'text-gray-300 hover:bg-gray-800'
                                }`}
                        >
                            <ItemIcon size={16} />
                            <span>{item.label}</span>
                        </Link>
                    );
                })}
            </PopoverContent>
        </Popover>
    );
}

interface SidebarProps {
    isMobileOpen?: boolean;
    onMobileOpenChange?: (open: boolean) => void;
}

export default function Sidebar({ isMobileOpen = false, onMobileOpenChange }: SidebarProps) {
    const { user, activeClinic: activeClinicId } = useAuth();
    const pathname = usePathname();
    const [isCollapsed, setIsCollapsed] = useState(true);

    const activeClinic = user?.clinics.find(c => c.id === activeClinicId);
    const enabledModules = (activeClinic as any)?.modules || [];
    const userPermissions = (activeClinic as any)?.permissions || [];
    const isSuperAdmin = user?.isSuperAdmin || false;

    const filteredMenuSections = menuSections.map(section => ({
        ...section,
        items: section.items.filter(item => {
            if (isSuperAdmin) return true;
            if (item.module && !enabledModules.includes(item.module)) return false;
            // Removed: !userPermissions.includes(item.permission)
            return true;
        })
    })).filter(section => section.items.length > 0);

    const isActive = (href: string) => {
        const exactMatchRoutes = [
            '/dashboard/estoque',
            '/dashboard/atendimentos',
            '/dashboard/financeiro',
        ];

        if (exactMatchRoutes.includes(href)) {
            return pathname === href;
        }

        return pathname === href || pathname.startsWith(href + '/');
    };

    return (
        <>
        {/* U3: menu fixo só a partir de md — abaixo disso vira a gaveta renderizada logo abaixo. */}
        <div className={`hidden md:flex print:hidden ${isCollapsed ? 'w-16' : 'w-64'} h-full bg-gray-900 text-white flex-col transition-all duration-300 shrink-0`}>
            {/* Header */}
            <div className={`border-b border-gray-800 flex items-center h-[89px] ${isCollapsed ? 'justify-center px-2' : 'justify-between px-6'}`}>
                {!isCollapsed && (
                    <>
                        {(activeClinic as any)?.logoUrl ? (
                            <img
                                src={(activeClinic as any).logoUrl}
                                alt={activeClinic?.name}
                                className="max-h-12 max-w-[150px] object-contain"
                            />
                        ) : (
                            <img
                                src="/logo.png"
                                alt="MOA NEXUS"
                                className="max-h-12 w-auto object-contain"
                            />
                        )}
                    </>
                )}
                <Link
                    href="/dashboard"
                    className={`flex items-center justify-center rounded-lg hover:bg-gray-800 transition-colors ${isCollapsed ? 'w-10 h-10' : 'p-2'}`}
                    title="Ir para Home"
                >
                    <Home size={20} />
                </Link>
            </div>

            {/* Navigation */}
            <nav className={`flex-1 py-4 space-y-2 ${isCollapsed ? 'px-2 overflow-visible' : 'px-4 overflow-y-auto'}`}>
                {isCollapsed ? (
                    // Collapsed: Show only icons with popover submenus
                    <div className="space-y-2">
                        {filteredMenuSections.map((section) => (
                            <SectionPopover
                                key={section.title}
                                section={section}
                                isActive={isActive}
                                enabledModules={enabledModules}
                                userPermissions={userPermissions}
                                isSuperAdmin={isSuperAdmin}
                            />
                        ))}
                    </div>
                ) : (
                    // Expanded: Show full menu with labels
                    filteredMenuSections.map((section) => (
                        <div key={section.title} className="space-y-1">
                            <div className="px-4 py-2 text-xs font-semibold text-gray-400 uppercase tracking-wider">
                                {section.title}
                            </div>
                            {section.items.map((item) => {
                                const Icon = item.icon;
                                const active = isActive(item.href);

                                return (
                                    <Link
                                        key={item.href}
                                        href={item.href}
                                        className={`flex items-center gap-3 px-4 py-3 rounded-lg transition ${active
                                            ? 'bg-blue-600 text-white'
                                            : 'text-gray-300 hover:bg-gray-800'
                                            }`}
                                    >
                                        <Icon size={20} />
                                        <span>{item.label}</span>
                                    </Link>
                                );
                            })}
                        </div>
                    ))
                )}
            </nav>

            {/* Collapse Toggle Button and Version Info */}
            <div className="border-t border-gray-800 p-2 flex flex-col">
                <div className={`text-[10px] text-gray-500 text-center mb-2 font-mono ${isCollapsed ? 'opacity-0 h-0 hidden' : 'opacity-100 block transition-opacity delay-150'}`}>
                    v{latestRelease.version}
                </div>
                <button
                    onClick={() => setIsCollapsed(!isCollapsed)}
                    className="w-full flex items-center justify-center gap-2 p-3 rounded-lg text-gray-400 hover:bg-gray-800 hover:text-white transition"
                    title={isCollapsed ? 'Expandir menu' : 'Recolher menu'}
                >
                    {isCollapsed ? (
                        <ChevronRight size={20} />
                    ) : (
                        <>
                            <ChevronLeft size={20} />
                            <span className="text-sm">Recolher</span>
                        </>
                    )}
                </button>
                <ChangelogDialog />
            </div>
        </div>

        {/* U3: gaveta de navegação para telas pequenas — mesmo conteúdo do menu expandido. */}
        <Sheet open={isMobileOpen} onOpenChange={onMobileOpenChange}>
            <SheetContent side="left" className="w-72 bg-gray-900 text-white border-gray-800 p-0 flex flex-col gap-0">
                <SheetHeader className="border-b border-gray-800 text-left">
                    <SheetTitle className="text-white">MOA NEXUS</SheetTitle>
                    <SheetDescription className="text-gray-400">
                        {activeClinic?.name || 'Menu de navegação'}
                    </SheetDescription>
                </SheetHeader>
                <nav className="flex-1 min-h-0 overflow-y-auto px-4 py-4 space-y-2">
                    {filteredMenuSections.map((section) => (
                        <div key={section.title} className="space-y-1">
                            <div className="px-4 py-2 text-xs font-semibold text-gray-400 uppercase tracking-wider">
                                {section.title}
                            </div>
                            {section.items.map((item) => {
                                const Icon = item.icon;
                                const active = isActive(item.href);

                                return (
                                    <Link
                                        key={item.href}
                                        href={item.href}
                                        onClick={() => onMobileOpenChange?.(false)}
                                        className={`flex items-center gap-3 px-4 py-3 rounded-lg transition ${active
                                            ? 'bg-blue-600 text-white'
                                            : 'text-gray-300 hover:bg-gray-800'
                                            }`}
                                    >
                                        <Icon size={20} />
                                        <span>{item.label}</span>
                                    </Link>
                                );
                            })}
                        </div>
                    ))}
                </nav>
            </SheetContent>
        </Sheet>
        </>
    );
}
