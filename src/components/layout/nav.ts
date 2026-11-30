import {
  Activity,
  BarChart3,
  FileSearch,
  Gavel,
  LayoutDashboard,
  Network,
  ScrollText,
  ShieldCheck,
  type LucideIcon,
} from 'lucide-react';

export interface NavItem {
  to: string;
  label: string;
  description: string;
  icon: LucideIcon;
  end?: boolean;
  badge?: 'pending' | 'risk';
}

export const NAV_SECTIONS: Array<{ label: string; items: NavItem[] }> = [
  {
    label: 'Operations',
    items: [
      {
        to: '/',
        label: 'Command Center',
        description: 'Operational overview and live signal',
        icon: LayoutDashboard,
        end: true,
      },
      {
        to: '/control-room',
        label: 'Control Room',
        description: 'Watch the five agents collaborate',
        icon: Network,
      },
      {
        to: '/cases',
        label: 'Case Studio',
        description: 'Create, inspect and investigate cases',
        icon: FileSearch,
      },
      {
        to: '/approvals',
        label: 'Approval Studio',
        description: 'Human decisions with full evidence',
        icon: Gavel,
        badge: 'pending',
      },
    ],
  },
  {
    label: 'Intelligence',
    items: [
      {
        to: '/analytics',
        label: 'Analytics',
        description: 'Measured vs demonstration metrics',
        icon: BarChart3,
      },
      {
        to: '/audit',
        label: 'Audit Trail',
        description: 'Immutable decision provenance',
        icon: ScrollText,
      },
      {
        to: '/governance',
        label: 'Governance',
        description: 'Roles, privacy and simulation settings',
        icon: ShieldCheck,
      },
    ],
  },
];

export const ALL_NAV_ITEMS = NAV_SECTIONS.flatMap((s) => s.items);

export const PAGE_META: Array<{ match: (path: string) => boolean; title: string; icon: LucideIcon }> = [
  { match: (p) => p === '/', title: 'Command Center', icon: LayoutDashboard },
  { match: (p) => p.startsWith('/control-room'), title: 'Multi-Agent Control Room', icon: Network },
  { match: (p) => p.startsWith('/cases/'), title: 'Case Investigation Studio', icon: Activity },
  { match: (p) => p.startsWith('/cases'), title: 'Case Studio', icon: FileSearch },
  { match: (p) => p.startsWith('/approvals'), title: 'Human Approval Studio', icon: Gavel },
  { match: (p) => p.startsWith('/analytics'), title: 'Operational Analytics', icon: BarChart3 },
  { match: (p) => p.startsWith('/audit'), title: 'Audit Trail', icon: ScrollText },
  { match: (p) => p.startsWith('/governance'), title: 'Governance & Privacy', icon: ShieldCheck },
];
