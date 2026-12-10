import {
  AlertOctagon,
  ClipboardList,
  Database,
  FileBarChart2,
  LayoutDashboard,
  PackageCheck,
  PlayCircle,
  ShieldCheck,
  type LucideIcon,
} from 'lucide-react';
import type { NavItem } from '@/types';

export interface ProductionNavConfig extends NavItem {
  icon: LucideIcon;
  shortLabel: string;
  children?: Array<{
    id: string;
    label: string;
    path: string;
  }>;
}

export const PRODUCTION_NAV_ITEMS: ProductionNavConfig[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    shortLabel: 'Dashboard',
    path: '/',
    description: 'Overview of manufacturing orders, execution, quality, and issues.',
    requiredPermission: 'dashboard:view',
    icon: LayoutDashboard,
  },
  {
    id: 'production-orders',
    label: 'Production Orders',
    shortLabel: 'Orders',
    path: '/orders',
    description: 'Manage released and temporary manual production orders.',
    requiredPermission: 'orders:view',
    icon: ClipboardList,
  },
  {
    id: 'production-execution',
    label: 'Production Execution',
    shortLabel: 'Execution',
    path: '/execution',
    description: 'Start, pause, resume, complete operations, and record output.',
    requiredPermission: 'execution:view',
    icon: PlayCircle,
  },
  {
    id: 'quality-rework',
    label: 'Quality & Rework',
    shortLabel: 'Quality',
    path: '/quality',
    description: 'Record inspections, accepted/rejected quantities, defects, and rework.',
    requiredPermission: 'quality:view',
    icon: ShieldCheck,
  },
  {
    id: 'production-issues',
    label: 'Production Issues',
    shortLabel: 'Issues',
    path: '/issues',
    description: 'Track shop floor delays, downtime reasons, and issue resolution.',
    requiredPermission: 'issues:view',
    icon: AlertOctagon,
  },
  {
    id: 'finished-goods-handover',
    label: 'Finished Goods Handover',
    shortLabel: 'Handover',
    path: '/handover',
    description: 'Submit accepted finished goods for SCM warehouse receipt.',
    requiredPermission: 'handover:view',
    icon: PackageCheck,
  },
  {
    id: 'production-masters',
    label: 'Production Masters',
    shortLabel: 'Masters',
    path: '/masters',
    description: 'Configure Production-owned operations, routings, work centres, and codes.',
    requiredPermission: 'masters:view',
    icon: Database,
    children: [
      { id: 'operations', label: 'Operation Master', path: '/masters/operations' },
      { id: 'routings', label: 'Routing / Process Master', path: '/masters/routings' },
      { id: 'work-centres', label: 'Work Centre Master', path: '/masters/work-centres' },
      { id: 'quality-params', label: 'Quality Parameter Master', path: '/masters/quality-parameters' },
      { id: 'defect-reasons', label: 'Defect / Rejection Reasons', path: '/masters/defect-reasons' },
      { id: 'downtime-reasons', label: 'Status & Downtime Reasons', path: '/masters/downtime-reasons' },
    ],
  },
  {
    id: 'reports',
    label: 'Reports',
    shortLabel: 'Reports',
    path: '/reports',
    description: 'Operational production, quality, rework, and downtime reports.',
    requiredPermission: 'reports:view',
    icon: FileBarChart2,
  },
];
