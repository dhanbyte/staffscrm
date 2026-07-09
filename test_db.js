const { createClient } = require('@supabase/supabase-js');
const fs = require('fs');
const path = require('path');

// Read env variables manually from .env.local
const envPath = path.join(__dirname, '.env.local');
const envContent = fs.readFileSync(envPath, 'utf8');
const env = {};
envContent.split('\n').forEach(line => {
  const match = line.match(/^\s*([\w.-]+)\s*=\s*(.*)?\s*$/);
  if (match) {
    let value = match[2] ? match[2].trim() : '';
    if (value.startsWith('"') && value.endsWith('"')) {
      value = value.substring(1, value.length - 1);
    } else if (value.startsWith("'") && value.endsWith("'")) {
      value = value.substring(1, value.length - 1);
    }
    env[match[1]] = value;
  }
});

const supabaseUrl = env.NEXT_PUBLIC_SUPABASE_URL;
const supabaseKey = env.SUPABASE_SERVICE_ROLE_KEY || env.NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY;

const supabase = createClient(supabaseUrl, supabaseKey, {
  auth: { persistSession: false }
});

async function run() {
  console.log('Querying table information for "users"...');
  
  // Since we cannot run raw SQL directly through standard supabase-js unless we use a function,
  // let's see if we can check what tables/columns exist, or use a RPC if one exists.
  // Wait, is there an RPC? If not, we can run a SQL command using an HTTP request or check if there's a custom postgres function.
  // But wait! Is there a sql query endpoint in supabase? No, the SQL editor is in the dashboard.
  // Wait, can we try to query the REST API directly or write a migration?
  // Let's check what RPCs are available, or let's try to query database metadata via PostgREST if it allows it.
  // Wait, PostgREST doesn't expose system tables unless they are in the API schema.
  // But wait, can we try inserting into auth.users first, and see what happens?
  // Let's test creating a user in supabase auth first.
  console.log('\n--- Testing Supabase Auth User Creation ---');
  const testEmail = `auth_test_${Date.now()}@test.com`;
  const testPassword = 'Password123!';
  
  const { data: authData, error: authError } = await supabase.auth.admin.createUser({
    email: testEmail,
    password: testPassword,
    email_confirm: true
  });
  
  if (authError) {
    console.error('Auth User Creation Error:', authError);
  } else {
    console.log('Auth User Creation Success:', authData.user.id);
    
    // Now let's try inserting into users table using the auth user's ID!
    console.log('\n--- Inserting into users table using Auth ID ---');
    const { data: userData, error: userError } = await supabase
      .from('users')
      .insert({
        id: authData.user.id,
        email: testEmail,
        full_name: 'Test Auth User',
        phone: String(Math.floor(1000000000 + Math.random() * 9000000000)),
        department: 'Sales'
      })
      .select();
      
    if (userError) {
      console.error('Error inserting with Auth ID:', userError);
    } else {
      console.log('Success inserting with Auth ID:', userData);
    }
    
    // Clean up
    console.log('\nCleaning up auth user...');
    const { error: deleteError } = await supabase.auth.admin.deleteUser(authData.user.id);
    console.log('Auth cleanup error:', deleteError);
  }
}

run();
