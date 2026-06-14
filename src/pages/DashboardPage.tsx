import { useQuery } from '@tanstack/react-query';
import { Users, GitBranch, Crown, TrendingUp } from 'lucide-react';
import { getDashboardStats } from '../lib/api';
import type { DashboardStats } from '../types';

export default function DashboardPage() {
  const { data: stats, isLoading } = useQuery<DashboardStats>({
    queryKey: ['dashboard-stats'],
    queryFn: getDashboardStats,
  });

  const cards = [
    {
      label: 'Total Members',
      value: stats?.totalMembers ?? 0,
      icon: Users,
      color: 'bg-blue-50 text-blue-600',
      iconBg: 'bg-blue-100',
    },
    {
      label: 'Generations',
      value: stats?.totalGenerations ?? 0,
      icon: TrendingUp,
      color: 'bg-emerald-50 text-emerald-600',
      iconBg: 'bg-emerald-100',
    },
    {
      label: 'Root Ancestors',
      value: stats?.rootAncestors ?? 0,
      icon: Crown,
      color: 'bg-amber-50 text-amber-600',
      iconBg: 'bg-amber-100',
    },
    {
      label: 'Family Lines',
      value: stats?.totalGenerations ? Math.min(stats.totalGenerations, stats.totalMembers ?? 0) : 0,
      icon: GitBranch,
      color: 'bg-violet-50 text-violet-600',
      iconBg: 'bg-violet-100',
    },
  ];

  return (
    <div>
      <div className="mb-8">
        <h1 className="text-2xl font-bold text-slate-900">Dashboard</h1>
        <p className="text-slate-500 mt-1">Overview of your family tree</p>
      </div>

      {isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="bg-white rounded-xl border border-slate-200 p-6 animate-pulse">
              <div className="h-4 bg-slate-200 rounded w-24 mb-3" />
              <div className="h-8 bg-slate-200 rounded w-16" />
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          {cards.map((card) => (
            <div
              key={card.label}
              className="bg-white rounded-xl border border-slate-200 p-6 hover:shadow-md transition-shadow"
            >
              <div className="flex items-center justify-between mb-4">
                <span className="text-sm font-medium text-slate-500">{card.label}</span>
                <div className={`w-9 h-9 rounded-lg ${card.iconBg} flex items-center justify-center`}>
                  <card.icon className={`w-4.5 h-4.5 ${card.color.split(' ')[1]}`} />
                </div>
              </div>
              <p className="text-3xl font-bold text-slate-900">{card.value}</p>
            </div>
          ))}
        </div>
      )}

      <div className="mt-8 bg-white rounded-xl border border-slate-200 p-6 hidden">
        <h2 className="text-lg font-semibold text-slate-900 mb-4">Quick Actions</h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <a
            href="/members/add"
            className="flex items-center gap-3 p-4 bg-slate-50 rounded-lg hover:bg-slate-100 transition-colors group"
          >
            <div className="w-10 h-10 bg-slate-900 rounded-lg flex items-center justify-center group-hover:scale-105 transition-transform">
              <Users className="w-5 h-5 text-white" />
            </div>
            <div>
              <p className="text-sm font-medium text-slate-900">Add Member</p>
              <p className="text-xs text-slate-500">Add a new family member</p>
            </div>
          </a>
          <a
            href="/family-tree"
            className="flex items-center gap-3 p-4 bg-slate-50 rounded-lg hover:bg-slate-100 transition-colors group"
          >
            <div className="w-10 h-10 bg-slate-900 rounded-lg flex items-center justify-center group-hover:scale-105 transition-transform">
              <GitBranch className="w-5 h-5 text-white" />
            </div>
            <div>
              <p className="text-sm font-medium text-slate-900">View Tree</p>
              <p className="text-xs text-slate-500">Explore the family tree</p>
            </div>
          </a>
          <a
            href="/members"
            className="flex items-center gap-3 p-4 bg-slate-50 rounded-lg hover:bg-slate-100 transition-colors group"
          >
            <div className="w-10 h-10 bg-slate-900 rounded-lg flex items-center justify-center group-hover:scale-105 transition-transform">
              <Crown className="w-5 h-5 text-white" />
            </div>
            <div>
              <p className="text-sm font-medium text-slate-900">Manage Members</p>
              <p className="text-xs text-slate-500">View and edit members</p>
            </div>
          </a>
        </div>
      </div>
    </div>
  );
}
