export interface Member {
  id: string;
  full_name: string;
  gender: 'Male' | 'Female';
  date_of_birth: string | null;
  father_id: string | null;
  mother_id: string | null;
  spouse_id: string | null;
  notes: string;
  photo_url: string;
  is_root: boolean;
  created_at: string;
  updated_at: string;
  father?: Member | null;
  mother?: Member | null;
  spouse?: Member | null;
  children?: Member[];
}

export interface TreeNode {
  id: string;
  full_name: string;
  gender: 'Male' | 'Female';
  date_of_birth: string | null;
  photo_url: string;
  is_root: boolean;
  father_id: string | null;
  mother_id: string | null;
  spouse_id: string | null;
  spouse_name?: string | null;
  spouse_gender?: 'Male' | 'Female' | null;
  spouse_photo_url?: string | null;
  children: TreeNode[];
  collapsed?: boolean;
}

export interface TreeCache {
  id: string;
  tree_data: TreeNode[];
  generated_at: string;
}

export interface DashboardStats {
  totalMembers: number;
  totalGenerations: number;
  rootAncestors: number;
}
