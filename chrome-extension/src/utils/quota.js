/**
 * Quota manager - enforces plan limits with server verification
 */

const PLAN_LIMITS = {
  free: 5,
  pro: Infinity,
  team: Infinity,
};

/**
 * Check if user can generate a brief
 */
export async function canGenerateBrief(profile) {
  try {
    if (!profile) return false;

    const plan = profile.subscription_plan || 'free';
    const limit = PLAN_LIMITS[plan] || 5;
    const used = profile.briefs_used || 0;

    // Client-side check
    if (used >= limit) {
      return false;
    }

    // Server-side verification via Vercel
    const response = await fetch(`${process.env.VERCEL_BASE_URL}/api/check-quota`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        userId: profile.id,
        plan,
      }),
    });

    if (!response.ok) {
      console.error('Error verifying quota on server');
      return false;
    }

    const result = await response.json();
    return result.allowed;
  } catch (error) {
    console.error('Error checking quota:', error);
    return false;
  }
}

/**
 * Get remaining briefs for plan
 */
export function getRemainingBriefs(profile) {
  const plan = profile?.subscription_plan || 'free';
  const limit = PLAN_LIMITS[plan];
  const used = profile?.briefs_used || 0;

  if (limit === Infinity) return Infinity;
  return Math.max(0, limit - used);
}

/**
 * Increment brief usage
 */
export async function incrementBriefUsage(userId) {
  try {
    const response = await fetch(`${process.env.VERCEL_BASE_URL}/api/increment-usage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId }),
    });

    if (!response.ok) {
      throw new Error(`Increment usage error: ${response.status}`);
    }

    const updatedProfile = await response.json();
    
    // Update stored profile
    await chrome.storage.sync.set({ userProfile: updatedProfile });
    
    return updatedProfile;
  } catch (error) {
    console.error('Error incrementing usage:', error);
    return null;
  }
}

/**
 * Get plan details
 */
export function getPlanDetails(plan) {
  const details = {
    free: {
      name: 'Free',
      price: '$0',
      briefs: '5/month',
      features: ['Read-only Calendar', 'Read-only Gmail', 'Tab capture'],
    },
    pro: {
      name: 'Pro',
      price: '$10/month',
      briefs: 'Unlimited',
      features: [
        'Read-only Calendar',
        'Read-only Gmail',
        'Tab capture',
        'Slack export',
        'Notion export',
        'Priority support',
      ],
    },
    team: {
      name: 'Team',
      price: '$49/month',
      briefs: 'Unlimited',
      maxUsers: 10,
      features: [
        'All Pro features',
        'Up to 10 team members',
        'Shared briefs',
        'Team analytics',
        'Admin management',
      ],
    },
  };

  return details[plan] || details.free;
}
