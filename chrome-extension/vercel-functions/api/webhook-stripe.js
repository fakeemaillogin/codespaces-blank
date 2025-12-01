/**
 * Vercel Edge Function: /api/webhook-stripe
 * Handles Stripe webhook events for subscription management
 */

import { createClient } from '@supabase/supabase-js';

const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY);
const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_KEY
);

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
    const signature = request.headers.get('stripe-signature');
    const body = await request.text();

    // Verify webhook signature
    const event = stripe.webhooks.constructEvent(
      body,
      signature,
      process.env.STRIPE_WEBHOOK_SECRET
    );

    // Handle different event types
    switch (event.type) {
      case 'checkout.session.completed':
        await handleCheckoutSessionCompleted(event.data.object);
        break;

      case 'customer.subscription.updated':
        await handleSubscriptionUpdated(event.data.object);
        break;

      case 'customer.subscription.deleted':
        await handleSubscriptionDeleted(event.data.object);
        break;
    }

    return new Response(JSON.stringify({ received: true }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('Webhook error:', error);
    return new Response(
      JSON.stringify({ error: 'Webhook processing failed' }),
      { status: 400, headers: { 'Content-Type': 'application/json' } }
    );
  }
}

/**
 * Handle checkout session completion
 */
async function handleCheckoutSessionCompleted(session) {
  const userId = session.client_reference_id;
  const plan = session.metadata.plan;

  // Update user profile with new plan
  const { error } = await supabase
    .from('profiles')
    .update({
      subscription_plan: plan,
      briefs_used: 0, // Reset usage on upgrade
      stripe_customer_id: session.customer,
      subscription_active: true,
    })
    .eq('id', userId);

  if (error) {
    console.error('Error updating profile:', error);
  }

  // Log audit event
  await supabase.from('audit_logs').insert([
    {
      user_id: userId,
      action: 'upgrade_subscription',
      metadata: { plan, sessionId: session.id },
      created_at: new Date().toISOString(),
    },
  ]);
}

/**
 * Handle subscription update
 */
async function handleSubscriptionUpdated(subscription) {
  const customerId = subscription.customer;

  // Find user by Stripe customer ID
  const { data: profile } = await supabase
    .from('profiles')
    .select('id')
    .eq('stripe_customer_id', customerId)
    .single();

  if (profile) {
    const isActive = subscription.status === 'active';
    await supabase
      .from('profiles')
      .update({ subscription_active: isActive })
      .eq('id', profile.id);
  }
}

/**
 * Handle subscription deletion
 */
async function handleSubscriptionDeleted(subscription) {
  const customerId = subscription.customer;

  // Find user and downgrade to free plan
  const { data: profile } = await supabase
    .from('profiles')
    .select('id')
    .eq('stripe_customer_id', customerId)
    .single();

  if (profile) {
    await supabase
      .from('profiles')
      .update({
        subscription_plan: 'free',
        subscription_active: false,
      })
      .eq('id', profile.id);
  }
}
