const { createClient } = require('@supabase/supabase-js');

const supabaseUrl = 'https://mdbisbsbhsarojkqfhbu.supabase.co';
const supabaseKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im1kYmlzYnNiaHNhcm9qa3FmaGJ1Iiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc4MTEwMTM4NCwiZXhwIjoyMDk2Njc3Mzg0fQ.wLVqMhhYYOJcE8pzr1yOzgnSmbinq1-vKMrRiP6o_Wc';
const supabase = createClient(supabaseUrl, supabaseKey);

async function main() {
  // Get all task assignees
  const { data: assignees, error: fetchError } = await supabase
    .from('task_assignees')
    .select('id, user_id, tasks(assigned_by)');

  if (fetchError) {
    console.error('Error fetching assignees:', fetchError);
    return;
  }

  // Find self assignments
  const selfAssignIds = [];
  for (const a of assignees) {
    if (a.tasks && a.user_id === a.tasks.assigned_by) {
      selfAssignIds.push(a.id);
    }
  }

  console.log(`Found ${selfAssignIds.length} self-assignments to remove:`, selfAssignIds);

  if (selfAssignIds.length > 0) {
    const { data, error: deleteError } = await supabase
      .from('task_assignees')
      .delete()
      .in('id', selfAssignIds);

    if (deleteError) {
      console.error('Error deleting self-assignments:', deleteError);
    } else {
      console.log('Successfully removed self-assignments!');
    }
  }
}

main();
