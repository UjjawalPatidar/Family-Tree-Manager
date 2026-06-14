import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { addMember, updateMember, getMembers } from '../lib/api';
import type { Member } from '../types';
import { ArrowLeft, Check, AlertCircle } from 'lucide-react';

const schema = z.object({
  full_name: z.string().min(1, 'Name is required'),
  gender: z.enum(['Male', 'Female']),
  date_of_birth: z.string().nullable(),
  father_id: z.string().nullable(),
  mother_id: z.string().nullable(),
  spouse_id: z.string().nullable(),
  notes: z.string(),
  photo_url: z.string(),
});

type FormData = z.infer<typeof schema>;

export default function AddMemberPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [error, setError] = useState('');

  const { data: members } = useQuery<Member[]>({
    queryKey: ['members'],
    queryFn: getMembers,
  });

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm<FormData>({
    resolver: zodResolver(schema),
    defaultValues: { gender: 'Male', notes: '', photo_url: '', father_id: null, mother_id: null, spouse_id: null, date_of_birth: null },
  });

  const selectedGender = watch('gender');

  const mutation = useMutation({
    mutationFn: async (data: FormData) => {
      const newMember = await addMember({
        ...data,
        date_of_birth: data.date_of_birth || null,
        spouse_id: data.spouse_id || null,
      });
      if (data.spouse_id) {
        await updateMember(data.spouse_id, { spouse_id: newMember.id } as any);
      }
      return newMember;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['members'] });
      queryClient.invalidateQueries({ queryKey: ['tree-cache'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-stats'] });
      navigate('/members');
    },
    onError: (err: Error) => setError(err.message),
  });

  const males = members?.filter((m) => m.gender === 'Male') ?? [];
  const females = members?.filter((m) => m.gender === 'Female') ?? [];
  const spouseOptions = selectedGender === 'Male' ? females : males;
  const spouseLabel = selectedGender === 'Male' ? 'Wife' : 'Husband';

  const spouseId = watch('spouse_id');
  const hasSpouse = !!spouseId;

  const onSubmit = (data: FormData) => {
    setError('');
    if (!hasSpouse && (!data.father_id || !data.mother_id)) {
      setError('Either select a spouse or both father and mother must be selected.');
      return;
    }
    // Check for duplicate: same name + same parents
    const duplicate = members?.find(m =>
      m.full_name.toLowerCase() === data.full_name.toLowerCase() &&
      m.father_id === (data.father_id || null) &&
      m.mother_id === (data.mother_id || null)
    );
    if (duplicate) {
      setError(`A member named "${data.full_name}" with the same parents already exists.`);
      return;
    }
    mutation.mutate(data);
  };

  return (
    <div className="max-w-2xl mx-auto">
      <div className="mb-6">
        <button
          onClick={() => navigate('/members')}
          className="flex items-center gap-2 text-sm text-slate-500 hover:text-slate-700 mb-4 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Members
        </button>
        <h1 className="text-2xl font-bold text-slate-900">Add Family Member</h1>
        <p className="text-slate-500 mt-1">Add a new member to the family tree</p>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 p-6">
        {error && (
          <div className="flex items-center gap-2 p-3 mb-5 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm">
            <AlertCircle className="w-4 h-4 shrink-0" />
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-5">
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">Full Name *</label>
            <input
              {...register('full_name')}
              className="w-full px-4 py-2.5 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-slate-900 focus:border-transparent outline-none"
              placeholder="Enter full name"
            />
            {errors.full_name && <p className="text-red-600 text-xs mt-1">{errors.full_name.message}</p>}
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">Gender *</label>
            <select
              {...register('gender')}
              className="w-full px-4 py-2.5 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-slate-900 focus:border-transparent outline-none bg-white"
            >
              <option value="Male">Male</option>
              <option value="Female">Female</option>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">Date of Birth</label>
            <input
              {...register('date_of_birth')}
              type="date"
              className="w-full px-4 py-2.5 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-slate-900 focus:border-transparent outline-none"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">{spouseLabel}</label>
            <select
              {...register('spouse_id')}
              className="w-full px-4 py-2.5 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-slate-900 focus:border-transparent outline-none bg-white"
            >
              <option value="">Select {spouseLabel.toLowerCase()}</option>
              {spouseOptions.map((m) => (
                <option key={m.id} value={m.id}>{m.full_name}</option>
              ))}
            </select>
            <p className="text-xs text-slate-400 mt-1">If selected, father and mother become optional</p>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">Father {hasSpouse ? '' : '*'}</label>
            <select
              {...register('father_id')}
              className="w-full px-4 py-2.5 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-slate-900 focus:border-transparent outline-none bg-white"
            >
              <option value="">Select father</option>
              {males.map((m) => (
                <option key={m.id} value={m.id}>{m.full_name}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">Mother {hasSpouse ? '' : '*'}</label>
            <select
              {...register('mother_id')}
              className="w-full px-4 py-2.5 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-slate-900 focus:border-transparent outline-none bg-white"
            >
              <option value="">Select mother</option>
              {females.map((m) => (
                <option key={m.id} value={m.id}>{m.full_name}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">Photo URL</label>
            <input
              {...register('photo_url')}
              className="w-full px-4 py-2.5 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-slate-900 focus:border-transparent outline-none"
              placeholder="https://example.com/photo.jpg"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">Notes</label>
            <textarea
              {...register('notes')}
              rows={3}
              className="w-full px-4 py-2.5 border border-slate-300 rounded-lg text-sm focus:ring-2 focus:ring-slate-900 focus:border-transparent outline-none resize-none"
              placeholder="Optional notes about this member"
            />
          </div>

          <div className="flex items-center gap-3 pt-2">
            <button
              type="submit"
              disabled={mutation.isPending}
              className="flex items-center gap-2 px-5 py-2.5 bg-slate-900 text-white text-sm font-medium rounded-lg hover:bg-slate-800 transition-colors disabled:opacity-50"
            >
              <Check className="w-4 h-4" />
              {mutation.isPending ? 'Adding...' : 'Add Member'}
            </button>
            <button
              type="button"
              onClick={() => navigate('/members')}
              className="px-5 py-2.5 text-sm text-slate-600 hover:text-slate-900 transition-colors"
            >
              Cancel
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
