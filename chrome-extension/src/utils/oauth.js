/**
 * OAuth helper - manages Google OAuth authentication
 */

const CLIENT_ID = process.env.GOOGLE_CLIENT_ID || 'YOUR_GOOGLE_CLIENT_ID.apps.googleusercontent.com';

/**
 * Get OAuth token with automatic refresh
 */
export async function getOAuthToken() {
  try {
    const token = await chrome.identity.getAuthToken({ interactive: false });
    return token;
  } catch (error) {
    console.error('Failed to get OAuth token (non-interactive)', error);
    // Try interactive auth if non-interactive fails
    try {
      const token = await chrome.identity.getAuthToken({ interactive: true });
      return token;
    } catch (interactiveError) {
      console.error('Failed to get OAuth token (interactive)', interactiveError);
      return null;
    }
  }
}

/**
 * Validate token and refresh if needed
 */
export async function validateAndRefreshToken(token) {
  try {
    const response = await fetch('https://www.googleapis.com/oauth2/v3/tokeninfo?access_token=' + token);
    if (!response.ok) {
      // Token expired, get a new one
      chrome.identity.removeCachedAuthToken({ token });
      return await getOAuthToken();
    }
    return token;
  } catch (error) {
    console.error('Error validating token:', error);
    return null;
  }
}

/**
 * Get user email from OAuth token
 */
export async function getUserEmail(token) {
  try {
    const response = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
      headers: { Authorization: `Bearer ${token}` },
    });

    if (!response.ok) throw new Error('Failed to get user info');

    const data = await response.json();
    return data.email;
  } catch (error) {
    console.error('Error getting user email:', error);
    return null;
  }
}

/**
 * Sign out user
 */
export async function signOut(token) {
  try {
    chrome.identity.removeCachedAuthToken({ token });
    await fetch('https://accounts.google.com/o/oauth2/revoke', {
      method: 'POST',
      body: new URLSearchParams({ token }),
    });
  } catch (error) {
    console.error('Error signing out:', error);
  }
}
