import { createClient } from '@supabase/supabase-js';
import * as dotenv from 'dotenv';
dotenv.config({ path: '.env.local' });

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
);

async function run() {
  const workerId = 'f268b88e-195f-43fa-9af1-abc5cddeffec';

  console.log("Updating worker_profiles...");
  await supabase.from('worker_profiles').update({
    skills: ['Framing', 'Drywall', 'Painting'],
    tools_equipment: 'David owns a comprehensive set of professional-grade hand and power tools suitable for advanced drywall and plumbing projects, including a cordless drill, impact driver, and specialized finishing tools.',
    shifts_worked: 24,
    on_time_rating: 98,
    overall_rating: 4.8,
    long_term_eligible: true
  }).eq('user_id', workerId);

  console.log("Checking roles...");
  // Primary role
  await supabase.from('worker_roles').upsert({
    worker_id: workerId,
    role_name: 'Journeyman Plumber',
    years_of_experience: 5,
    is_primary: true
  });

  // Secondary roles
  await supabase.from('worker_roles').upsert({
    worker_id: workerId,
    role_name: 'Residential Service Technician',
    years_of_experience: 10,
    is_primary: false
  });

  await supabase.from('worker_roles').upsert({
    worker_id: workerId,
    role_name: 'Drain Technician',
    years_of_experience: 2,
    is_primary: false
  });

  console.log("Adding certs...");
  await supabase.from('worker_certifications').upsert({
    worker_id: workerId,
    certification_name: 'OSHA 30',
    status: 'ACTIVE'
  });
  
  await supabase.from('worker_certifications').upsert({
    worker_id: workerId,
    certification_name: 'Scissor Lift',
    status: 'ACTIVE'
  });

  await supabase.from('worker_certifications').upsert({
    worker_id: workerId,
    certification_name: 'Forklift Certified',
    status: 'ACTIVE'
  });

  console.log("Seed complete!");
}

run().catch(console.error);
