CREATE TABLE work_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  date DATE NOT NULL,
  hours_worked NUMERIC(4, 2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ DEFAULT NOW(),
  updated_at TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(user_id, date)
);

CREATE INDEX idx_work_logs_user ON work_logs(user_id);

ALTER TABLE work_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY "work_logs_select" ON work_logs FOR SELECT TO authenticated USING (true);
CREATE POLICY "work_logs_insert" ON work_logs FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY "work_logs_update" ON work_logs FOR UPDATE TO authenticated USING (user_id = auth.uid());
