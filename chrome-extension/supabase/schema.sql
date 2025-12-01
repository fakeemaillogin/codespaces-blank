-- Supabase Database Schema for Meeting Brief Pro

-- Enable UUID extension
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- Profiles table
CREATE TABLE profiles (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  email TEXT NOT NULL UNIQUE,
  subscription_plan TEXT DEFAULT 'free', -- free, pro, team
  briefs_used INTEGER DEFAULT 0,
  briefs_reset_date TIMESTAMP DEFAULT NOW(),
  stripe_customer_id TEXT,
  subscription_active BOOLEAN DEFAULT FALSE,
  team_id UUID REFERENCES teams(id),
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- Teams table
CREATE TABLE teams (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT NOT NULL,
  admin_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  stripe_customer_id TEXT,
  max_members INTEGER DEFAULT 10,
  created_at TIMESTAMP DEFAULT NOW(),
  updated_at TIMESTAMP DEFAULT NOW()
);

-- Briefs table
CREATE TABLE briefs (
  id TEXT PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  team_id UUID REFERENCES teams(id),
  title TEXT NOT NULL,
  objectives TEXT[] NOT NULL,
  attendees TEXT[] NOT NULL,
  context TEXT NOT NULL,
  action_items TEXT[] NOT NULL,
  meeting_title TEXT,
  meeting_time TIMESTAMP,
  created_at TIMESTAMP DEFAULT NOW()
);

-- Exports table
CREATE TABLE exports (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  brief_id TEXT NOT NULL REFERENCES briefs(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  platform TEXT NOT NULL, -- slack, notion
  success BOOLEAN DEFAULT TRUE,
  created_at TIMESTAMP DEFAULT NOW()
);

-- Audit logs table
CREATE TABLE audit_logs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  action TEXT NOT NULL, -- upgrade_subscription, export_brief, etc.
  metadata JSONB,
  created_at TIMESTAMP DEFAULT NOW()
);

-- Indexes for performance
CREATE INDEX idx_profiles_email ON profiles(email);
CREATE INDEX idx_profiles_team_id ON profiles(team_id);
CREATE INDEX idx_briefs_user_id ON briefs(user_id);
CREATE INDEX idx_briefs_team_id ON briefs(team_id);
CREATE INDEX idx_briefs_created_at ON briefs(created_at);
CREATE INDEX idx_exports_user_id ON exports(user_id);
CREATE INDEX idx_exports_platform ON exports(platform);
CREATE INDEX idx_audit_logs_user_id ON audit_logs(user_id);

-- Row Level Security (RLS) Policies

-- Enable RLS
ALTER TABLE profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE briefs ENABLE ROW LEVEL SECURITY;
ALTER TABLE exports ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_logs ENABLE ROW LEVEL SECURITY;

-- Profiles: Users can read their own profile
CREATE POLICY "Users can read own profile"
  ON profiles FOR SELECT
  USING (auth.uid()::text = id::text OR TRUE); -- Allow anonymous reads for now

-- Profiles: Users can update their own profile
CREATE POLICY "Users can update own profile"
  ON profiles FOR UPDATE
  USING (auth.uid()::text = id::text);

-- Briefs: Users can read their own briefs
CREATE POLICY "Users can read own briefs"
  ON briefs FOR SELECT
  USING (
    user_id = auth.uid()::uuid 
    OR team_id IN (
      SELECT id FROM teams 
      WHERE admin_id = auth.uid()::uuid 
      OR id IN (
        SELECT team_id FROM profiles WHERE id = auth.uid()::uuid
      )
    )
  );

-- Briefs: Users can insert their own briefs
CREATE POLICY "Users can insert own briefs"
  ON briefs FOR INSERT
  WITH CHECK (user_id = auth.uid()::uuid);

-- Exports: Users can read their own exports
CREATE POLICY "Users can read own exports"
  ON exports FOR SELECT
  USING (user_id = auth.uid()::uuid);

-- Exports: Users can insert their own exports
CREATE POLICY "Users can insert own exports"
  ON exports FOR INSERT
  WITH CHECK (user_id = auth.uid()::uuid);

-- Monthly reset function
CREATE OR REPLACE FUNCTION reset_monthly_briefs()
RETURNS void AS $$
BEGIN
  UPDATE profiles
  SET briefs_used = 0, briefs_reset_date = NOW()
  WHERE briefs_reset_date < NOW() - INTERVAL '30 days'
  AND subscription_plan = 'free';
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Create a scheduled job to run monthly reset (via pg_cron extension if available)
-- SELECT cron.schedule('reset-monthly-briefs', '0 0 * * *', 'SELECT reset_monthly_briefs()');
