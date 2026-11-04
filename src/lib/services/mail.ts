import sgMail from '@sendgrid/mail';
import { Resend } from 'resend';
import { createAdminClient } from '@/lib/supabase/server';

// ─── Provider Resolution ──────────────────────────────────────────────────────

type EmailProvider = 'sendgrid' | 'resend';

async function getActiveProvider(): Promise<EmailProvider> {
  try {
    const supabase = await createAdminClient();
    const { data } = await supabase
      .from('system_settings')
      .select('value')
      .eq('key', 'email_provider')
      .single();
    if (data?.value) {
      const val = typeof data.value === 'string' ? JSON.parse(data.value) : data.value;
      if (val === 'resend' || val === 'sendgrid') return val;
    }
  } catch {
    // fallback to env
  }
  return 'sendgrid';
}

async function recordEmailError(message: string) {
  try {
    const supabase = await createAdminClient();
    await supabase.from('system_settings').upsert([
      { key: 'email_last_error', value: JSON.stringify(message), updated_at: new Date().toISOString() },
      { key: 'email_last_error_at', value: JSON.stringify(new Date().toISOString()), updated_at: new Date().toISOString() },
    ], { onConflict: 'key' });
  } catch {
    // non-critical
  }
}

interface EmailPayload {
  to: string;
  subject: string;
  html: string;
}

export async function sendEmail(payload: EmailPayload): Promise<void> {
  const provider = await getActiveProvider();

  if (provider === 'resend') {
    const apiKey = process.env.RESEND_API_KEY;
    const fromEmail = process.env.RESEND_FROM_EMAIL || process.env.SENDGRID_FROM_EMAIL || 'support@smartbench.app';
    if (!apiKey) {
      console.warn('[Mail] Resend API key not configured. Mocking email.');
      console.log(`[Mock Email via Resend] To: ${payload.to} | Subject: ${payload.subject}`);
      return;
    }
    const resend = new Resend(apiKey);
    const { error } = await resend.emails.send({
      from: `SmartBench <${fromEmail}>`,
      to: payload.to,
      subject: payload.subject,
      html: payload.html,
    });
    if (error) {
      const msg = error.message || 'Resend error';
      console.error('[Mail] Resend error:', msg);
      await recordEmailError(`[Resend] ${msg}`);
      throw new Error(msg);
    }
    return;
  }

  // Default: SendGrid
  const apiKey = process.env.SENDGRID_API_KEY;
  const fromEmail = process.env.SENDGRID_FROM_EMAIL || 'support@smartbench.app';
  if (!apiKey) {
    console.warn('[Mail] SendGrid API key not configured. Mocking email.');
    console.log(`[Mock Email via SendGrid] To: ${payload.to} | Subject: ${payload.subject}`);
    return;
  }
  sgMail.setApiKey(apiKey);
  try {
    await sgMail.send({ to: payload.to, from: fromEmail, subject: payload.subject, html: payload.html });
  } catch (error: any) {
    const body = error?.response?.body;
    const errMsg = body?.errors?.[0]?.message || error?.message || 'SendGrid error';
    console.error('[Mail] SendGrid error:', errMsg, body);
    await recordEmailError(`[SendGrid] ${errMsg}`);
    throw new Error(errMsg);
  }
}

// ─── Email Templates ──────────────────────────────────────────────────────────

interface SendWorkerInviteParams {
  email: string;
  inviteUrl: string;
  companyName: string;
  inviterName: string;
}

export async function sendVerificationEmail(email: string, name: string, verificationLink: string) {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://smartbench.app';
  try {
    await sendEmail({
      to: email,
      subject: `Verify your SmartBench account`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #1e293b;">
          <div style="text-align: center; padding: 32px 0 24px; background: linear-gradient(135deg, #1e3a5f 0%, #2563eb 100%); border-radius: 12px 12px 0 0;">
            <h1 style="color: white; margin: 0; font-size: 26px;">Confirm Your Email</h1>
            <p style="color: rgba(255,255,255,0.85); margin: 8px 0 0; font-size: 14px;">Welcome to SmartBench</p>
          </div>
          <div style="padding: 32px; background: #f8fafc; border: 1px solid #e2e8f0; border-top: 0; border-radius: 0 0 12px 12px;">
            <p style="font-size: 16px;">Hi <strong>${name}</strong>,</p>
            <p style="line-height: 1.6; color: #334155;">
              Thank you for starting your account on SmartBench. Please verify your work email address to complete your registration and begin setting up your company profile.
            </p>
            <div style="text-align: center; margin: 32px 0;">
              <a href="${verificationLink}" style="background-color: #2563eb; color: white; padding: 14px 32px; text-decoration: none; border-radius: 8px; font-weight: bold; font-size: 16px; display: inline-block; box-shadow: 0 2px 4px rgba(37,99,235,0.2);">
                Verify My Email &amp; Continue →
              </a>
            </div>
            <p style="color: #64748b; font-size: 13px; line-height: 1.5;">
              If the button above does not work, copy and paste this link into your browser:<br>
              <a href="${verificationLink}" style="color: #2563eb; word-break: break-all;">${verificationLink}</a>
            </p>
            <hr style="border: 1px solid #e2e8f0; margin: 28px 0;" />
            <p style="color: #94a3b8; font-size: 12px; text-align: center; margin: 0;">
              If you didn't create an account with SmartBench, you can safely ignore this email.<br>
              <a href="${siteUrl}" style="color: #2563eb;">SmartBench</a>
            </p>
          </div>
        </div>
      `,
    });
  } catch (error: any) {
    console.error('[Mail] Failed to send verification email:', error?.message);
    throw error;
  }
}

export async function sendWelcomeEmail(email: string, name: string, companyName: string) {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://smartbench.app';
  try {
    await sendEmail({
      to: email,
      subject: `Welcome to SmartBench, ${name}! 🎉`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #1e293b;">
          <div style="text-align: center; padding: 32px 0 24px; background: linear-gradient(135deg, #1e3a5f 0%, #2563eb 100%); border-radius: 12px 12px 0 0;">
            <h1 style="color: white; margin: 0; font-size: 28px;">Welcome to SmartBench</h1>
            <p style="color: rgba(255,255,255,0.8); margin: 8px 0 0;">Your workforce management platform</p>
          </div>
          <div style="padding: 32px; background: #f8fafc; border: 1px solid #e2e8f0; border-top: 0; border-radius: 0 0 12px 12px;">
            <p style="font-size: 16px;">Hi <strong>${name}</strong>,</p>
            <p>Your company <strong>${companyName}</strong> is now set up on SmartBench. You're ready to start managing your workforce.</p>
            <div style="background: white; border: 1px solid #e2e8f0; border-radius: 8px; padding: 20px; margin: 24px 0;">
              <p style="margin: 0 0 12px; font-weight: bold; color: #1e293b;">Here's what you can do next:</p>
              <ul style="margin: 0; padding: 0 0 0 20px; color: #475569; line-height: 2;">
                <li>Invite employees to your team</li>
                <li>List employees on the Marketplace to earn lending revenue</li>
                <li>Configure your company policies (breaks, overtime, etc.)</li>
                <li>Upload your insurance documents</li>
                <li>Connect your bank account via Stripe to receive payouts</li>
              </ul>
            </div>
            <div style="text-align: center; margin: 32px 0;">
              <a href="${siteUrl}/app" style="background-color: #1e3a5f; color: white; padding: 14px 32px; text-decoration: none; border-radius: 6px; font-weight: bold; font-size: 16px; display: inline-block;">
                Go to Dashboard →
              </a>
            </div>
            <hr style="border: 1px solid #e2e8f0; margin: 28px 0;" />
            <p style="color: #94a3b8; font-size: 12px; text-align: center; margin: 0;">
              You're receiving this because you created an account on SmartBench.<br>
              <a href="${siteUrl}" style="color: #2563eb;">SmartBench</a>
            </p>
          </div>
        </div>
      `,
    });
  } catch (error: any) {
    // Non-fatal — log but don't throw so signup still succeeds
    console.error('[Mail] Failed to send welcome email:', error?.message);
  }
}

export async function sendWorkerInvite({ email, inviteUrl, companyName, inviterName }: SendWorkerInviteParams) {
  await sendEmail({
    to: email,
    subject: `${inviterName} invited you to join ${companyName} on SmartBench`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
        <h2>You've been invited!</h2>
        <p><strong>${inviterName}</strong> has invited you to join <strong>${companyName}</strong> on SmartBench.</p>
        <p>SmartBench helps you track hours, view assignments, and get paid faster.</p>
        <div style="margin: 30px 0;">
          <a href="${inviteUrl}" style="background-color: #0070f3; color: white; padding: 12px 24px; text-decoration: none; border-radius: 4px; font-weight: bold;">
            Accept Invitation &amp; Join
          </a>
        </div>
        <p style="color: #666; font-size: 14px;">
          Or copy and paste this link into your browser:<br>
          <a href="${inviteUrl}">${inviteUrl}</a>
        </p>
      </div>
    `,
  });
}

export async function sendInviteCancelledEmail(email: string, companyName: string, inviterName: string) {
  try {
    await sendEmail({
      to: email,
      subject: `Invitation Cancelled - ${companyName}`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2>Invitation Cancelled</h2>
          <p>The invitation you received from <strong>${inviterName}</strong> to join <strong>${companyName}</strong> on SmartBench has been cancelled.</p>
        </div>
      `,
    });
  } catch (error: any) {
    console.error('[Mail] Failed to send invite cancelled email:', error?.message);
  }
}

export async function sendVerificationSuccessEmail(email: string, name: string) {
  try {
    await sendEmail({
      to: email,
      subject: `Your SmartBench Identity Verification is Complete`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2>Identity Verified!</h2>
          <p>Hi <strong>${name}</strong>,</p>
          <p>Great news! Your identity verification has been successfully completed.</p>
          <p>You can now continue setting up your account and accessing platform features.</p>
          <div style="margin: 30px 0;">
            <a href="${process.env.NEXT_PUBLIC_SITE_URL}/app" style="background-color: #0070f3; color: white; padding: 12px 24px; text-decoration: none; border-radius: 4px; font-weight: bold;">
              Go to Dashboard
            </a>
          </div>
        </div>
      `,
    });
  } catch (error: any) {
    console.error('[Mail] Failed to send verification success email:', error?.message);
  }
}

export async function sendVerificationFailedEmail(email: string, name: string, reason?: string) {
  try {
    await sendEmail({
      to: email,
      subject: `Action Required: Identity Verification Failed`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto;">
          <h2>Verification Failed</h2>
          <p>Hi <strong>${name}</strong>,</p>
          <p>Unfortunately, we couldn't verify your identity.</p>
          ${reason ? `<p><strong>Reason:</strong> ${reason}</p>` : ''}
          <p>Please log in and try again, ensuring your documents are clear and readable.</p>
          <div style="margin: 30px 0;">
            <a href="${process.env.NEXT_PUBLIC_SITE_URL}/onboarding/step-2" style="background-color: #d32f2f; color: white; padding: 12px 24px; text-decoration: none; border-radius: 4px; font-weight: bold;">
              Retry Verification
            </a>
          </div>
        </div>
      `,
    });
  } catch (error: any) {
    console.error('[Mail] Failed to send verification failed email:', error?.message);
  }
}

export async function sendSavedSearchAlertEmail(email: string, searchName: string, matchedWorkersCount: number, isDailyDigest: boolean = false) {
  const alertType = isDailyDigest ? "Daily Digest" : "Instant Alert";
  try {
    await sendEmail({
      to: email,
      subject: `[${alertType}] SmartBench: ${matchedWorkersCount} new matches for "${searchName}"`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; color: #333;">
          <h2 style="color: #0f172a;">SmartBench Match Alert</h2>
          <p>Hi there,</p>
          <p>We found <strong>${matchedWorkersCount} new matches</strong> that match your saved search criteria for <strong>"${searchName}"</strong>.</p>
          <p>Log in to view these new matches before they get booked by someone else!</p>
          <div style="margin: 30px 0;">
            <a href="${process.env.NEXT_PUBLIC_SITE_URL}/app/marketplace" style="background-color: #2563eb; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; font-weight: bold; display: inline-block;">
              View Matches Now
            </a>
          </div>
          <hr style="border: 1px solid #e2e8f0; margin: 30px 0;" />
          <p style="color: #64748b; font-size: 12px;">
            You are receiving this because you set an alert for this search on SmartBench.<br>
            <a href="${process.env.NEXT_PUBLIC_SITE_URL}/app/marketplace" style="color: #2563eb;">Manage your Alert Preferences</a>
          </p>
        </div>
      `,
    });
  } catch (error: any) {
    console.error('[Mail] Failed to send saved search alert:', error?.message);
  }
}

// ─── Epic 5.7: Shift Notification Ladder ─────────────────────────────────────

export async function sendShiftReminderEmail(params: {
  workerEmail: string;
  workerName: string;
  projectName: string;
  startDate: string;
  startTime?: string;
  address?: string;
  hoursUntilShift: 16 | 1;
}) {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://smartbench.app';
  const isNextDay = params.hoursUntilShift === 16;
  const subject = isNextDay
    ? `Reminder: Your shift starts tomorrow — ${params.projectName}`
    : `You start in 1 hour — ${params.projectName}`;

  try {
    await sendEmail({
      to: params.workerEmail,
      subject,
      html: `<div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;"><div style="background:#1e3a5f;padding:28px;border-radius:12px 12px 0 0;"><h1 style="color:white;margin:0;">${isNextDay ? 'Shift Tomorrow' : 'Shift in 1 Hour'}</h1></div><div style="padding:28px;border:1px solid #e2e8f0;border-top:0;border-radius:0 0 12px 12px;"><p>Hi <strong>${params.workerName}</strong>,</p><p>Project: <strong>${params.projectName}</strong></p><p>Date: ${params.startDate}${params.startTime ? ' at ' + params.startTime : ''}</p>${params.address ? '<p>Location: ' + params.address + '</p>' : ''}<a href="${siteUrl}/app/time-clock" style="background:#1e3a5f;color:white;padding:12px 28px;text-decoration:none;border-radius:6px;font-weight:bold;display:inline-block;margin-top:16px;">Open Time Clock</a></div></div>`,
    });
  } catch (err: any) {
    console.error('[Mail] Shift reminder error:', err?.message);
  }
}

export async function sendVerifyTimesheetEmail(params: {
  supervisorEmail: string;
  supervisorName: string;
  workerName: string;
  projectName: string;
  clockIn: string;
  clockOut: string;
  hoursAfterShift: 1 | 3;
}) {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://smartbench.app';
  const isUrgent = params.hoursAfterShift === 3;
  const subject = isUrgent
    ? `URGENT: Timesheet auto-approves in 1 hour — ${params.workerName}`
    : `Action Required: Verify timesheet for ${params.workerName}`;

  try {
    await sendEmail({
      to: params.supervisorEmail,
      subject,
      html: `<div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;"><div style="background:${isUrgent ? '#dc2626' : '#1e3a5f'};padding:28px;border-radius:12px 12px 0 0;"><h1 style="color:white;margin:0;">${isUrgent ? 'Urgent: Verify Now' : 'Timesheet Verification'}</h1><p style="color:rgba(255,255,255,0.85);margin:6px 0 0;font-size:14px;">${isUrgent ? 'Auto-approval in 1 hour' : 'Review required'}</p></div><div style="padding:28px;border:1px solid #e2e8f0;border-top:0;border-radius:0 0 12px 12px;"><p>Hi <strong>${params.supervisorName}</strong>,</p><p>${isUrgent ? 'This timesheet will be <strong>automatically approved in 1 hour</strong>.' : 'A timesheet is awaiting your verification.'}</p><p><strong>Employee:</strong> ${params.workerName}<br><strong>Project:</strong> ${params.projectName}<br><strong>In:</strong> ${params.clockIn}<br><strong>Out:</strong> ${params.clockOut}</p><a href="${siteUrl}/app/timesheets" style="background:${isUrgent ? '#dc2626' : '#1e3a5f'};color:white;padding:12px 28px;text-decoration:none;border-radius:6px;font-weight:bold;display:inline-block;margin-top:16px;">${isUrgent ? 'Verify Now' : 'Go to Timesheets'}</a></div></div>`,
    });
  } catch (err: any) {
    console.error('[Mail] Timesheet verify error:', err?.message);
  }
}

export async function sendBookingApprovalRequestEmail(params: {
  adminEmail: string;
  adminName: string;
  borrowerCompanyName: string;
  workerCount: number;
}) {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://smartbench.app';
  try {
    await sendEmail({
      to: params.adminEmail,
      subject: `Action Required: New Booking Request from ${params.borrowerCompanyName}`,
      html: `<div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;">
        <div style="background:#1e3a5f;padding:28px;border-radius:12px 12px 0 0;">
          <h1 style="color:white;margin:0;">Booking Approval Required</h1>
        </div>
        <div style="padding:28px;border:1px solid #e2e8f0;border-top:0;border-radius:0 0 12px 12px;">
          <p>Hi <strong>${params.adminName}</strong>,</p>
          <p><strong>${params.borrowerCompanyName}</strong> has requested to book ${params.workerCount} of your worker(s).</p>
          <p>The booking is currently <strong>Pending</strong>. You need to review their details (including their insurance policies) and approve or reject the booking.</p>
          <p>Please log in to your dashboard to take action. If approved, the payment will be captured and the booking confirmed.</p>
          <a href="${siteUrl}/app/bookings" style="background:#1e3a5f;color:white;padding:12px 28px;text-decoration:none;border-radius:6px;font-weight:bold;display:inline-block;margin-top:16px;">View Pending Bookings</a>
        </div>
      </div>`,
    });
  } catch (err: any) {
    console.error('[Mail] Booking approval email error:', err?.message);
  }
}

export async function sendBulkShiftReminderEmail(bookings: any[], hoursUntilShift: 16 | 1) {
  if (!bookings || bookings.length === 0) return;
  await Promise.all(
    bookings.map((b) => {
      if (!b.worker?.email) return Promise.resolve();
      const workerName = b.worker.full_name || "Worker";
      const projectName = b.project?.name || "Your project";
      const startDateString = new Date(b.start_date).toLocaleDateString("en-US", { 
        weekday: hoursUntilShift === 16 ? "long" : "short", 
        month: hoursUntilShift === 16 ? "long" : "short", 
        day: "numeric" 
      });
      return sendShiftReminderEmail({
        workerEmail: b.worker.email,
        workerName,
        projectName,
        startDate: startDateString,
        address: b.project?.address,
        hoursUntilShift,
      });
    })
  );
}

export async function sendBulkVerifyTimesheetEmail(entries: any[], hoursAfterShift: 1 | 3) {
  if (!entries || entries.length === 0) return;
  await Promise.all(
    entries.map((entry) => {
      if (!entry.supervisor?.email) return Promise.resolve();
      return sendVerifyTimesheetEmail({
        supervisorEmail: entry.supervisor.email,
        supervisorName: entry.supervisor.full_name || "Supervisor",
        workerName: entry.worker?.full_name || "Worker",
        projectName: entry.project?.name || "Project",
        clockIn: new Date(entry.clock_in).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" }),
        clockOut: new Date(entry.clock_out).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" }),
        hoursAfterShift,
      });
    })
  );
}

// ─── Insurance Notification Emails ───────────────────────────────────────────

export async function sendInsuranceExpiredEmail(params: {
  adminEmail: string;
  adminName: string;
  policyLabel: string;
  expirationDate: string;
}) {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://smartbench.app';
  try {
    await sendEmail({
      to: params.adminEmail,
      subject: `ACTION REQUIRED: ${params.policyLabel} Insurance Has Expired`,
      html: `
        <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;">
          <div style="background:#b91c1c;padding:28px;border-radius:12px 12px 0 0;">
            <h1 style="color:white;margin:0;">Insurance Policy Expired</h1>
            <p style="color:rgba(255,255,255,0.85);margin:6px 0 0;font-size:14px;">Immediate action required to restore bookings</p>
          </div>
          <div style="padding:28px;border:1px solid #e2e8f0;border-top:0;border-radius:0 0 12px 12px;">
            <p>Hi <strong>${params.adminName}</strong>,</p>
            <p>Your <strong>${params.policyLabel}</strong> insurance policy expired on <strong>${params.expirationDate}</strong>.</p>
            <div style="background:#fef2f2;border:1px solid #fecaca;border-radius:8px;padding:16px;margin:20px 0;">
              <p style="margin:0;color:#991b1b;font-weight:bold;">Active bookings have been suspended until you renew your policy.</p>
            </div>
            <p>Please log in and upload your renewed certificate as soon as possible to restore your bookings.</p>
            <a href="${siteUrl}/app/settings?tab=Insurance" style="background:#b91c1c;color:white;padding:12px 28px;text-decoration:none;border-radius:6px;font-weight:bold;display:inline-block;margin-top:8px;">
              Renew Insurance Now
            </a>
            <hr style="border:1px solid #e2e8f0;margin:28px 0;" />
            <p style="color:#94a3b8;font-size:12px;margin:0;">
              You are receiving this because you are an administrator on SmartBench.<br>
              <a href="${siteUrl}" style="color:#2563eb;">SmartBench</a>
            </p>
          </div>
        </div>
      `,
    });
  } catch (err: any) {
    console.error('[Mail] Insurance expired email error:', err?.message);
  }
}

export async function sendInsuranceWarningEmail(params: {
  adminEmail: string;
  adminName: string;
  policyLabel: string;
  expirationDate: string;
  daysLeft: number;
}) {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || 'https://smartbench.app';
  const isUrgent = params.daysLeft <= 7;
  try {
    await sendEmail({
      to: params.adminEmail,
      subject: `${isUrgent ? 'URGENT: ' : ''}${params.policyLabel} Insurance Expires in ${params.daysLeft} Days`,
      html: `
        <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;">
          <div style="background:${isUrgent ? '#d97706' : '#1e3a5f'};padding:28px;border-radius:12px 12px 0 0;">
            <h1 style="color:white;margin:0;">Insurance Expiring Soon</h1>
            <p style="color:rgba(255,255,255,0.85);margin:6px 0 0;font-size:14px;">${params.daysLeft} day${params.daysLeft !== 1 ? 's' : ''} remaining</p>
          </div>
          <div style="padding:28px;border:1px solid #e2e8f0;border-top:0;border-radius:0 0 12px 12px;">
            <p>Hi <strong>${params.adminName}</strong>,</p>
            <p>Your <strong>${params.policyLabel}</strong> policy expires on <strong>${params.expirationDate}</strong>, in <strong>${params.daysLeft} day${params.daysLeft !== 1 ? 's' : ''}</strong>.</p>
            <div style="background:${isUrgent ? '#fffbeb' : '#eff6ff'};border:1px solid ${isUrgent ? '#fcd34d' : '#bfdbfe'};border-radius:8px;padding:16px;margin:20px 0;">
              <p style="margin:0;color:${isUrgent ? '#92400e' : '#1e40af'};">
                ${isUrgent
                  ? 'If not renewed, your active bookings will be automatically suspended on the expiry date.'
                  : 'Please renew your policy before the expiry date to avoid booking disruptions.'}
              </p>
            </div>
            <a href="${siteUrl}/app/settings?tab=Insurance" style="background:${isUrgent ? '#d97706' : '#1e3a5f'};color:white;padding:12px 28px;text-decoration:none;border-radius:6px;font-weight:bold;display:inline-block;margin-top:8px;">
              Renew Insurance
            </a>
            <hr style="border:1px solid #e2e8f0;margin:28px 0;" />
            <p style="color:#94a3b8;font-size:12px;margin:0;">
              You are receiving this because you are an administrator on SmartBench.<br>
              <a href="${siteUrl}" style="color:#2563eb;">SmartBench</a>
            </p>
          </div>
        </div>
      `,
    });
  } catch (err: any) {
    console.error('[Mail] Insurance warning email error:', err?.message);
  }
}
