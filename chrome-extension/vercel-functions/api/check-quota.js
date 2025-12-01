/**
 * Vercel Edge Function: /api/check-quota
 * Server-side quota validation
 */

import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_KEY
);

const PLAN_LIMITS = {
  free: 5,
  pro: Infinity,
  team: Infinity,
};

export const config = {
  runtime: 'edge',
};

export default async function handler(request) {
  if (request.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  try {
    const { userId, plan } = await request.json();

    if (!userId) {
      return new Response(
        JSON.stringify({ error: 'User ID is required' }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      );
    }

    // Get user profile
    const { data: profile, error: fetchError } = await supabase
      .from('profiles')
      .select('briefs_used, subscription_plan')
      .eq('id', userId)
      .single();

    if (fetchError) {
      throw new Error(`Fetch error: ${fetchError.message}`);
    }

    const userPlan = profile.subscription_plan || 'free';
    const limit = PLAN_LIMITS[userPlan] || 5;
    const used = profile.briefs_used || 0;

    const allowed = used < limit;

    return new Response(
      JSON.stringify({
        allowed,
        used,
        limit: limit === Infinity ? -1 : limit,
        plan: userPlan,
      }),
      {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }
    );
  } catch (error) {
    console.error('Quota check error:', error);
    return new Response(
      JSON.stringify({ error: 'Internal server error', allowed: false }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
}
