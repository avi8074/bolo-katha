# Bolo Katha

A Telugu-first voice ledger prototype for the Scaler x Wispr Flow **Build for Bharat** hackathon. Track a purchase and partial payment, review the arithmetic, and prepare a customer receipt.

**[Try the live app](https://avi8074.github.io/bolo-katha/)** · **[Watch the 2:07 demo](https://youtu.be/m0o8oVEVcWo)** · **[Pitch PDF](output/pdf/bolo-katha-pitch.pdf)** · **[Submission links](SUBMISSION.md)**

**Theme:** Livelihoods and small business. **Status:** working prototype with synthetic customer accounts. No API keys, paid AI services, account creation, or environment file required to start.

## Start with Docker

```sh
docker compose up --build
```

Open **http://localhost:3000**. The main application is served on port 3000, not an Nginx default page. A multi-stage Node 24 / Nginx image builds and serves the static application. First build needs internet to download images and npm packages. Docker Compose startup without secrets passed on GitHub's Linux runner on November 30, 2026: [verification run](https://github.com/avi8074/bolo-katha/actions/runs/46465651018). Docker was not installed on the local Windows development machine.

## Start without Docker

Install Node.js 24 and npm, then:

```sh
npm ci
npm run dev
```

Production build and preview:

```sh
npm run build
npm run preview
```

For a fresh-clone check, clone the public repository, change into it, run `docker compose up --build`, and open http://localhost:3000. No `.env` file is required; `.env.example` documents this.

## Try the complete flow

1. The app opens in Telugu with six synthetic customer accounts. Use the language switch for English.
2. Tap a **labeled sample command**, type in the transcript field, or use the mic. Samples are not live speech.
3. Example: `సురేష్ ఖాతాలో 260 కాదు 240 రాయి, 100 నగదు ఇచ్చారు`.
4. Review purchase **INR 240**, cash **INR 100**, net credit **INR 140**, and balance **INR 1,140**, starting from INR 1,000.
5. Tap Confirm & save. Typed, sample, and speech with unavailable confidence require explicit confirmation.
6. Undo within 15 seconds to add a reversal and restore the balance.
7. Try `అమీనా 300 నగదు ఇచ్చారు` (Amina becomes INR 150), `రమేష్ ఖాతాలో 100 రాయి` (choose the correct Ramesh), and `సురేష్ బాకీ ఎంత` (balance query).
8. Open the share icon to prepare a statement. Optionally enter your merchant UPI ID under Settings. Choose the recipient and send within WhatsApp yourself. Opening a receipt does not send it or record a payment.

English examples: `Suresh credit 240, 100 cash`, `Amina paid 300`, `Ramesh credit 100`, `Suresh balance`, `Suresh WhatsApp receipt`. Supported short control commands include `confirm`, `cancel`, `undo`, `సరే`, `వద్దు`, and `తప్పు`.

## Voice and privacy

- Live speech uses the browser's `SpeechRecognition` / `webkitSpeechRecognition`, configured for `te-IN` or `en-IN`. The displayed language is selected, not automatically detected.
- Before the first mic session, the app explains that the browser may send audio to its speech provider. Bolo Katha itself neither records nor uploads raw audio. Recognition may require internet. Availability, Telugu support and accent accuracy depend on browser/device/provider.
- Use Chrome on localhost or an HTTPS deployment. A phone loading an HTTP LAN address may not receive microphone access. Docker serves the UI over HTTP; use localhost for evaluation or add HTTPS for remote voice testing.
- Live speech reported above 0.70 confidence, with a unique customer and valid amounts, starts a cancellable four-second review countdown. Confidence is not a calibrated financial-accuracy guarantee. Missing/zero confidence requires explicit confirmation; low confidence requires retry or reviewed manual input.
- Browser speech synthesis uses installed voices. If no Telugu voice exists, the app says so and uses visual confirmation. Silent mode suppresses readback.
- The animated listening bars indicate listening state, not measured audio amplitude. The prototype does not claim acoustic noise suppression, sound-level analysis, automatic language detection or universal dialect recognition.
- Wispr Flow can dictate into the editable transcript field or the developer's editor. **There is no Wispr API/MCP transcription integration and no claim that this code was authored by voice.**
- All sample names, opening balances and entries are synthetic. No phone numbers are seeded. Use sample data, not real customer financial information, for public demonstrations.

## Ledger design

`src/ledger.ts` owns integer-paise accounting, an append-only transaction/reversal journal, persistence checks and receipts. `src/parser.ts` implements the supported command grammar. `src/App.tsx` connects a deterministic UI reducer to the speech boundary in `src/speech.ts`.

Storage key: `bolo-katha.ledger.v1`. Each entry includes customer ID, intent, recognized item descriptions, purchase/cash/net amounts, selected language, transcript, source, confidence when available, timestamp and transaction ID. Money is never computed by an AI model. Overpayments remain customer advances.

Unknown customers, ambiguous names, missing amounts, unsupported commands, multiple unclear amounts and values outside INR 1-25,000 never silently change a balance. Item quantities are not prices. The parser supports common numeric Telugu/English phrases and explicit corrections, not arbitrary conversation. Item descriptions are included only when recognized; the app does not invent unit prices, tax details or a tax invoice.

Changes persist before the screen announces success. Storage failures leave the balance unchanged. Invalid stored data is copied to a timestamped recovery key before sample accounts appear. If recovery cannot be preserved, saving stays disabled. Settings can export the journal as JSON. Clearing browser storage removes the ledger. Export/import restoration and multi-device synchronization are outside this prototype.

## Checks

```sh
npm test
npm run build
```

Browser checks use an installed Chrome and a running server:

```sh
npm run dev
# In a second terminal:
npm run test:ui
```

`npm run test:ui` tests the 360px layout, save/undo/persistence, ambiguous names, receipts, confidence gating, countdown cancellation, spoken choice, permission denial and unavailable speech/TTS. Speech-service events are simulated at the browser boundary. These checks do **not** measure acoustic accuracy or actual Telugu transcription quality. Browser artifacts are written to `output/playwright/`.

## Submission assets

- `output/pdf/bolo-katha-pitch.pdf`: eight text-readable slides covering problem, users, dependencies, fallbacks, launch and proposed metrics.
- `output/pdf/bolo-katha-pitch.txt`: extracted PDF text for accessibility and judging review.
- [Published demo](https://youtu.be/m0o8oVEVcWo): 2:07 actual-app recording with labeled sample input. Local recording output is generated under `output/demo/` by `npm run demo`.
- `docs/demo-script.md`: narration and honest demonstration instructions.
- `docs/submission-checklist.md`: required artifacts and verification limitations.

The supplied submission deadline is November 30, 2026, 11:59 pm IST. Market sizes and cash-flow claims supplied in the idea are unverified estimates, not measured results. The 500-store / 90-day pilot is a proposal, not an existing deployment. The INR 99/month price is a future validation experiment; this hackathon build has no live billing.

## Optional free deployment

After signing into a Cloudflare account with Pages enabled:

```sh
npx wrangler login
npm run deploy
```

Use a unique Cloudflare Pages project name if `bolo-katha` is already taken. Authentication and hosting account availability are external requirements. Static hosting uses no paid model or server subscription. If browser speech becomes unavailable or costly, manual entry and local accounting remain usable. Google Fonts is optional presentation styling; system fonts remain the fallback.
