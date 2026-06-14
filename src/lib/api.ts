import { supabase } from './supabase';
import type { Member, TreeCache, DashboardStats } from '../types';

export async function getMembers(): Promise<Member[]> {
  const { data, error } = await supabase
    .from('members')
    .select('*, father:members!father_id(id, full_name), mother:members!mother_id(id, full_name), spouse:members!spouse_id(id, full_name, gender, photo_url)')
    .order('created_at', { ascending: true });
  if (error) throw error;
  return data as Member[];
}

export async function getMemberById(id: string): Promise<Member> {
  const { data, error } = await supabase
    .from('members')
    .select('*, father:members!father_id(id, full_name), mother:members!mother_id(id, full_name), spouse:members!spouse_id(id, full_name, gender, photo_url)')
    .eq('id', id)
    .single();
  if (error) throw error;
  return data as Member;
}

export async function getChildrenOf(parentId: string): Promise<Member[]> {
  const { data, error } = await supabase
    .from('members')
    .select('*')
    .or(`father_id.eq.${parentId},mother_id.eq.${parentId}`);
  if (error) throw error;
  return data as Member[];
}

export async function addMember(member: {
  full_name: string;
  gender: 'Male' | 'Female';
  date_of_birth: string | null;
  father_id: string | null;
  mother_id: string | null;
  spouse_id: string | null;
  notes: string;
  photo_url: string;
}): Promise<Member> {
  const { data, error } = await supabase
    .from('members')
    .insert(member)
    .select()
    .single();
  if (error) throw error;
  return data as Member;
}

export async function updateMember(id: string, updates: Partial<Member>): Promise<Member> {
  const { data, error } = await supabase
    .from('members')
    .update(updates)
    .eq('id', id)
    .select()
    .single();
  if (error) throw error;
  return data as Member;
}

export async function deleteMember(id: string): Promise<void> {
  const { error } = await supabase
    .from('members')
    .delete()
    .eq('id', id);
  if (error) throw error;
}

export async function getTreeCache(): Promise<TreeCache | null> {
  const { data, error } = await supabase
    .from('tree_cache')
    .select('*')
    .order('generated_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data as TreeCache | null;
}

export async function saveTreeCache(treeData: unknown): Promise<void> {
  await supabase.from('tree_cache').delete().neq('id', '00000000-0000-0000-0000-000000000000');
  const { error } = await supabase
    .from('tree_cache')
    .insert({ tree_data: treeData });
  if (error) throw error;
}

export async function getDashboardStats(): Promise<DashboardStats> {
  const { count: totalMembers } = await supabase
    .from('members')
    .select('*', { count: 'exact', head: true });

  const { data: members } = await supabase
    .from('members')
    .select('id, father_id, mother_id, is_root');

  let maxDepth = 0;
  if (members && members.length > 0) {
    type MemberRow = { id: string; father_id: string | null; mother_id: string | null; is_root: boolean };
    const rows = members as MemberRow[];
    const memberMap = new Map<string, number>();

    const getDepth = (id: string, visited: Set<string> = new Set()): number => {
      if (visited.has(id)) return 0;
      visited.add(id);
      if (memberMap.has(id)) return memberMap.get(id)!;

      const member = rows.find(r => r.id === id);
      if (!member) return 0;

      let depth = 1;
      if (member.is_root) {
        depth = 1;
      } else {
        const parentDepths: number[] = [];
        if (member.father_id) parentDepths.push(getDepth(member.father_id, new Set(visited)));
        if (member.mother_id) parentDepths.push(getDepth(member.mother_id, new Set(visited)));
        if (parentDepths.length > 0) depth = Math.max(...parentDepths) + 1;
      }

      memberMap.set(id, depth);
      return depth;
    };

    for (const row of rows) {
      const d = getDepth(row.id, new Set());
      if (d > maxDepth) maxDepth = d;
    }
  }

  const rootCount = members?.filter((r: any) => r.is_root).length ?? 0;

  return {
    totalMembers: totalMembers ?? 0,
    totalGenerations: maxDepth || 1,
    rootAncestors: rootCount,
  };
}

export function buildTree(members: Member[]): any[] {
  const roots = members.filter(m => m.is_root);
  const childrenMap = new Map<string, Member[]>();
  const memberMap = new Map(members.map(m => [m.id, m]));

  for (const m of members) {
    if (m.father_id) {
      const list = childrenMap.get(m.father_id) || [];
      if (!list.find(c => c.id === m.id)) list.push(m);
      childrenMap.set(m.father_id, list);
    }
    if (m.mother_id) {
      const list = childrenMap.get(m.mother_id) || [];
      if (!list.find(c => c.id === m.id)) list.push(m);
      childrenMap.set(m.mother_id, list);
    }
  }

  const visited = new Set<string>();

  function buildNode(member: Member): any {
    if (visited.has(member.id)) return null;
    visited.add(member.id);

    const children = childrenMap.get(member.id) || [];
    const uniqueChildren = children.filter(
      (c, i, arr) => arr.findIndex(x => x.id === c.id) === i
    );

    const spouse = member.spouse_id ? memberMap.get(member.spouse_id) : null;

    return {
      id: member.id,
      full_name: member.full_name,
      gender: member.gender,
      date_of_birth: member.date_of_birth,
      photo_url: member.photo_url,
      is_root: member.is_root,
      father_id: member.father_id,
      mother_id: member.mother_id,
      spouse_id: member.spouse_id,
      spouse_name: spouse?.full_name ?? null,
      spouse_gender: spouse?.gender ?? null,
      spouse_photo_url: spouse?.photo_url ?? null,
      children: uniqueChildren.map(c => buildNode(c)).filter(Boolean),
    };
  }

  // Members with no parents and not already visited are treated as roots
  // This includes is_root members AND spouse-linked members with no parents
  const spouseRoots = members.filter(m =>
    !m.is_root && !m.father_id && !m.mother_id && m.spouse_id
  );

  // For roots, only start from the first root (the male) to avoid duplicating the couple
  const startRoots = roots.length >= 2 && roots[0].spouse_id === roots[1].id
    ? [roots[0]]
    : roots;

  const tree = startRoots.map(r => buildNode(r)).filter(Boolean);

  // Add spouse-only roots that aren't reachable from the main tree
  for (const sr of spouseRoots) {
    if (!visited.has(sr.id)) {
      const spouse = sr.spouse_id ? memberMap.get(sr.spouse_id) : null;
      // Only add if the spouse hasn't been visited either (neither is in the tree)
      if (spouse && !visited.has(spouse.id)) {
        // Add the male of the couple as the tree root
        const male = sr.gender === 'Male' ? sr : spouse;
        const node = buildNode(male);
        if (node) tree.push(node);
      }
    }
  }

  // Also add any members with no parents and no spouse who aren't in the tree
  const orphanRoots = members.filter(m =>
    !m.is_root && !m.father_id && !m.mother_id && !m.spouse_id && !visited.has(m.id)
  );
  for (const or of orphanRoots) {
    const node = buildNode(or);
    if (node) tree.push(node);
  }

  return tree;
}
