import { NextRequest, NextResponse } from 'next/server';
import { constructEvent, stripe } from '@/lib/stripe-webhook';
import { createAdminClient } from '@/lib/supabase/server';
import { sendVerificationSuccessEmail, sendVerificationFailedEmail } from '@/lib/services/mail';
import { submitStripeDisputeEvidence } from '@/lib/services/evidence-locker';

async function logSystemEvent(supabase: any, level: 'info' | 'warning' | 'error' | 'critical', service: string, message: string, metadata?: any) {
    try {
        await supabase.from('system_logs').insert({ level, service, message, metadata: metadata || null });
    } catch (e) {
        console.error('Failed to write system log:', e);
    }
}

export async function POST(req: NextRequest) {
    const body = await req.text();
    const sig = req.headers.get('stripe-signature');
    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

    if (!sig || !webhookSecret) {
        console.error('Webhook Error: Missing signature or secret');
        return NextResponse.json({ error: 'Webhook Error: Missing signature or secret' }, { status: 400 });
    }

    let event;
    const supabase = await createAdminClient();

    try {
        event = await constructEvent(body, sig, webhookSecret);
    } catch (err: any) {
        console.error(`Webhook signature verification failed: ${err.message}`);
        await logSystemEvent(supabase, 'critical', 'stripe_webhook', `Signature verification failed: ${err.message}`, { error: err.message, body_preview: body.substring(0, 100) });
        return NextResponse.json({ error: `Webhook Error: ${err.message}` }, { status: 400 });
    }

    // ─── EVENT HANDLERS ───
    if (event.type === 'charge.dispute.created' || event.type === 'charge.dispute.updated') {
        const dispute = event.data.object as any;
        console.log(`[Stripe Webhook] Dispute event received: ${dispute.id} (Status: ${dispute.status}, Reason: ${dispute.reason})`);
        await logSystemEvent(supabase, 'warning', 'stripe_chargeback', `Dispute ${dispute.id} received for amount $${(dispute.amount / 100).toFixed(2)}`, {
            dispute_id: dispute.id,
            status: dispute.status,
            reason: dispute.reason,
            payment_intent: dispute.payment_intent,
        });

        // Automatically compile & submit Evidence Locker to Stripe
        if (dispute.status === 'needs_response' || dispute.status === 'warning_needs_response') {
            const defenseResult = await submitStripeDisputeEvidence(stripe, supabase, dispute);
            console.log(`[Stripe Webhook] Automated evidence defense result for ${dispute.id}:`, defenseResult);
        }
    } else if (event.type === 'charge.refunded' || event.type === 'charge.updated') {
        // Stripe Radar Interventions (§4.4.1)
        const charge = event.data.object as any;
        const isFraud = charge.outcome?.risk_level === 'highest' || charge.fraud_details?.user_report === 'fraudulent';
        const isRadarIntervention = isFraud || (event.type === 'charge.refunded' && charge.refunds?.data?.[0]?.reason === 'fraudulent');

        if (isRadarIntervention) {
            console.warn(`[Stripe Radar] Fraud intervention detected for charge ${charge.id}. Auto-cancelling affected bookings.`);
            const paymentIntentId = charge.payment_intent;

            if (paymentIntentId) {
                const { data: affectedBookings } = await supabase
                    .from('bookings')
                    .select('id, borrower_company_id, lender_company_id, status')
                    .eq('stripe_payment_intent_id', paymentIntentId)
                    .in('status', ['Confirmed', 'Active']);

                if (affectedBookings && affectedBookings.length > 0) {
                    for (const b of affectedBookings) {
                        await supabase.from('bookings').update({
                            status: 'Cancelled',
                            cancellation_reason: 'Stripe Radar Fraud Intervention: charge cancelled by fraud detection system (§4.4.1)',
                            cancelled_at: new Date().toISOString(),
                            disruption_status: 'Disputed',
                        }).eq('id', b.id);

                        await logSystemEvent(supabase, 'critical', 'stripe_radar', `Booking ${b.id} auto-cancelled due to Stripe Radar fraud intervention.`, {
                            booking_id: b.id,
                            charge_id: charge.id,
                            risk_level: charge.outcome?.risk_level,
                        });
                    }
                }
            }
        }
    } else if (event.type === 'account.updated') {
        const account = event.data.object as any;
        console.log(`[Stripe Webhook] Connected Account updated: ${account.id}`);

        const isFullyOnboarded = account.charges_enabled && account.payouts_enabled && account.details_submitted && (!account.requirements?.currently_due || account.requirements.currently_due.length === 0);

        if (isFullyOnboarded) {
            const updates: Record<string, any> = { kyb_status: 'verified' };
            if (account.business_profile?.name || account.company?.name) {
                updates.name = account.business_profile?.name || account.company?.name;
            }

            await supabase
                .from('companies')
                .update(updates)
                .eq('stripe_account_id', account.id);

            await logSystemEvent(supabase, 'info', 'stripe_kyb', `Company updated to verified KYB via account.updated for ${account.id}`, updates);
        }
    } else if (event.type === 'identity.verification_session.verified') {
        const session = event.data.object as any;
        console.log(`Verification completed for session: ${session.id}`);
        await logSystemEvent(supabase, 'info', 'stripe_webhook', `identity.verification_session.verified for ${session.id}`);

        const userId = session.metadata?.user_id;

        if (userId) {
            // Find company via company_members
            const { data: member } = await supabase
                .from('company_members')
                .select('company_id')
                .eq('user_id', userId)
                .eq('status', 'Active')
                .maybeSingle();

            if (member?.company_id) {
                const { error: updateError } = await supabase
                    .from('companies')
                    .update({ kyb_status: 'verified' })
                    .eq('id', member.company_id);

                if (updateError) {
                    console.error('Failed to update company status:', updateError);
                    await logSystemEvent(supabase, 'error', 'stripe_webhook', 'Failed to update company KYB status', { error: updateError, session_id: session.id });
                }
            }

            // Send Email
            const { data: user } = await supabase.from('users').select('email, full_name').eq('id', userId).maybeSingle();
            if (user?.email) {
                await sendVerificationSuccessEmail(user.email, user.full_name || 'User');
            }
        }
    } else if (event.type === 'identity.verification_session.requires_input') {
        const session = event.data.object as any;
        const userId = session.metadata?.user_id;
        console.log(`Verification requires input for session: ${session.id}`);
        await logSystemEvent(supabase, 'warning', 'stripe_webhook', `identity.verification_session.requires_input for ${session.id}`);

        if (userId) {
            const { data: user } = await supabase.from('users').select('email, full_name').eq('id', userId).maybeSingle();
            if (user?.email) {
                await sendVerificationFailedEmail(user.email, user.full_name || 'User', "The documents provided were not sufficient. Please retry with clearer photos.");
            }
        }
    }

    return NextResponse.json({ received: true });
}
