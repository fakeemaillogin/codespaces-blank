/**
 * Vercel Edge Function: /api/export-log
 * Logs brief exports to Supabase
 */

import { createClient } from '@supabase/supabase-js';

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
    const { briefId, platform, success, userId } = await request.json();

    // Log export event
    const { error } = await supabase.from('exports').insert([
      {
        brief_id: briefId,
        platform,
        success,
        user_id: userId,
        created_at: new Date().toISOString(),
      },
    ]);

    if (error) {
      throw new Error(`Insert error: ${error.message}`);
    }

    return new Response(JSON.stringify({ logged: true }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('Export log error:', error);
    return new Response(
      JSON.stringify({ error: 'Failed to log export', details: error.message }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
}
