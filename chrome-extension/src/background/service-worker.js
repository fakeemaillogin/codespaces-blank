/**
 * Service Worker (MV3 Module)
 * Handles OAuth, calendar polling, message routing, and background orchestration
 */

import { getCalendarEvents } from '../utils/calendar.js';
import { getOAuthToken } from '../utils/oauth.js';
import { getStoredProfile, syncProfile } from '../utils/supabase.js';

const POLLING_INTERVAL_MINUTES = 5;
const MEETING_LOOKAHEAD_HOURS = 4;

// Initialize on install
chrome.runtime.onInstalled.addListener(async (details) => {
  if (details.reason === 'install') {
    // Open onboarding page
    chrome.tabs.create({ url: 'src/popup/onboarding.html' });
  }
});

// Setup polling alarm
chrome.alarms.create('pollCalendar', { periodInMinutes: POLLING_INTERVAL_MINUTES });

// Handle alarm for calendar polling
chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === 'pollCalendar') {
    await pollUpcomingMeetings();
  }
});

/**
 * Poll for upcoming meetings and update cached list
 */
async function pollUpcomingMeetings() {
  try {
    const token = await getOAuthToken();
    if (!token) {
      console.log('No OAuth token available for polling');
      return;
    }

    const events = await getCalendarEvents(token, MEETING_LOOKAHEAD_HOURS);
    const storedMeetings = await chrome.storage.local.get('upcomingMeetings');
    
    // Store upcoming meetings in local cache
    await chrome.storage.local.set({
      upcomingMeetings: events,
      lastPolled: new Date().toISOString(),
    });

    console.log(`Polled ${events.length} upcoming meetings`);
  } catch (error) {
    console.error('Error polling calendar:', error);
  }
}

/**
 * Message routing from popup and content script
 */
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  (async () => {
    try {
      switch (message.type) {
        case 'GET_OAUTH_TOKEN':
          const token = await getOAuthToken();
          sendResponse({ success: true, token });
          break;

        case 'GET_CALENDAR_EVENTS':
          const calendarToken = await getOAuthToken();
          const events = await getCalendarEvents(calendarToken, MEETING_LOOKAHEAD_HOURS);
          sendResponse({ success: true, events });
          break;

        case 'GET_USER_PROFILE':
          const profile = await getStoredProfile();
          sendResponse({ success: true, profile });
          break;

        case 'SYNC_PROFILE':
          await syncProfile(message.email);
          const updatedProfile = await getStoredProfile();
          sendResponse({ success: true, profile: updatedProfile });
          break;

        case 'POLL_MEETINGS':
          await pollUpcomingMeetings();
          sendResponse({ success: true });
          break;

        case 'GET_TAB_CONTENT':
          const tabContent = await captureTabContent(sender.tab.id);
          sendResponse({ success: true, content: tabContent });
          break;

        case 'GENERATE_BRIEF':
          const brief = await generateBrief(message.meeting, message.emails, message.tabContent);
          sendResponse({ success: true, brief });
          break;

        case 'CACHE_BRIEF':
          await cacheBrief(message.brief);
          sendResponse({ success: true });
          break;

        case 'GET_CACHED_BRIEFS':
          const briefs = await getCachedBriefs();
          sendResponse({ success: true, briefs });
          break;

        case 'EXPORT_BRIEF':
          await exportBrief(message.brief, message.platform, message.webhookUrl);
          sendResponse({ success: true });
          break;

        default:
          sendResponse({ success: false, error: 'Unknown message type' });
      }
    } catch (error) {
      console.error('Error handling message:', error);
      sendResponse({ success: false, error: error.message });
    }
  })();

  return true; // Allow async response
});

/**
 * Capture active tab content using scripting API
 */
async function captureTabContent(tabId) {
  try {
    const results = await chrome.scripting.executeScript({
      target: { tabId },
      function: () => {
        const text = document.body.innerText;
        return text.substring(0, 5000); // Limit to first 5000 characters
      },
    });
    return results[0]?.result || '';
  } catch (error) {
    console.error('Error capturing tab content:', error);
    return '';
  }
}

/**
 * Call Vercel /summarize endpoint
 */
async function generateBrief(meeting, emails, tabContent) {
  try {
    const response = await fetch(`${process.env.VERCEL_BASE_URL}/api/summarize`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        meeting,
        emails,
        tabContent,
      }),
    });

    if (!response.ok) {
      throw new Error(`API error: ${response.status}`);
    }

    const brief = await response.json();
    return brief;
  } catch (error) {
    console.error('Error generating brief:', error);
    throw error;
  }
}

/**
 * Cache brief in chrome.storage.local with LRU eviction (cap 20)
 */
async function cacheBrief(brief) {
  try {
    const stored = await chrome.storage.local.get('cachedBriefs');
    let briefs = stored.cachedBriefs || [];

    // Add new brief
    briefs.unshift({
      ...brief,
      cachedAt: new Date().toISOString(),
    });

    // LRU trim to 20
    if (briefs.length > 20) {
      briefs = briefs.slice(0, 20);
    }

    await chrome.storage.local.set({ cachedBriefs: briefs });
  } catch (error) {
    console.error('Error caching brief:', error);
  }
}

/**
 * Get cached briefs from storage
 */
async function getCachedBriefs() {
  try {
    const stored = await chrome.storage.local.get('cachedBriefs');
    return stored.cachedBriefs || [];
  } catch (error) {
    console.error('Error retrieving cached briefs:', error);
    return [];
  }
}

/**
 * Export brief to Slack or Notion
 */
async function exportBrief(brief, platform, webhookUrl) {
  try {
    let payload;

    if (platform === 'slack') {
      payload = {
        text: `📋 *${brief.title}*`,
        blocks: [
          {
            type: 'section',
            text: { type: 'mrkdwn', text: `*${brief.title}*` },
          },
          {
            type: 'section',
            text: {
              type: 'mrkdwn',
              text: `*Attendees:* ${brief.attendees.join(', ')}\n*Context:* ${brief.context}`,
            },
          },
          {
            type: 'section',
            text: {
              type: 'mrkdwn',
              text: `*Objectives:*\n${brief.objectives.map((o) => `• ${o}`).join('\n')}`,
            },
          },
          {
            type: 'section',
            text: {
              type: 'mrkdwn',
              text: `*Action Items:*\n${brief.action_items.map((a) => `• ${a}`).join('\n')}`,
            },
          },
        ],
      };
    } else if (platform === 'notion') {
      payload = {
        parent: { database_id: webhookUrl },
        properties: {
          Title: { title: [{ text: { content: brief.title } }] },
          Attendees: {
            rich_text: [{ text: { content: brief.attendees.join(', ') } }],
          },
          Context: { rich_text: [{ text: { content: brief.context } }] },
          Objectives: {
            rich_text: [{ text: { content: brief.objectives.join('\n') } }],
          },
          'Action Items': {
            rich_text: [{ text: { content: brief.action_items.join('\n') } }],
          },
        },
      };
    }

    const exportResponse = await fetch(webhookUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });

    if (!exportResponse.ok) {
      throw new Error(`Export failed: ${exportResponse.status}`);
    }

    // Log export to Supabase
    await fetch(`${process.env.VERCEL_BASE_URL}/api/export-log`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        briefId: brief.id,
        platform,
        success: true,
      }),
    });
  } catch (error) {
    console.error('Error exporting brief:', error);
    throw error;
  }
}

// Initial poll on service worker startup
pollUpcomingMeetings().catch(console.error);
