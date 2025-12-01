/**
 * Popup script - handles UI interactions and state management
 */

import { getOAuthToken, getUserEmail } from '../utils/oauth.js';
import { getEventAttendees } from '../utils/calendar.js';
import { searchByAttendees } from '../utils/gmail.js';
import { getStoredProfile, syncProfile } from '../utils/supabase.js';
import { canGenerateBrief, getRemainingBriefs, getPlanDetails } from '../utils/quota.js';

const app = document.getElementById('app');
let currentUser = null;
let currentProfile = null;
let upcomingMeetings = [];
let cachedBriefs = [];
let currentView = 'loading';

/**
 * Initialize popup
 */
async function initialize() {
  try {
    await renderLoading();

    // Check if user is authenticated
    const token = await getOAuthToken();

    if (!token) {
      await renderSignIn();
      return;
    }

    // Get user profile
    currentUser = await getUserEmail(token);
    currentProfile = await getStoredProfile();

    if (!currentProfile) {
      await syncProfile(currentUser);
      currentProfile = await getStoredProfile();
    }

    await loadMeetingsAndBriefs();
    await renderMain();
  } catch (error) {
    console.error('Initialization error:', error);
    await renderError('Failed to initialize. Please refresh.');
  }
}

/**
 * Render loading state
 */
async function renderLoading() {
  currentView = 'loading';
  app.innerHTML = `
    <div class="loading">
      <div class="spinner"></div>
      <p>Loading Meeting Brief Pro...</p>
    </div>
  `;
}

/**
 * Render sign-in screen
 */
async function renderSignIn() {
  currentView = 'signin';
  app.innerHTML = `
    <div class="signin-container">
      <div class="signin-card">
        <h1>📋 Meeting Brief Pro</h1>
        <p class="subtitle">AI-powered meeting prep in seconds</p>
        
        <div class="features">
          <div class="feature">
            <span class="icon">⚡</span>
            <span>1-2 minute briefs from Calendar & Gmail</span>
          </div>
          <div class="feature">
            <span class="icon">📤</span>
            <span>Export to Slack & Notion</span>
          </div>
          <div class="feature">
            <span class="icon">🎯</span>
            <span>Flexible plans for individuals & teams</span>
          </div>
        </div>

        <button id="signin-btn" class="btn btn-primary" style="width: 100%;">
          Sign in with Google
        </button>

        <p class="privacy-note">
          We only access your Calendar and Gmail in read-only mode. 
          <a href="https://example.com/privacy" target="_blank">Privacy policy</a>
        </p>
      </div>
    </div>
  `;

  document.getElementById('signin-btn').addEventListener('click', handleSignIn);
}

/**
 * Handle sign-in
 */
async function handleSignIn() {
  try {
    const token = await getOAuthToken();
    if (token) {
      const email = await getUserEmail(token);
      await syncProfile(email);
      initialize();
    }
  } catch (error) {
    console.error('Sign-in error:', error);
    await renderError('Sign-in failed. Please try again.');
  }
}

/**
 * Load meetings and briefs
 */
async function loadMeetingsAndBriefs() {
  try {
    const response = await chrome.runtime.sendMessage({ type: 'GET_CALENDAR_EVENTS' });
    if (response.success) {
      upcomingMeetings = response.events;
    }

    const briefResponse = await chrome.runtime.sendMessage({ type: 'GET_CACHED_BRIEFS' });
    if (briefResponse.success) {
      cachedBriefs = briefResponse.briefs;
    }
  } catch (error) {
    console.error('Error loading meetings and briefs:', error);
  }
}

/**
 * Render main popup view
 */
async function renderMain() {
  currentView = 'main';

  const remainingBriefs = getRemainingBriefs(currentProfile);
  const planName = currentProfile?.subscription_plan || 'free';
  const isQuotaExceeded = remainingBriefs === 0 && planName === 'free';

  app.innerHTML = `
    <div class="popup-container">
      <!-- Header -->
      <div class="header">
        <div class="header-content">
          <h1>Brief Pro</h1>
          <div class="user-info">
            <span class="email">${currentUser}</span>
            <span class="plan-badge ${planName}">${planName.toUpperCase()}</span>
          </div>
        </div>
        <button id="menu-btn" class="menu-btn" title="Settings">⋮</button>
      </div>

      <!-- Quota warning -->
      ${isQuotaExceeded ? `
        <div class="quota-warning">
          <p>🔒 You've reached your free quota (5 briefs/month)</p>
          <button id="upgrade-btn" class="btn btn-sm btn-upgrade">Upgrade to Pro</button>
        </div>
      ` : remainingBriefs !== Infinity ? `
        <div class="quota-info">
          <small>${remainingBriefs} briefs remaining this month</small>
        </div>
      ` : ''}

      <!-- Tabs -->
      <div class="tabs">
        <button class="tab-btn active" data-tab="meetings">
          📅 Upcoming (${upcomingMeetings.length})
        </button>
        <button class="tab-btn" data-tab="briefs">
          📋 Briefs (${cachedBriefs.length})
        </button>
      </div>

      <!-- Meetings tab -->
      <div id="meetings-tab" class="tab-content active">
        ${upcomingMeetings.length === 0 ? `
          <div class="empty-state">
            <p>No upcoming meetings in the next 4 hours</p>
          </div>
        ` : `
          <div class="meetings-list">
            ${upcomingMeetings.map((meeting, idx) => `
              <div class="meeting-card" data-index="${idx}">
                <div class="meeting-header">
                  <h3>${meeting.summary}</h3>
                  <span class="time">${formatTime(meeting.start.dateTime)}</span>
                </div>
                <div class="meeting-details">
                  <small>${meeting.attendees?.length || 0} attendees</small>
                </div>
                <button class="btn btn-brief" data-meeting-idx="${idx}">
                  Generate Brief
                </button>
              </div>
            `).join('')}
          </div>
        `}
      </div>

      <!-- Briefs tab -->
      <div id="briefs-tab" class="tab-content">
        ${cachedBriefs.length === 0 ? `
          <div class="empty-state">
            <p>No cached briefs yet</p>
          </div>
        ` : `
          <div class="briefs-list">
            ${cachedBriefs.map((brief, idx) => `
              <div class="brief-card" data-index="${idx}">
                <h3>${brief.title}</h3>
                <div class="brief-section">
                  <strong>Attendees:</strong>
                  <small>${brief.attendees.join(', ')}</small>
                </div>
                <div class="brief-section">
                  <strong>Objectives:</strong>
                  <small>${brief.objectives.join(', ')}</small>
                </div>
                <div class="brief-actions">
                  <button class="btn btn-sm btn-export" data-brief-idx="${idx}" data-platform="slack">
                    Slack
                  </button>
                  <button class="btn btn-sm btn-export" data-brief-idx="${idx}" data-platform="notion">
                    Notion
                  </button>
                  <button class="btn btn-sm btn-delete" data-brief-idx="${idx}">
                    Delete
                  </button>
                </div>
              </div>
            `).join('')}
          </div>
        `}
      </div>
    </div>

    <!-- Settings menu (hidden) -->
    <div id="settings-menu" class="settings-menu" style="display: none;">
      <button id="webhooks-btn" class="menu-item">🔗 Webhook URLs</button>
      <button id="clear-cache-btn" class="menu-item">🗑️ Clear cache</button>
      <button id="manage-plan-btn" class="menu-item">💳 Manage plan</button>
      <button id="signout-btn" class="menu-item danger">🚪 Sign out</button>
    </div>
  `;

  // Attach event listeners
  attachEventListeners();
}

/**
 * Attach event listeners
 */
function attachEventListeners() {
  // Menu toggle
  const menuBtn = document.getElementById('menu-btn');
  const settingsMenu = document.getElementById('settings-menu');
  menuBtn?.addEventListener('click', () => {
    settingsMenu.style.display = settingsMenu.style.display === 'none' ? 'block' : 'none';
  });

  // Tab switching
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
      document.querySelectorAll('.tab-content').forEach((t) => t.classList.remove('active'));

      e.target.classList.add('active');
      const tabName = e.target.dataset.tab;
      document.getElementById(`${tabName}-tab`).classList.add('active');
    });
  });

  // Generate brief buttons
  document.querySelectorAll('.btn-brief').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      const idx = e.target.dataset.meetingIdx;
      handleGenerateBrief(upcomingMeetings[idx]);
    });
  });

  // Export buttons
  document.querySelectorAll('.btn-export').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      const idx = e.target.dataset.briefIdx;
      const platform = e.target.dataset.platform;
      handleExportBrief(cachedBriefs[idx], platform);
    });
  });

  // Delete buttons
  document.querySelectorAll('.btn-delete').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      const idx = e.target.dataset.briefIdx;
      handleDeleteBrief(idx);
    });
  });

  // Menu items
  document.getElementById('webhooks-btn')?.addEventListener('click', showWebhookConfig);
  document.getElementById('clear-cache-btn')?.addEventListener('click', handleClearCache);
  document.getElementById('manage-plan-btn')?.addEventListener('click', handleManagePlan);
  document.getElementById('signout-btn')?.addEventListener('click', handleSignOut);
  document.getElementById('upgrade-btn')?.addEventListener('click', handleManagePlan);
}

/**
 * Generate brief for meeting
 */
async function handleGenerateBrief(meeting) {
  try {
    const canGenerate = await canGenerateBrief(currentProfile);
    if (!canGenerate) {
      alert('You\'ve reached your quota. Upgrade to Pro for unlimited briefs.');
      await renderMain();
      return;
    }

    // Get tab content
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    const tabResponse = await chrome.runtime.sendMessage({
      type: 'GET_TAB_CONTENT',
    });

    // Get relevant emails
    const token = await getOAuthToken();
    const attendees = getEventAttendees(meeting);
    const emails = await searchByAttendees(token, attendees, meeting.summary);

    // Generate brief
    const briefResponse = await chrome.runtime.sendMessage({
      type: 'GENERATE_BRIEF',
      meeting,
      emails,
      tabContent: tabResponse.content,
    });

    if (briefResponse.success) {
      const brief = briefResponse.brief;

      // Cache brief
      await chrome.runtime.sendMessage({
        type: 'CACHE_BRIEF',
        brief,
      });

      // Show brief
      await renderBriefDetail(brief);
      
      // Reload briefs
      await loadMeetingsAndBriefs();
    }
  } catch (error) {
    console.error('Error generating brief:', error);
    alert('Failed to generate brief. Please try again.');
  }
}

/**
 * Render brief detail view
 */
async function renderBriefDetail(brief) {
  currentView = 'brief-detail';
  app.innerHTML = `
    <div class="brief-detail">
      <button class="btn-back" id="back-btn">← Back</button>
      
      <h2>${brief.title}</h2>
      
      <div class="brief-section">
        <h3>Attendees</h3>
        <div class="attendees-list">
          ${brief.attendees.map((a) => `<span class="attendee-tag">${a}</span>`).join('')}
        </div>
      </div>

      <div class="brief-section">
        <h3>Objectives</h3>
        <ul>
          ${brief.objectives.map((obj) => `<li>${obj}</li>`).join('')}
        </ul>
      </div>

      <div class="brief-section">
        <h3>Context</h3>
        <p>${brief.context}</p>
      </div>

      <div class="brief-section">
        <h3>Action Items</h3>
        <ul>
          ${brief.action_items.map((item) => `<li>${item}</li>`).join('')}
        </ul>
      </div>

      <div class="export-actions">
        <button class="btn btn-export-action" id="export-slack">📤 Export to Slack</button>
        <button class="btn btn-export-action" id="export-notion">📤 Export to Notion</button>
      </div>
    </div>
  `;

  document.getElementById('back-btn').addEventListener('click', renderMain);
  
  document.getElementById('export-slack').addEventListener('click', () => {
    handleExportBrief(brief, 'slack');
  });

  document.getElementById('export-notion').addEventListener('click', () => {
    handleExportBrief(brief, 'notion');
  });
}

/**
 * Export brief to Slack or Notion
 */
async function handleExportBrief(brief, platform) {
  try {
    const webhookUrls = await chrome.storage.sync.get('webhookUrls');
    const urls = webhookUrls.webhookUrls || {};
    const webhookUrl = urls[platform];

    if (!webhookUrl) {
      alert(`Please configure your ${platform} webhook URL in settings.`);
      showWebhookConfig();
      return;
    }

    await chrome.runtime.sendMessage({
      type: 'EXPORT_BRIEF',
      brief,
      platform,
      webhookUrl,
    });

    alert(`Brief exported to ${platform}!`);
  } catch (error) {
    console.error('Export error:', error);
    alert('Export failed. Please try again.');
  }
}

/**
 * Delete brief
 */
async function handleDeleteBrief(index) {
  cachedBriefs.splice(index, 1);
  await chrome.storage.local.set({ cachedBriefs });
  await renderMain();
}

/**
 * Show webhook configuration
 */
async function showWebhookConfig() {
  const webhookUrls = await chrome.storage.sync.get('webhookUrls');
  const urls = webhookUrls.webhookUrls || {};

  const slackUrl = prompt('Enter your Slack webhook URL:', urls.slack || '');
  if (slackUrl) {
    urls.slack = slackUrl;
  }

  const notionUrl = prompt('Enter your Notion database API key:', urls.notion || '');
  if (notionUrl) {
    urls.notion = notionUrl;
  }

  await chrome.storage.sync.set({ webhookUrls: urls });
  alert('Webhook URLs saved!');
}

/**
 * Clear cache
 */
async function handleClearCache() {
  if (confirm('Clear all cached briefs and meeting data?')) {
    await chrome.runtime.sendMessage({
      type: 'CLEAR_CACHE',
    });
    cachedBriefs = [];
    upcomingMeetings = [];
    alert('Cache cleared!');
    await renderMain();
  }
}

/**
 * Manage plan
 */
async function handleManagePlan() {
  const checkoutUrl = `${process.env.VERCEL_BASE_URL}/api/checkout?userId=${currentProfile.id}`;
  chrome.tabs.create({ url: checkoutUrl });
}

/**
 * Sign out
 */
async function handleSignOut() {
  if (confirm('Sign out of Meeting Brief Pro?')) {
    const token = await getOAuthToken();
    if (token) {
      chrome.identity.removeCachedAuthToken({ token });
    }
    await chrome.storage.sync.clear();
    await chrome.storage.local.clear();
    currentUser = null;
    currentProfile = null;
    await initialize();
  }
}

/**
 * Render error
 */
async function renderError(message) {
  app.innerHTML = `
    <div class="error-container">
      <div class="error-card">
        <h2>⚠️ Error</h2>
        <p>${message}</p>
        <button id="retry-btn" class="btn btn-primary">Retry</button>
      </div>
    </div>
  `;
  document.getElementById('retry-btn').addEventListener('click', initialize);
}

/**
 * Format time helper
 */
function formatTime(dateTime) {
  const date = new Date(dateTime);
  return date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
}

// Initialize on load
initialize();
