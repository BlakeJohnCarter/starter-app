#!/usr/bin/env node
// Writes .env.local from the running local Supabase stack. `npm run env:local`.
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';

const s = JSON.parse(execFileSync('npx', ['supabase', 'status', '-o', 'json'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }));
writeFileSync('.env.local', `VITE_SUPABASE_URL=${s.API_URL}\nVITE_SUPABASE_PUBLISHABLE_KEY=${s.PUBLISHABLE_KEY ?? s.ANON_KEY}\n`);
console.log('Wrote .env.local for', s.API_URL);
