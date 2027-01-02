import type { AuthUser } from '@hospital/shared';

const TAB_ROUTES: Array<{ perm: AuthUser['permissions'][number]; path: string }> = [
  { perm: 'dashboard', path: '/home' },
  { perm: 'opd_new', path: '/opd/new' },
  { perm: 'ipd', path: '/ipd' },
  { perm: 'opd_list', path: '/opd/list' },
  { perm: 'ipd_list', path: '/ipd/list' },
  { perm: 'opd_search', path: '/opd/search' },
  { perm: 'report', path: '/report' },
];

export function getDefaultRouteForUser(user: AuthUser | null): string {
  if (!user) return '/login';
  if (user.role === 'admin') return '/home';
  const perms = user.permissions ?? [];
  for (const item of TAB_ROUTES) {
    if (perms.includes(item.perm)) return item.path;
  }
  return '/home';
}
