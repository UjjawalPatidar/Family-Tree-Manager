-- Admin table for authentication
CREATE TABLE admins (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT UNIQUE NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Family members table
CREATE TABLE members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name TEXT NOT NULL,
  gender TEXT NOT NULL CHECK (gender IN ('Male', 'Female')),
  date_of_birth DATE,
  father_id UUID REFERENCES members(id),
  mother_id UUID REFERENCES members(id),
  notes TEXT DEFAULT '',
  photo_url TEXT DEFAULT '',
  is_root BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Tree cache table
CREATE TABLE tree_cache (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tree_data JSONB NOT NULL,
  generated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Indexes for member lookups
CREATE INDEX idx_members_father ON members(father_id);
CREATE INDEX idx_members_mother ON members(mother_id);
CREATE INDEX idx_members_name_lower ON members(lower(full_name));

-- Enable RLS
ALTER TABLE admins ENABLE ROW LEVEL SECURITY;
ALTER TABLE members ENABLE ROW LEVEL SECURITY;
ALTER TABLE tree_cache ENABLE ROW LEVEL SECURITY;

-- Admin policies
CREATE POLICY "select_admins" ON admins FOR SELECT TO authenticated USING (true);
CREATE POLICY "insert_admins" ON admins FOR INSERT TO authenticated WITH CHECK (true);

-- Member policies
CREATE POLICY "select_members" ON members FOR SELECT TO authenticated USING (true);
CREATE POLICY "insert_members" ON members FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "update_members" ON members FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "delete_members" ON members FOR DELETE TO authenticated USING (true);

-- Tree cache policies
CREATE POLICY "select_tree_cache" ON tree_cache FOR SELECT TO authenticated USING (true);
CREATE POLICY "insert_tree_cache" ON tree_cache FOR INSERT TO authenticated WITH CHECK (true);
CREATE POLICY "update_tree_cache" ON tree_cache FOR UPDATE TO authenticated USING (true) WITH CHECK (true);
CREATE POLICY "delete_tree_cache" ON tree_cache FOR DELETE TO authenticated USING (true);

-- Trigger to update updated_at timestamp
CREATE OR REPLACE FUNCTION update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER members_updated_at
  BEFORE UPDATE ON members
  FOR EACH ROW EXECUTE FUNCTION update_updated_at();
