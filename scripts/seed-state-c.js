const { createClient } = require("@supabase/supabase-js");
const fs = require("fs");

const envLines = fs.readFileSync(".env", "utf8").split("\n");
const env = {};
envLines.forEach(l => {
  const parts = l.split("=");
  if (parts.length >= 2) {
    env[parts[0].trim()] = parts.slice(1).join("=").trim().replace(/^['"]|['"]$/g, "");
  }
});

const sb = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY);

async function run() {
  const now = new Date();
  // Set shift start time 35 minutes from now (Arrival window: < 1 hr before shift)
  const shiftStart = new Date(now.getTime() + 35 * 60 * 1000);
  const shiftEnd = new Date(now.getTime() + 8.5 * 60 * 60 * 1000);
  const pad = n => String(n).padStart(2, "0");

  const startStr = pad(shiftStart.getHours()) + ":" + pad(shiftStart.getMinutes()) + ":00";
  const endStr = pad(shiftEnd.getHours()) + ":" + pad(shiftEnd.getMinutes()) + ":00";
  const todayDateStr = now.toISOString().split("T")[0];

  console.log("Configuring State C Test Data:", { todayDateStr, startStr, endStr });

  // 1. Update Booking for Steve Johnson (f268b88e-195f-43fa-9af1-abc5c382b017)
  const { data: booking, error: bErr } = await sb
    .from("bookings")
    .update({
      start_date: todayDateStr,
      end_date: todayDateStr,
      shift_start_time: startStr,
      shift_end_time: endStr,
      status: "Confirmed",
      coi_verified_at: new Date().toISOString(),
      primary_site_contact_id: "8d86c332-ee3b-4487-8922-447e995aec19"
    })
    .eq("id", "5a9c1eae-b291-4a44-9dd4-fcbccd53a15c")
    .select();

  if (bErr) console.error("Booking Error:", bErr);
  else console.log("Booking updated successfully for State C:", booking[0]?.id, "Start time:", booking[0]?.shift_start_time);

  // 2. Clear any prior checkin/early-start agreements for today
  const { error: agErr } = await sb
    .from("user_agreements")
    .delete()
    .eq("booking_id", "5a9c1eae-b291-4a44-9dd4-fcbccd53a15c")
    .in("agreement_type", [
      `Worker_On_Site_Checkin_${todayDateStr}`,
      `Early_Start_Request_${todayDateStr}`,
      `Early_Start_Accept_${todayDateStr}`
    ]);

  if (agErr) console.error("Agreements cleanup error:", agErr);
  else console.log("Previous checkin & early-start test agreements cleared.");

  // 3. Clear active open shifts for this worker
  const { error: tErr } = await sb
    .from("time_entries")
    .delete()
    .eq("user_id", "f268b88e-195f-43fa-9af1-abc5c382b017")
    .is("clock_out", null);

  if (tErr) console.error("Time entry cleanup error:", tErr);
  else console.log("Active shifts cleared.");

  console.log("STATE C TEST DATA READY!");
}

run();

