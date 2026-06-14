import { useQuery } from '@tanstack/react-query';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { getMemberById, getChildrenOf } from '../lib/api';
import type { Member } from '../types';
import {
  ArrowLeft,
  Edit,
  Trash2,
  Calendar,
  Crown,
  FileText,
  Heart,
  Users as UsersIcon,
} from 'lucide-react';

export default function MemberDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const { data: member, isLoading } = useQuery<Member>({
    queryKey: ['member', id],
    queryFn: () => getMemberById(id!),
    enabled: !!id,
  });

  const { data: children } = useQuery<Member[]>({
    queryKey: ['children', id],
    queryFn: () => getChildrenOf(id!),
    enabled: !!id,
  });

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin w-8 h-8 border-2 border-slate-300 border-t-slate-900 rounded-full" />
      </div>
    );
  }

  if (!member) {
    return (
      <div className="text-center py-12">
        <p className="text-slate-500">Member not found</p>
      </div>
    );
  }

  const spouseLabel = member.gender === 'Male' ? 'Wife' : 'Husband';

  return (
    <div className="max-w-3xl mx-auto">
      <div className="mb-6">
        <button
          onClick={() => navigate('/members')}
          className="flex items-center gap-2 text-sm text-slate-500 hover:text-slate-700 mb-4 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Members
        </button>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="bg-slate-50 border-b border-slate-200 px-6 py-5 flex items-center justify-between">
          <div className="flex items-center gap-4">
            {member.photo_url ? (
              <img
                src={member.photo_url}
                alt={member.full_name}
                className="w-14 h-14 rounded-full object-cover border-2 border-white shadow-sm"
              />
            ) : (
              <div className={`w-14 h-14 rounded-full flex items-center justify-center text-xl font-bold ${
                member.gender === 'Male' ? 'bg-blue-100 text-blue-700' : 'bg-pink-100 text-pink-700'
              }`}>
                {member.full_name.charAt(0)}
              </div>
            )}
            <div>
              <h1 className="text-xl font-bold text-slate-900">{member.full_name}</h1>
              <div className="flex items-center gap-2 mt-0.5">
                <span className={`text-xs font-medium px-2 py-0.5 rounded ${
                  member.gender === 'Male' ? 'bg-blue-100 text-blue-700' : 'bg-pink-100 text-pink-700'
                }`}>
                  {member.gender}
                </span>
                {member.is_root && (
                  <span className="text-xs font-medium bg-amber-100 text-amber-700 px-2 py-0.5 rounded">
                    Root Ancestor
                  </span>
                )}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Link
              to={`/members/${member.id}/edit`}
              className="flex items-center gap-1.5 px-3 py-2 text-sm text-slate-600 hover:bg-slate-100 rounded-lg transition-colors"
            >
              <Edit className="w-4 h-4" />
              <span className="hidden sm:inline">Edit</span>
            </Link>
            {!member.is_root && (
              <Link
                to={`/members/${member.id}/delete`}
                className="flex items-center gap-1.5 px-3 py-2 text-sm text-red-600 hover:bg-red-50 rounded-lg transition-colors"
              >
                <Trash2 className="w-4 h-4" />
                <span className="hidden sm:inline">Delete</span>
              </Link>
            )}
          </div>
        </div>

        <div className="p-6 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 bg-slate-100 rounded-lg flex items-center justify-center shrink-0">
                <Calendar className="w-4 h-4 text-slate-500" />
              </div>
              <div>
                <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">Date of Birth</p>
                <p className="text-sm text-slate-900 mt-0.5">{member.date_of_birth ?? 'Not recorded'}</p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <div className="w-9 h-9 bg-rose-50 rounded-lg flex items-center justify-center shrink-0">
                <Heart className="w-4 h-4 text-rose-500" />
              </div>
              <div>
                <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">{spouseLabel}</p>
                <p className="text-sm text-slate-900 mt-0.5">
                  {(member as any).spouse?.full_name ?? 'Not recorded'}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <div className="w-9 h-9 bg-blue-50 rounded-lg flex items-center justify-center shrink-0">
                <Crown className="w-4 h-4 text-blue-500" />
              </div>
              <div>
                <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">Father</p>
                <p className="text-sm text-slate-900 mt-0.5">
                  {(member as any).father?.full_name ?? 'Not recorded'}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <div className="w-9 h-9 bg-pink-50 rounded-lg flex items-center justify-center shrink-0">
                <Crown className="w-4 h-4 text-pink-500" />
              </div>
              <div>
                <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">Mother</p>
                <p className="text-sm text-slate-900 mt-0.5">
                  {(member as any).mother?.full_name ?? 'Not recorded'}
                </p>
              </div>
            </div>
          </div>

          {member.notes && (
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 bg-slate-100 rounded-lg flex items-center justify-center shrink-0">
                <FileText className="w-4 h-4 text-slate-500" />
              </div>
              <div>
                <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">Notes</p>
                <p className="text-sm text-slate-900 mt-0.5">{member.notes}</p>
              </div>
            </div>
          )}

          {children && children.length > 0 && (
            <div>
              <div className="flex items-center gap-2 mb-3">
                <UsersIcon className="w-4 h-4 text-slate-500" />
                <p className="text-xs font-medium text-slate-500 uppercase tracking-wider">Children ({children.length})</p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {children.map((child) => (
                  <Link
                    key={child.id}
                    to={`/members/${child.id}`}
                    className="flex items-center gap-3 p-3 bg-slate-50 rounded-lg hover:bg-slate-100 transition-colors"
                  >
                    <div className={`w-8 h-8 rounded-full flex items-center justify-center text-xs font-bold ${
                      child.gender === 'Male' ? 'bg-blue-100 text-blue-700' : 'bg-pink-100 text-pink-700'
                    }`}>
                      {child.full_name.charAt(0)}
                    </div>
                    <div>
                      <p className="text-sm font-medium text-slate-900">{child.full_name}</p>
                      <p className="text-xs text-slate-500">{child.gender}{child.date_of_birth ? ` · ${child.date_of_birth}` : ''}</p>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
