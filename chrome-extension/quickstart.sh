#!/bin/bash
# Quick Start Script for Meeting Brief Pro

set -e

echo "🚀 Meeting Brief Pro - Quick Setup"
echo "=================================="
echo ""

# Check prerequisites
echo "✓ Checking prerequisites..."

if ! command -v node &> /dev/null; then
    echo "❌ Node.js is not installed. Please install Node.js 18+"
    exit 1
fi

if ! command -v npm &> /dev/null; then
    echo "❌ npm is not installed."
    exit 1
fi

echo "✓ Node.js $(node --version) found"
echo "✓ npm $(npm --version) found"
echo ""

# Install dependencies
echo "📦 Installing dependencies..."
npm install

# Create env file
if [ ! -f .env ]; then
    echo "📝 Creating .env file from template..."
    cp .env.example .env
    echo "⚠️  Please edit .env with your credentials:"
    echo ""
    echo "Required:"
    echo "  - GOOGLE_CLIENT_ID (from Google Cloud Console)"
    echo "  - SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_KEY"
    echo "  - OPENAI_API_KEY (from OpenAI)"
    echo "  - STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET, STRIPE_PRICE_*"
    echo ""
    echo "Open .env and add your credentials, then run:"
    echo "  npm run vercel:dev"
else
    echo "✓ .env file already exists"
fi

echo ""
echo "✓ Setup complete!"
echo ""
echo "Next steps:"
echo "1. Edit .env with your credentials"
echo "2. Run: npm run vercel:dev"
echo "3. Open chrome://extensions"
echo "4. Enable 'Developer mode'"
echo "5. Click 'Load unpacked' and select this directory"
echo ""
echo "For more info, see README.md"
