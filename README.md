# Wack Something

A photo-customizable 5×5 whack-a-mole arcade game built with React + Vite + TypeScript.
Optimized for web browsers and also builds a Capacitor Android app.

Developed by **PRAKALP STUDIOS**.

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Local dev server on port 5180 |
| `npm run build` | Type-check + production website build into `dist/` |
| `npm run preview` | Preview the built website |
| `npm test` | Run unit tests |
| `npm run build:android` | Build with relative paths for Capacitor |
| `npm run android:sync` | Build for Android and sync the Capacitor project |
| `npm run android:apk` | Build and assemble a debug APK |

## Deploying

Deploy to any static hosting provider (Vercel, Netlify, Cloudflare Pages, GitHub Pages):

- **Build command:** `npm run build`
- **Output directory:** `dist`

## Features

- 5×5 grid (25 holes) whack-a-mole game with dynamic difficulty ramp
- Custom photo mole option with client-side cropping and local persistence
- Full Screen mode toggle
- Sound effects via Web Audio API and haptic vibration feedback
- High score tracking stored in local storage
