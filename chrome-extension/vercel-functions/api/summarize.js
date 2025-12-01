/**
 * Vercel Edge Function: /api/summarize
 * Receives meeting context and calls OpenAI gpt-4o-mini for summarization
 */

import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_KEY
);

const OPENAI_API_KEY = process.env.OPENAI_API_KEY;
const OPENAI_MODEL = 'gpt-4o-mini';

export const config = {
  runtime: 'edge',
};

/**
 * Main handler
 */
export default async function handler(request) {
  if (request.method !== 'POST') {
    return new Response(JSON.stringify({ error: 'Method not allowed' }), {
      status: 405,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  try {
    const { meeting, emails, tabContent } = await request.json();

    // Validate input
    if (!meeting || !meeting.summary) {
      return new Response(
        JSON.stringify({ error: 'Invalid meeting data' }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      );
    }

    // Prepare context for OpenAI
    const context = prepareContext(meeting, emails, tabContent);

    // Call OpenAI
    const brief = await callOpenAI(context);

    // Validate response
    if (!validateBrief(brief)) {
      return new Response(
        JSON.stringify({
          error: 'Invalid response from AI',
          fallback: createFallbackBrief(meeting),
        }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      );
    }

    return new Response(JSON.stringify(brief), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('Summarization error:', error);
    return new Response(
      JSON.stringify({ error: 'Internal server error', details: error.message }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
}

/**
 * Prepare context string for OpenAI
 */
function prepareContext(meeting, emails, tabContent) {
  let context = `Meeting: ${meeting.summary}\n`;
  context += `Date: ${new Date(meeting.start.dateTime).toLocaleString()}\n`;
  context += `Duration: ${meeting.duration || 60} minutes\n`;

  if (meeting.attendees?.length) {
    context += `Attendees: ${meeting.attendees.map((a) => a.email).join(', ')}\n`;
  }

  if (meeting.description) {
    context += `Description: ${meeting.description}\n`;
  }

  if (emails?.length) {
    context += '\n--- Relevant Emails ---\n';
    emails.forEach((email, idx) => {
      context += `Email ${idx + 1}:\n`;
      context += `Subject: ${email.headers.find((h) => h.name === 'Subject')?.value || 'N/A'}\n`;
      context += `Preview: ${email.snippet}\n\n`;
    });
  }

  if (tabContent) {
    context += `\n--- Active Tab Content (first 1000 chars) ---\n${tabContent.substring(0, 1000)}\n`;
  }

  return context;
}

/**
 * Call OpenAI API for summarization
 */
async function callOpenAI(context) {
  const prompt = `You are a meeting prep assistant. Analyze the provided meeting context and generate a concise briefing.

Return a valid JSON object with EXACTLY these fields:
{
  "title": "Meeting title (string)",
  "objectives": ["objective 1", "objective 2", ...],
  "attendees": ["email@example.com", ...],
  "context": "Brief summary of the context (2-3 sentences)",
  "action_items": ["action 1", "action 2", ...]
}

Meeting Context:
${context}

Respond with ONLY valid JSON, no markdown formatting.`;

  try {
    const response = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${OPENAI_API_KEY}`,
      },
      body: JSON.stringify({
        model: OPENAI_MODEL,
        messages: [
          {
            role: 'user',
            content: prompt,
          },
        ],
        temperature: 0.7,
        max_tokens: 1000,
      }),
    });

    if (!response.ok) {
      throw new Error(`OpenAI API error: ${response.status}`);
    }

    const data = await response.json();
    const content = data.choices[0].message.content;

    // Parse JSON response
    const brief = JSON.parse(content);

    // Add metadata
    brief.id = `brief_${Date.now()}`;
    brief.createdAt = new Date().toISOString();

    return brief;
  } catch (error) {
    console.error('OpenAI call error:', error);
    throw error;
  }
}

/**
 * Validate brief structure
 */
function validateBrief(brief) {
  return (
    brief &&
    typeof brief.title === 'string' &&
    Array.isArray(brief.objectives) &&
    Array.isArray(brief.attendees) &&
    typeof brief.context === 'string' &&
    Array.isArray(brief.action_items)
  );
}

/**
 * Create fallback brief if AI parsing fails
 */
function createFallbackBrief(meeting) {
  return {
    id: `brief_${Date.now()}`,
    title: meeting.summary,
    objectives: ['Review meeting agenda', 'Prepare questions or discussion points'],
    attendees: meeting.attendees?.map((a) => a.email) || [],
    context: 'Unable to generate AI summary. Please review meeting details above.',
    action_items: ['Join meeting on time', 'Have required materials ready'],
    createdAt: new Date().toISOString(),
  };
}
