const { createClient } = require('@supabase/supabase-js');
const fs = require('fs');
const dotenv = require('dotenv');

const envConfig = dotenv.parse(fs.readFileSync('.env.local'));
const supabaseUrl = envConfig.NEXT_PUBLIC_SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseServiceKey = envConfig.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseServiceKey) {
  console.error('Missing env vars');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseServiceKey, { auth: { persistSession: false } });

async function wipe() {
  console.log('Fetching all users from public.users...');
  const { data: publicUsers, error: fetchErr } = await supabase.from('users').select('id');
  if (fetchErr) {
    console.error('Error fetching users:', fetchErr.message);
    return;
  }
  
  if (publicUsers && publicUsers.length > 0) {
    console.log(`Found ${publicUsers.length} public users. Wiping all...`);
    const { error: delErr } = await supabase.from('users').delete().neq('id', '00000000-0000-0000-0000-000000000000');
    if (delErr) {
      console.error('Error deleting public users:', delErr.message);
    } else {
      console.log('Public users deleted successfully.');
    }
  }

  console.log('Fetching all users from auth.users...');
  const { data: authData, error: authFetchErr } = await supabase.auth.admin.listUsers();
  if (authFetchErr) {
    console.error('Error fetching auth users:', authFetchErr.message);
    return;
  }

  if (authData && authData.users && authData.users.length > 0) {
    console.log(`Found ${authData.users.length} auth users. Wiping...`);
    for (const u of authData.users) {
      const { error: adErr } = await supabase.auth.admin.deleteUser(u.id);
      if (adErr) {
        console.error(`Error deleting auth user ${u.id}:`, adErr.message);
      }
    }
    console.log('Auth users deleted successfully.');
  } else {
    console.log('No auth users found.');
  }
  console.log('Wipe complete!');
}

wipe();
