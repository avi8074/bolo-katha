# Submission checklist

## Required

- Public GitHub repository containing source, lockfile, Dockerfile, docker-compose.yml, .env.example and README.
- Fresh clone: `docker compose up --build` opens the Bolo Katha main screen at http://localhost:3000 with no keys or .env.
- YouTube demo: public or unlisted, no more than three minutes, actual working application. Keep sample/simulated input explicitly labeled.
- Pitch PDF: problem/solution, audience, dependencies and cost/failure fallbacks, launch plan. Text must extract correctly.
- Optional live HTTPS link: verify it opens the app. Do not submit an unclaimed temporary link that will expire.

## Accuracy of submission claims

- All customer data are synthetic.
- Browser boundary tests simulate recognition events; they do not prove real Telugu or noisy-counter accuracy.
- Wispr Flow can support dictation while building. Its MCP is not a speech-to-text API for this application.
- The proposed 500-shop pilot, market figures, collection improvements and INR 99/month price are hypotheses, not traction.
- Automatic WhatsApp sending, payment reconciliation, tax invoices, cloud backup and universal dialect support are not implemented.
- A friend or evaluator should still perform a fresh-clone Docker run on their machine.
- Docker Compose startup without secrets passed on GitHub's Linux runner: https://github.com/avi8074/bolo-katha/actions/runs/46465651018. The local Windows development machine has no Docker executable.

No competition form is submitted automatically.

## Published artifacts

- Code: https://github.com/avi8074/bolo-katha
- Demo (unlisted, 2:07): https://youtu.be/m0o8oVEVcWo
- Pitch: https://github.com/avi8074/bolo-katha/blob/main/output/pdf/bolo-katha-pitch.pdf
- Live HTTPS prototype: https://avi8074.github.io/bolo-katha/
