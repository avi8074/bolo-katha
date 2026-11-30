# Bolo Katha - submission links

Theme: **Livelihoods and small business**. Telugu-first web prototype for the Scaler x Wispr Flow Build for Bharat hackathon.

1. **Public code:** https://github.com/avi8074/bolo-katha
2. **YouTube demo (unlisted, 2:07):** https://youtu.be/m0o8oVEVcWo
3. **Pitch PDF:** [View or download](output/pdf/bolo-katha-pitch.pdf)
4. **Optional live prototype:** https://avi8074.github.io/bolo-katha/

## Reproducible startup

```sh
git clone https://github.com/avi8074/bolo-katha.git
cd bolo-katha
docker compose up --build
```

Open http://localhost:3000. No `.env`, API key or account is required. First build needs internet for dependencies and images. Mic access uses localhost or HTTPS; language support depends on the browser and device.

## Verification evidence

- [Linux CI verification and deployment](https://github.com/avi8074/bolo-katha/actions/runs/46465651018): clean checkout, npm ci, 28 ledger/parser tests, production build, Docker Compose startup on port 3000 without secrets, and Pages deployment all passed.
- Local Chrome browser checks passed for the 360px layout, purchase/payment math, persistence, undo, ambiguous names, receipts, countdown gating/cancellation, spoken customer choice, microphone denial and unavailable recognition/TTS.
- The pitch has eight slides with extractable text. The published video duration is 126.7 seconds, and playback was verified.

## Prototype disclosures

The video uses clearly labeled sample input to demonstrate the functioning ledger. Automated speech checks simulate browser-service events. Neither establishes real Telugu recognition or noisy-counter accuracy. The app supports live browser recognition on compatible devices and editable external dictation, with an audio-processing disclosure.

Accounts are synthetic. WhatsApp sending remains a merchant-confirmed handoff, and UPI receipts do not verify payment. Market sizes, pilot metrics and price are hypotheses, not achieved results. Wispr Flow can support the building/dictation workflow; this app does not use the Wispr MCP as a transcription API.

The competition form has **not** been submitted. Submit once after reviewing these artifacts.
