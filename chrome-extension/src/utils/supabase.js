/**
 * Supabase REST client - lightweight helper for non-sensitive reads/writes
 * Uses only anon key for client-side operations
 */

const SUPABASE_URL = process.env.SUPABASE_URL || 'https://your-project.supabase.co';
const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || 'YOUR_ANON_KEY';

/**
 * Generic REST request helper
 */
async function supabaseRequest(table, method = 'GET', data = null, filters = {}) {
  try {
    let url = `${SUPABASE_URL}/rest/v1/${table}?apikey=${SUPABASE_ANON_KEY}`;

    // Add filters as query params
    Object.entries(filters).forEach(([key, value]) => {
      url += `&${key}=eq.${encodeURIComponent(value)}`;
    });

    const options = {
      method,
      headers: {
        'Content-Type': 'application/json',
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
      },
    };

    if (data) {
      options.body = JSON.stringify(data);
    }

    const response = await fetch(url, options);

    if (!response.ok) {
      throw new Error(`Supabase error: ${response.status}`);
    }

    return await response.json();
  } catch (error) {
    console.error('Supabase request error:', error);
    throw error;
  }
}

/**
 * Get user profile from Supabase
 */
export async function getProfile(userId) {
  try {
    const response = await supabaseRequest('profiles', 'GET', null, { id: userId });
    return response[0] || null;
  } catch (error) {
    console.error('Error fetching profile:', error);
    return null;
  }
}

/**
 * Get stored profile from local storage
 */
export async function getStoredProfile() {
  try {
    const stored = await chrome.storage.sync.get('userProfile');
    return stored.userProfile || null;
  } catch (error) {
    console.error('Error getting stored profile:', error);
    return null;
  }
}

/**
 * Sync profile with Vercel backend
 */
export async function syncProfile(email) {
  try {
    const response = await fetch(`${process.env.VERCEL_BASE_URL}/api/profile-sync`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email }),
    });

    if (!response.ok) {
      throw new Error(`Profile sync error: ${response.status}`);
    }

    const profile = await response.json();

    // Store in chrome.storage.sync for quick access
    await chrome.storage.sync.set({ userProfile: profile });

    return profile;
  } catch (error) {
    console.error('Error syncing profile:', error);
    return null;
  }
}

/**
 * Check if user has quota available
 */
export async function checkQuota(userId, plan = 'free') {
  try {
    const profile = await getProfile(userId);
    if (!profile) return false;

    // Free: 5 briefs/month
    if (plan === 'free') {
      return profile.briefs_used < 5;
    }
    // Pro/Team: unlimited
    return true;
  } catch (error) {
    console.error('Error checking quota:', error);
    return false;
  }
}

/**
 * Get team briefs (for team plan users)
 */
export async function getTeamBriefs(teamId) {
  try {
    const response = await supabaseRequest('briefs', 'GET', null, { team_id: teamId });
    return response || [];
  } catch (error) {
    console.error('Error fetching team briefs:', error);
    return [];
  }
}

/**
 * Get briefs for user
 */
export async function getUserBriefs(userId) {
  try {
    const url = `${SUPABASE_URL}/rest/v1/briefs?user_id=eq.${userId}&apikey=${SUPABASE_ANON_KEY}`;
    const response = await fetch(url, {
      headers: {
        'Content-Type': 'application/json',
        apikey: SUPABASE_ANON_KEY,
        Authorization: `Bearer ${SUPABASE_ANON_KEY}`,
      },
    });

    if (!response.ok) throw new Error(`Error: ${response.status}`);
    return await response.json();
  } catch (error) {
    console.error('Error fetching user briefs:', error);
    return [];
  }
}

/**
 * Clear cached data
 */
export async function clearCachedData() {
  try {
    await chrome.storage.local.remove(['cachedBriefs', 'upcomingMeetings']);
    await chrome.storage.sync.remove(['userProfile', 'webhookUrls']);
    console.log('Cached data cleared');
  } catch (error) {
    console.error('Error clearing cache:', error);
  }
}
