-- Run this query in your Supabase SQL Editor to reset database and add mock data!

-- Step 1: Drop existing tables
DROP TABLE IF EXISTS user_scores CASCADE;
DROP TABLE IF EXISTS notifications CASCADE;
DROP TABLE IF EXISTS task_attachments CASCADE;
DROP TABLE IF EXISTS task_comments CASCADE;
DROP TABLE IF EXISTS task_assignees CASCADE;
DROP TABLE IF EXISTS tasks CASCADE;
DROP TABLE IF EXISTS departments CASCADE;
DROP TABLE IF EXISTS team_members CASCADE;
DROP TABLE IF EXISTS teams CASCADE;
DROP TABLE IF EXISTS users CASCADE;

-- Step 2: Create users
CREATE TABLE users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT UNIQUE NOT NULL,
  password TEXT,
  full_name TEXT,
  phone TEXT,
  work_role TEXT,
  department TEXT,
  avatar_url TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- Step 3: Create teams
CREATE TABLE teams (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  owner_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Step 4: Create team_members
CREATE TABLE team_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id UUID NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT DEFAULT 'member' CHECK (role IN ('owner', 'manager', 'member')),
  join_date TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(team_id, user_id)
);

-- Step 5: Create departments
CREATE TABLE departments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id UUID NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  name TEXT NOT NULL CHECK (name IN ('Marketing', 'Orders', 'Development', 'Wholesale', 'SEO', 'Sales')),
  created_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(team_id, name)
);

-- Step 6: Create tasks
CREATE TABLE tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  description TEXT,
  assigned_by UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  assigned_to UUID REFERENCES users(id) ON DELETE SET NULL,
  department_id UUID REFERENCES departments(id) ON DELETE SET NULL,
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'in_progress', 'completed', 'partially_completed')),
  progress_percentage INTEGER DEFAULT 0 CHECK (progress_percentage >= 0 AND progress_percentage <= 100),
  due_date TIMESTAMPTZ,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  time_spent INTEGER DEFAULT 0
);

-- Step 7: Create task_assignees
CREATE TABLE task_assignees (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id UUID NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  assigned_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(task_id, user_id)
);

-- Step 8: Create task_comments
CREATE TABLE task_comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id UUID NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  comment TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Step 9: Create task_attachments
CREATE TABLE task_attachments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  task_id UUID NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  file_type TEXT NOT NULL CHECK (file_type IN ('image', 'audio')),
  file_url TEXT NOT NULL,
  file_name TEXT NOT NULL,
  file_size INTEGER,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Step 10: Create notifications
CREATE TABLE notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  task_id UUID REFERENCES tasks(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('task_assigned', 'task_completed', 'comment_added', 'task_updated')),
  message TEXT NOT NULL,
  is_read BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Step 11: Create user_scores
CREATE TABLE user_scores (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  team_id UUID NOT NULL REFERENCES teams(id) ON DELETE CASCADE,
  tasks_completed INTEGER DEFAULT 0,
  tasks_assigned INTEGER DEFAULT 0,
  avg_completion_time INTEGER DEFAULT 0,
  total_time_spent INTEGER DEFAULT 0,
  score INTEGER DEFAULT 0,
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id, team_id)
);

-- Indexes
CREATE INDEX idx_teams_owner ON teams(owner_id);
CREATE INDEX idx_team_members_team ON team_members(team_id);
CREATE INDEX idx_team_members_user ON team_members(user_id);
CREATE INDEX idx_tasks_assigned_by ON tasks(assigned_by);
CREATE INDEX idx_task_assignees_task ON task_assignees(task_id);
CREATE INDEX idx_task_assignees_user ON task_assignees(user_id);
CREATE INDEX idx_notifications_user ON notifications(user_id);

-- Enable RLS
ALTER TABLE users ENABLE ROW LEVEL SECURITY;
ALTER TABLE teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE team_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE departments ENABLE ROW LEVEL SECURITY;
ALTER TABLE tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE task_assignees ENABLE ROW LEVEL SECURITY;
ALTER TABLE task_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE task_attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE user_scores ENABLE ROW LEVEL SECURITY;

-- RLS Policies - Allow public access for simple auth
CREATE POLICY "users_select" ON users FOR SELECT USING (true);
CREATE POLICY "users_insert" ON users FOR INSERT WITH CHECK (true);
CREATE POLICY "users_update" ON users FOR UPDATE USING (true);

CREATE POLICY "teams_select" ON teams FOR SELECT USING (true);
CREATE POLICY "teams_insert" ON teams FOR INSERT WITH CHECK (true);
CREATE POLICY "teams_update" ON teams FOR UPDATE USING (true);

CREATE POLICY "team_members_select" ON team_members FOR SELECT USING (true);
CREATE POLICY "team_members_insert" ON team_members FOR INSERT WITH CHECK (true);

CREATE POLICY "departments_select" ON departments FOR SELECT USING (true);
CREATE POLICY "departments_insert" ON departments FOR INSERT WITH CHECK (true);

CREATE POLICY "tasks_select" ON tasks FOR SELECT USING (true);
CREATE POLICY "tasks_insert" ON tasks FOR INSERT WITH CHECK (true);
CREATE POLICY "tasks_update" ON tasks FOR UPDATE USING (true);

CREATE POLICY "task_assignees_select" ON task_assignees FOR SELECT USING (true);
CREATE POLICY "task_assignees_insert" ON task_assignees FOR INSERT WITH CHECK (true);

CREATE POLICY "task_comments_select" ON task_comments FOR SELECT USING (true);
CREATE POLICY "task_comments_insert" ON task_comments FOR INSERT WITH CHECK (true);

CREATE POLICY "task_attachments_select" ON task_attachments FOR SELECT USING (true);
CREATE POLICY "task_attachments_insert" ON task_attachments FOR INSERT WITH CHECK (true);

CREATE POLICY "notifications_select" ON notifications FOR SELECT USING (true);
CREATE POLICY "notifications_insert" ON notifications FOR INSERT WITH CHECK (true);
CREATE POLICY "notifications_update" ON notifications FOR UPDATE USING (true);

CREATE POLICY "user_scores_select" ON user_scores FOR SELECT USING (true);
CREATE POLICY "user_scores_insert" ON user_scores FOR INSERT WITH CHECK (true);
CREATE POLICY "user_scores_update" ON user_scores FOR UPDATE USING (true);


-- ==========================================
-- INSERT MOCK DATA
-- ==========================================

-- 1. Insert Users (Password: password123)
-- Using hardcoded UUIDs so they link correctly in subsequent inserts
INSERT INTO users (id, email, password, full_name, phone, work_role, department) VALUES
('a1111111-1111-1111-1111-111111111111', 'alice@mock.com', 'password123', 'Alice Marketing', '9876543210', 'Manager', 'Marketing'),
('b2222222-2222-2222-2222-222222222222', 'bob@mock.com', 'password123', 'Bob Developer', '9876543211', 'Senior Dev', 'Development'),
('c3333333-3333-3333-3333-333333333333', 'charlie@mock.com', 'password123', 'Charlie Sales', '9876543212', 'Representative', 'Sales'),
('d4444444-4444-4444-4444-444444444444', 'diana@mock.com', 'password123', 'Diana Orders', '9876543213', 'Support Specialist', 'Orders');

-- 2. Insert Teams
INSERT INTO teams (id, name, owner_id) VALUES
('e5555555-5555-5555-5555-555555555555', 'ShopWave Growth Team', 'a1111111-1111-1111-1111-111111111111'),
('f6666666-6666-6666-6666-666666666666', 'Core Product Development', 'b2222222-2222-2222-2222-222222222222');

-- 3. Insert Team Members
INSERT INTO team_members (team_id, user_id, role) VALUES
('e5555555-5555-5555-5555-555555555555', 'a1111111-1111-1111-1111-111111111111', 'owner'),
('e5555555-5555-5555-5555-555555555555', 'c3333333-3333-3333-3333-333333333333', 'member'),
('e5555555-5555-5555-5555-555555555555', 'b2222222-2222-2222-2222-222222222222', 'member'),
('f6666666-6666-6666-6666-666666666666', 'b2222222-2222-2222-2222-222222222222', 'owner'),
('f6666666-6666-6666-6666-666666666666', 'd4444444-4444-4444-4444-444444444444', 'member'),
('f6666666-6666-6666-6666-666666666666', 'a1111111-1111-1111-1111-111111111111', 'member');

-- 4. Insert Departments
INSERT INTO departments (team_id, name) VALUES
('e5555555-5555-5555-5555-555555555555', 'Marketing'),
('e5555555-5555-5555-5555-555555555555', 'Sales'),
('e5555555-5555-5555-5555-555555555555', 'Development'),
('e5555555-5555-5555-5555-555555555555', 'Orders'),
('e5555555-5555-5555-5555-555555555555', 'Wholesale'),
('e5555555-5555-5555-5555-555555555555', 'SEO'),
('f6666666-6666-6666-6666-666666666666', 'Development'),
('f6666666-6666-6666-6666-666666666666', 'Marketing'),
('f6666666-6666-6666-6666-666666666666', 'Sales'),
('f6666666-6666-6666-6666-666666666666', 'Orders'),
('f6666666-6666-6666-6666-666666666666', 'Wholesale'),
('f6666666-6666-6666-6666-666666666666', 'SEO');

-- 5. Get Department IDs for reference in tasks
-- Since we need IDs from departments, we'll fetch them using subqueries during Task insertions.

-- 6. Insert Tasks
INSERT INTO tasks (id, title, description, assigned_by, status, progress_percentage, due_date, department_id) VALUES
(
  '90000000-0000-0000-0000-000000000001',
  'Design new ShopWave Landing Page',
  'Create a vibrant and dynamic layout using vanilla CSS. Make sure it looks premium and professional.',
  'a1111111-1111-1111-1111-111111111111',
  'in_progress',
  40,
  NOW() + INTERVAL '2 days',
  (SELECT id FROM departments WHERE team_id = 'e5555555-5555-5555-5555-555555555555' AND name = 'Marketing')
),
(
  '90000000-0000-0000-0000-000000000002',
  'Integrate Stripe payment system',
  'Fix payment gateway callback bugs and ensure orders register smoothly in Supabase database.',
  'b2222222-2222-2222-2222-222222222222',
  'pending',
  0,
  NOW() + INTERVAL '1 day',
  (SELECT id FROM departments WHERE team_id = 'f6666666-6666-6666-6666-666666666666' AND name = 'Development')
),
(
  '90000000-0000-0000-0000-000000000003',
  'Promotional campaign execution',
  'Post on major media channels and follow up with wholesale client leads.',
  'a1111111-1111-1111-1111-111111111111',
  'completed',
  100,
  NOW() - INTERVAL '1 day',
  (SELECT id FROM departments WHERE team_id = 'e5555555-5555-5555-5555-555555555555' AND name = 'Sales')
);

-- 7. Insert Task Assignees
INSERT INTO task_assignees (task_id, user_id) VALUES
('90000000-0000-0000-0000-000000000001', 'b2222222-2222-2222-2222-222222222222'), -- Assign Landing page to Bob
('90000000-0000-0000-0000-000000000001', 'c3333333-3333-3333-3333-333333333333'), -- Assign Landing page to Charlie
('90000000-0000-0000-0000-000000000002', 'a1111111-1111-1111-1111-111111111111'), -- Assign Stripe to Alice
('90000000-0000-0000-0000-000000000003', 'c3333333-3333-3333-3333-333333333333'); -- Assign campaign to Charlie

-- 8. Insert Task Comments
INSERT INTO task_comments (task_id, user_id, comment) VALUES
('90000000-0000-0000-0000-000000000001', 'b2222222-2222-2222-2222-222222222222', 'Design assets are ready. Let me know if I should code them.'),
('90000000-0000-0000-0000-000000000001', 'a1111111-1111-1111-1111-111111111111', 'Excellent job! Yes, please start developing.');

-- 9. Insert Notifications
INSERT INTO notifications (user_id, task_id, type, message) VALUES
('b2222222-2222-2222-2222-222222222222', '90000000-0000-0000-0000-000000000001', 'task_assigned', '📋 Alice Marketing assigned: "Design new ShopWave Landing Page"'),
('a1111111-1111-1111-1111-111111111111', '90000000-0000-0000-0000-000000000002', 'task_assigned', '📋 Bob Developer assigned: "Integrate Stripe payment system"');
