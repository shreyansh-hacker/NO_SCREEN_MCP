# Deployment Guide — GitHub & Vercel

## GitHub Branching Strategy
- Repository: `https://github.com/shreyansh-hacker/NO_SCREEN_MCP`
- Feature Branch: `feat/railpilot-foundation-admin`
- Main Branch: Preserved untouched until review.

## Vercel Deployment
1. Connect the GitHub repository `shreyansh-hacker/NO_SCREEN_MCP` in the Vercel Dashboard.
2. In Project Settings, configure:
   - **Framework Preset**: Next.js
   - **Root Directory**: `frontend` (or root with `vercel.json`)
   - **Build Command**: `npm run build`
   - **Output Directory**: `.next`
3. Configure the required environment variables in the Vercel Dashboard under **Settings -> Environment Variables**.
4. Deploy a **Preview Deployment** from the `feat/railpilot-foundation-admin` branch to verify:
   - Frontend and Admin Portal load properly.
   - Zero-Screen Traveller showcase operates cleanly.
   - No API secrets are exposed in browser network inspection.
