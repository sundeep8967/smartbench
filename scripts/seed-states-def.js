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

const targetState = (process.argv[2] || "D").toUpperCase();

async function run() {
  const now = new Date();
  const pad = n => String(n).padStart(2, "0");
  const todayDateStr = now.toISOString().split("T")[0];
  const bookingId = "5a9c1eae-b291-4a44-9dd4-fcbccd53a15c";
  const workerId = "f268b88e-195f-43fa-9af1-abc5c382b017";
  const projectId = "bad1f390-b291-4a44-9dd4-fcbccd53a15c"; // Wegier Kitchen

  console.log(`Setting up Test Data for STATE ${targetState}...`);

  // Ensure booking is confirmed and scheduled for today
  await sb.from("bookings").update({
    start_date: todayDateStr,
    end_date: todayDateStr,
    shift_start_time: "07:00:00",
    shift_end_time: "15:30:00",
    status: "Confirmed",
    coi_verified_at: new Date().toISOString(),
    primary_site_contact_id: "8d86c332-ee3b-4487-8922-447e995aec19"
  }).eq("id", bookingId);

  // Clear existing time entries for today to start clean
  await sb.from("time_entries").delete().eq("booking_id", bookingId);

  const companyId = "3a44ce38-781b-48fe-b286-8a254ee42dc6";

  if (targetState === "D") {
    // STATE D: Active Shift (Clocked in ~2 mins ago, working, no active break)
    const clockIn = new Date(now.getTime() - 90 * 1000).toISOString();
    const { data, error } = await sb.from("time_entries").insert({
      booking_id: bookingId,
      user_id: workerId,
      company_id: companyId,
      project_id: projectId,
      clock_in: clockIn,
      clock_out: null,
      break_start: null,
      break_end: null,
      total_break_minutes: 0,
      status: "Active",
      notes: "State D Test Shift"
    }).select();

    if (error) console.error("Error creating State D shift:", error);
    else console.log("✅ STATE D ready! Time entry ID:", data[0]?.id);

  } else if (targetState === "E") {
    // STATE E: Active Shift On Break (Clocked in 1 hr ago, break started 3 mins ago)
    const clockIn = new Date(now.getTime() - 60 * 60 * 1000).toISOString();
    const breakStart = new Date(now.getTime() - 3 * 60 * 1000).toISOString();
    const { data, error } = await sb.from("time_entries").insert({
      booking_id: bookingId,
      user_id: workerId,
      company_id: companyId,
      project_id: projectId,
      clock_in: clockIn,
      clock_out: null,
      break_start: breakStart,
      break_end: null,
      total_break_minutes: 0,
      status: "Active",
      notes: "State E Test Shift"
    }).select();

    if (error) console.error("Error creating State E shift:", error);
    else console.log("✅ STATE E ready! Time entry ID:", data[0]?.id);

  } else if (targetState === "F") {
    // STATE F: Active Shift Ready for Clock Out (Breaks completed)
    const clockIn = new Date(now.getTime() - 4 * 60 * 60 * 1000).toISOString();
    const bStart = new Date(now.getTime() - 2 * 60 * 60 * 1000).toISOString();
    const bEnd = new Date(now.getTime() - 1.75 * 60 * 60 * 1000).toISOString();
    const breakJson = JSON.stringify([{ start: bStart, end: bEnd, duration_minutes: 15 }]);

    // Set scheduled hours to 4 hours so only break1 is required by policy
    await sb.from("bookings").update({
      shift_start_time: "07:00:00",
      shift_end_time: "11:00:00",
    }).eq("id", bookingId);

    const { data, error } = await sb.from("time_entries").insert({
      booking_id: bookingId,
      user_id: workerId,
      company_id: companyId,
      project_id: projectId,
      clock_in: clockIn,
      clock_out: null,
      break_start: null,
      break_end: bEnd,
      total_break_minutes: 15,
      status: "Active",
      notes: `State F Test Shift [BREAKS_JSON:${breakJson}]`
    }).select();

    if (error) console.error("Error creating State F shift:", error);
    else console.log("✅ STATE F ready! Time entry ID:", data[0]?.id);

  } else if (targetState === "G") {
    // STATE G: Active Shift with full sequential break events ready to review & clock out
    const clockIn = new Date(now.getTime() - 8 * 60 * 60 * 1000).toISOString();
    const bStart = new Date(now.getTime() - 4 * 60 * 60 * 1000).toISOString();
    const bEnd = new Date(now.getTime() - 3.75 * 60 * 60 * 1000).toISOString();
    const breakJson = JSON.stringify([{ start: bStart, end: bEnd, duration_minutes: 15 }]);

    await sb.from("bookings").update({
      shift_start_time: "07:00:00",
      shift_end_time: "15:30:00",
    }).eq("id", bookingId);

    const { data, error } = await sb.from("time_entries").insert({
      booking_id: bookingId,
      user_id: workerId,
      company_id: companyId,
      project_id: projectId,
      clock_in: clockIn,
      clock_out: null,
      break_start: null,
      break_end: bEnd,
      total_break_minutes: 15,
      status: "Active",
      notes: `State G Test Shift [BREAKS_JSON:${breakJson}]`
    }).select();

    if (error) console.error("Error creating State G shift:", error);
    else console.log("✅ STATE G ready! Time entry ID:", data[0]?.id);

  } else if (targetState === "H") {
    // STATE H: Completed Shift Today (clocked in, took 30 min break, clocked out, locked timesheet)
    const clockIn = new Date(now.getTime() - 8.5 * 60 * 60 * 1000).toISOString();
    const clockOut = new Date(now.getTime() - 15 * 60 * 1000).toISOString();
    const bStart = new Date(now.getTime() - 4.5 * 60 * 60 * 1000).toISOString();
    const bEnd = new Date(now.getTime() - 4 * 60 * 60 * 1000).toISOString();
    const breakJson = JSON.stringify([{ start: bStart, end: bEnd, duration_minutes: 30 }]);

    await sb.from("bookings").update({
      shift_start_time: "07:00:00",
      shift_end_time: "15:30:00",
    }).eq("id", bookingId);

    const { data, error } = await sb.from("time_entries").insert({
      booking_id: bookingId,
      user_id: workerId,
      company_id: companyId,
      project_id: projectId,
      clock_in: clockIn,
      clock_out: clockOut,
      break_start: null,
      break_end: bEnd,
      total_break_minutes: 30,
      status: "Pending_Verification",
      notes: `State H Completed Shift [BREAKS_JSON:${breakJson}]`
    }).select();

    if (error) console.error("Error creating State H shift:", error);
    else console.log("✅ STATE H ready! Time entry ID:", data[0]?.id);
  }
}

run().catch(console.error);
