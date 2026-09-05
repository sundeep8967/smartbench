import { createClient, createAdminClient } from '@/lib/supabase/server'
import { sendWelcomeEmail } from '@/lib/services/mail'
import tzlookup from 'tz-lookup'

// ─── Types ──────────────────────────────────────────────────────

interface CreateCompanyParams {
    companyName: string
    address?: string | null
    city?: string | null
    state?: string | null
    zipCode?: string | null
    contactPhone?: string | null
    type?: string | null
    lat?: number | null
    lng?: number | null
    ipAddress?: string | null
    userAgent?: string | null
}

interface OnboardCompanyResult {
    companyId: string
    isNew: boolean
}

// ─── Company Onboarding ─────────────────────────────────────────

/**
 * Creates a company and links the user as admin, OR updates
 * the existing company if the user already has one (retry/resume).
 *
 * Also marks the user as onboarded in both auth metadata and public.users,
 * and records Legal.md Matrix Row 1 agreements acceptance (CToU, PP, DPA, CoC).
 */
export async function onboardCompany(
    userId: string,
    params: CreateCompanyParams
): Promise<OnboardCompanyResult> {
    const supabase = await createClient()

    // Create an admin client to bypass RLS during onboarding
    // (User is not yet a member, so returning clause would fail)
    const supabaseAdmin = await createAdminClient()

    const { companyName, address, city, state, zipCode, contactPhone, type, lat, lng, ipAddress, userAgent } = params

    // 1. Check for existing membership (retry/resume flow)
    const { data: existingMember } = await supabase
        .from('company_members')
        .select('company_id')
        .eq('user_id', userId)
        .eq('status', 'Active')
        .maybeSingle()

    let companyId: string
    let isNew = false

    if (existingMember) {
        // Enforce Unique Name: Check if a DIFFERENT company already has this name
        const { data: existingCompany } = await supabaseAdmin
            .from('companies')
            .select('id')
            .ilike('name', companyName)
            .neq('id', existingMember.company_id)
            .maybeSingle()

        if (existingCompany) {
            throw new Error('A company with this name already exists. Please ask your company administrator to invite you.')
        }

        // Update existing company (using admin client to be consistent and bypass RLS)
        let derivedTimezone: string | undefined = undefined;
        if (lat && lng) {
            try {
                derivedTimezone = tzlookup(lat, lng);
            } catch (e) {
                console.warn('Could not derive timezone from coordinates:', e);
            }
        }

        const updatePayload: Record<string, any> = {
            name: companyName,
            address: address ?? null,
            city: city ?? null,
            state: state ?? null,
            zip_code: zipCode ?? null,
            contact_phone: contactPhone ?? null,
            lat: lat ?? null,
            lng: lng ?? null,
        };
        if (derivedTimezone) {
            updatePayload.timezone = derivedTimezone;
        }

        const { error } = await supabaseAdmin
            .from('companies')
            .update(updatePayload)
            .eq('id', existingMember.company_id)

        if (error) throw new Error(`Failed to update company: ${error.message}`)
        companyId = existingMember.company_id
    } else {
        // Enforce Unique Name
        const { data: existingCompany } = await supabaseAdmin
            .from('companies')
            .select('id')
            .ilike('name', companyName)
            .maybeSingle()

        if (existingCompany) {
            throw new Error('A company with this name already exists. Please ask your company administrator to invite you.')
        }

        let timezone = 'America/Chicago';
        if (lat && lng) {
            try {
                timezone = tzlookup(lat, lng);
            } catch (e) {
                console.warn('Could not derive timezone from coordinates:', e);
            }
        }

        // Create new company using admin client
        const { data: company, error: companyError } = await supabaseAdmin
            .from('companies')
            .insert({
                name: companyName,
                address: address ?? null,
                city: city ?? null,
                state: state ?? null,
                zip_code: zipCode ?? null,
                contact_phone: contactPhone ?? null,
                kyb_status: 'pending',
                type: type ?? null,
                lat: lat ?? null,
                lng: lng ?? null,
                timezone,
            })
            .select('id')
            .single()

        if (companyError) throw new Error(`Failed to create company: ${companyError.message}`)

        // Link user as admin using admin client
        const { error: memberError } = await supabaseAdmin
            .from('company_members')
            .insert({
                company_id: company.id,
                user_id: userId,
                roles: ['admin'],
                status: 'Active',
            })

        if (memberError) throw new Error(`Failed to link user to company: ${memberError.message}`)

        companyId = company.id
        isNew = true
    }

    // 2. Mark onboarding complete in auth metadata (baked into JWT)
    // Standard client is used here as it handles the current user's session
    const { error: metadataError } = await supabase.auth.updateUser({
        data: { is_onboarded: true },
    })

    if (metadataError) throw new Error(`Failed to update auth metadata: ${metadataError.message}`)

    // 3. Also update public.users (using admin client)
    const { data: userRow } = await supabaseAdmin
        .from('users')
        .update({ is_onboarded: true })
        .eq('id', userId)
        .select('email, full_name')
        .single()

    // 4. Log Legal.md Matrix Row 1 Agreement Acceptances (CToU, PP, DPA, CoC)
    const clientIp = ipAddress || 'unknown'
    const clientAgent = userAgent || 'unknown'
    const agreementLogs = [
        {
            user_id: userId,
            agreement_type: 'CToU_Company_Terms_of_Use',
            ip_address: clientIp,
            user_agent: clientAgent,
        },
        {
            user_id: userId,
            agreement_type: 'Privacy_Policy',
            ip_address: clientIp,
            user_agent: clientAgent,
        },
        {
            user_id: userId,
            agreement_type: 'Data_Processing_Agreement',
            ip_address: clientIp,
            user_agent: clientAgent,
        },
        {
            user_id: userId,
            agreement_type: 'Code_of_Conduct_AUP',
            ip_address: clientIp,
            user_agent: clientAgent,
        },
    ]

    const { error: agreementError } = await supabaseAdmin
        .from('user_agreements')
        .insert(agreementLogs)

    if (agreementError) {
        console.error('Failed to log Row 1 agreements to user_agreements:', agreementError)
    }

    // 5. Send welcome email to brand-new signups only
    if (isNew && userRow?.email) {
        const name = userRow.full_name || userRow.email.split('@')[0]
        sendWelcomeEmail(userRow.email, name, params.companyName).catch(() => {
            // Non-fatal: log handled inside sendWelcomeEmail
        })
    }

    return { companyId, isNew }
}
