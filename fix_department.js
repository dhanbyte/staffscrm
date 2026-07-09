// One-time fix: Run this to make department_id nullable
// After running, delete this file

const { createClient } = require('@supabase/supabase-js');

const supabase = createClient(
  'https://mdbisbsbhsarojkqfhbu.supabase.co',
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1kYmlzYnNiaHNhcm9qa3FmaGJ1Iiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc4MTEwMTM4NCwiZXhwIjoyMDk2Njc3Mzg0fQ.wLVqMhhYYOJcE8pzr1yOzgnSmbinq1-vKMrRiP6o_Wc'
);

async function fix() {
  // We can't run raw SQL via supabase-js client.
  // You need to run this SQL in Supabase Dashboard → SQL Editor:
  console.log('');
  console.log('═══════════════════════════════════════════════════════');
  console.log('  GO TO: https://supabase.com/dashboard → SQL Editor');
  console.log('  RUN THIS SQL:');
  console.log('');
  console.log('  ALTER TABLE tasks ALTER COLUMN department_id DROP NOT NULL;');
  console.log('');
  console.log('═══════════════════════════════════════════════════════');
  console.log('');
  
  // Test if it's already fixed
  const { error } = await supabase.from('tasks').insert({
    title: '__test_nullable__',
    assigned_by: '00000000-0000-0000-0000-000000000000',
    status: 'pending',
    progress_percentage: 0,
  }).select().single();
  
  if (error && error.message.includes('department_id')) {
    console.log('❌ department_id is still NOT NULL. Please run the SQL above.');
  } else if (error) {
    console.log('Other error:', error.message);
  } else {
    console.log('✅ department_id is already nullable! No fix needed.');
    // Clean up test
    await supabase.from('tasks').delete().eq('title', '__test_nullable__');
  }
}

fix();
