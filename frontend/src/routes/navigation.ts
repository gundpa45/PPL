import {
  AlertOctagon,
  ClipboardList,
  FileBarChart2,
  Home,
  MoreHorizontal,
  PackageCheck,
  Settings,
  ShieldCheck,
  type LucideIcon,
} from 'lucide-react';
import type { ProductionPermission } from '@/constants/permissions';
import type { NavItem } from '@/types';

export interface MoreSubItem {
  id: string;
  label: string;
  path: string;
  description: string;
  requiredPermission: ProductionPermission;
  icon: LucideIcon;
}

export interface ProductionNavConfig extends NavItem {
  icon: LucideIcon;
  shortLabel: string;
  children?: MoreSubItem[];
}

export const PRODUCTION_NAV_ITEMS: ProductionNavConfig[] = [
  {
    id: 'home',
    label: 'Home',
    shortLabel: 'Home',
    path: '/',
    description: 'What do I need to do today? Pending tasks and order overview.',
    requiredPermission: 'dashboard:view',
    icon: Home,
  },
  {
    id: 'my-orders',
    label: 'My Production Orders',
    shortLabel: 'My Orders',
    path: '/orders',
    description: 'View production orders, materials, progress, and update work.',
    requiredPermission: 'orders:view',
    icon: ClipboardList,
  },
  {
    id: 'quality-check',
    label: 'Quality Check',
    shortLabel: 'Quality Check',
    path: '/quality',
    description: 'Check finished units, mark defective items for repair, and check again.',
    requiredPermission: 'quality:view',
    icon: ShieldCheck,
  },
  {
    id: 'send-to-store',
    label: 'Send to Store',
    shortLabel: 'Send to Store',
    path: '/handover',
    description: 'Send accepted good products to Store (SCM) for stock receipt.',
    requiredPermission: 'handover:view',
    icon: PackageCheck,
  },
  {
    id: 'more',
    label: 'More',
    shortLabel: 'More',
    path: '/reports',
    description: 'Reports, Production Settings, and Production Issues History.',
    requiredPermission: 'reports:view',
    icon: MoreHorizontal,
    children: [
      {
        id: 'reports',
        label: 'Reports',
        path: '/reports',
        description: 'Production output, quality, repair, and stoppage reports.',
        requiredPermission: 'reports:view',
        icon: FileBarChart2,
      },
      {
        id: 'settings',
        label: 'Production Settings',
        path: '/masters',
        description: 'Work steps, work areas, quality rules, and reason codes.',
        requiredPermission: 'masters:view',
        icon: Settings,
      },
      {
        id: 'issues-history',
        label: 'Production Issues History',
        path: '/issues',
        description: 'View and resolve reported shop floor problems.',
        requiredPermission: 'issues:view',
        icon: AlertOctagon,
      },
    ],
  },
];
