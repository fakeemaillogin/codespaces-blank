/**
 * Gmail API helper - fetch relevant email threads
 */

export async function searchGmailThreads(token, query, maxResults = 5) {
  try {
    // Search for messages
    const searchResponse = await fetch(
      `https://www.googleapis.com/gmail/v1/users/me/messages?` +
      `q=${encodeURIComponent(query)}&` +
      `maxResults=${maxResults}`,
      {
        headers: { Authorization: `Bearer ${token}` },
      }
    );

    if (!searchResponse.ok) {
      throw new Error(`Gmail search error: ${searchResponse.status}`);
    }

    const searchData = await searchResponse.json();
    const messageIds = (searchData.messages || []).map((m) => m.id);

    // Fetch full message details
    const messages = await Promise.all(
      messageIds.map((id) => getMessageDetails(token, id))
    );

    return messages.filter(Boolean);
  } catch (error) {
    console.error('Error searching Gmail threads:', error);
    return [];
  }
}

/**
 * Get full message details
 */
async function getMessageDetails(token, messageId) {
  try {
    const response = await fetch(
      `https://www.googleapis.com/gmail/v1/users/me/messages/${messageId}`,
      {
        headers: { Authorization: `Bearer ${token}` },
      }
    );

    if (!response.ok) {
      throw new Error(`Gmail get message error: ${response.status}`);
    }

    const data = await response.json();
    return {
      id: messageId,
      headers: data.payload.headers,
      snippet: data.snippet,
      body: extractMessageBody(data.payload),
    };
  } catch (error) {
    console.error('Error fetching message details:', error);
    return null;
  }
}

/**
 * Extract message body from payload
 */
function extractMessageBody(payload) {
  if (payload.parts) {
    const part = payload.parts.find((p) => p.mimeType === 'text/plain');
    if (part && part.body.data) {
      return Buffer.from(part.body.data, 'base64').toString('utf-8');
    }
  }
  if (payload.body?.data) {
    return Buffer.from(payload.body.data, 'base64').toString('utf-8');
  }
  return '';
}

/**
 * Search for emails by attendees and subject
 */
export async function searchByAttendees(token, attendees, subject) {
  const queries = [
    `subject:${subject}`,
    ...attendees.map((email) => `from:${email} OR to:${email}`),
  ];

  const query = queries.join(' ');
  return await searchGmailThreads(token, query, 5);
}
