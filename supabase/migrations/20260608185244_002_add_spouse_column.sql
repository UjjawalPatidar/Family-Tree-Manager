-- Add spouse relationship (mutual reference)
ALTER TABLE members ADD COLUMN spouse_id UUID REFERENCES members(id);

-- Create index for spouse lookups
CREATE INDEX idx_members_spouse ON members(spouse_id);

-- Link the two root ancestors as spouses
UPDATE members SET spouse_id = 'a0000000-0000-0000-0000-000000000002' WHERE id = 'a0000000-0000-0000-0000-000000000001';
UPDATE members SET spouse_id = 'a0000000-0000-0000-0000-000000000001' WHERE id = 'a0000000-0000-0000-0000-000000000002';
