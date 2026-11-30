"""Generate a text-readable, eight-slide hackathon pitch PDF with ReportLab."""
from pathlib import Path
from reportlab.pdfgen import canvas
from reportlab.lib.colors import HexColor
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from pypdf import PdfReader

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'output' / 'pdf'
OUT.mkdir(parents=True, exist_ok=True)
FONTS = Path('C:/Windows/Fonts')
if (FONTS / 'arial.ttf').exists():
    pdfmetrics.registerFont(TTFont('Body', str(FONTS / 'arial.ttf')))
    pdfmetrics.registerFont(TTFont('Bold', str(FONTS / 'arialbd.ttf')))
else:
    pdfmetrics.registerFont(TTFont('Body', '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'))
    pdfmetrics.registerFont(TTFont('Bold', '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'))

W, H = 960, 540
GREEN, CREAM, MUTED, GOLD = '#184F3C', '#F8F7F0', '#6F7D6B', '#DDB478'
pdf = canvas.Canvas(str(OUT / 'bolo-katha-pitch.pdf'), pagesize=(W, H))
pdf.setTitle('Bolo Katha - Telugu voice ledger | Scaler x Wispr Flow')
pdf.setAuthor('Bolo Katha')

def text(x, y, value, size=18, color=GREEN, bold=False):
    pdf.setFillColor(HexColor(color))
    pdf.setFont('Bold' if bold else 'Body', size)
    pdf.drawString(x, y, value)

def wrapped(x, y, value, width=790, size=19, leading=29, color=GREEN, bold=False):
    words, line = value.split(), ''
    for word in words:
        attempt = (line + ' ' + word).strip()
        if pdfmetrics.stringWidth(attempt, 'Bold' if bold else 'Body', size) > width and line:
            text(x, y, line, size, color, bold)
            y -= leading
            line = word
        else:
            line = attempt
    if line:
        text(x, y, line, size, color, bold)
        y -= leading
    return y

def base(number, label, title):
    pdf.setFillColor(HexColor(CREAM))
    pdf.rect(0, 0, W, H, fill=1, stroke=0)
    text(52, 494, 'Bolo Katha', 15, bold=True)
    text(52, 437, label.upper(), 10, MUTED, True)
    wrapped(52, 385, title, size=34, leading=42, bold=True)
    pdf.setStrokeColor(HexColor('#DEE3D5'))
    pdf.line(52, 48, 908, 48)
    text(52, 29, 'SCALER x WISPR FLOW  /  LIVELIHOODS AND SMALL BUSINESS  /  PROTOTYPE', 8, MUTED)
    text(885, 29, f'{number:02}', 10, MUTED)

def point(y, title, body, width=800):
    text(55, y, title, 19, bold=True)
    return wrapped(55, y - 27, body, width=width, size=15, leading=22, color=MUTED) - 15

base(1, 'Telugu-first voice ledger', 'A shopkeeper speaks.\nThe ledger keeps up.'.replace('\n', ' '))
wrapped(55, 288, 'Record a customer purchase and partial payment in one short command. Review the amounts, save, and prepare a transparent receipt.', width=610, size=23, leading=34)
pdf.setFillColor(HexColor(GREEN))
pdf.roundRect(55, 114, 850, 75, 9, fill=1, stroke=0)
text(78, 157, 'INR 1,000 opening + INR 240 purchase - INR 100 cash', 21, CREAM)
text(78, 128, '= INR 1,140 outstanding', 21, GOLD, True)
pdf.showPage()

base(2, 'Problem', 'The rush-hour entry is easy to lose.')
y = point(298, 'Hands are occupied at the counter', 'Shopkeepers weigh goods, pack bags and handle cash while regular customers buy on credit.')
y = point(y, 'Paper and memory leave gaps', 'Missed purchases and under-recorded partial payments make month-end reconciliation and customer conversations harder.')
point(y, 'The first user', 'A Telugu-speaking owner of a kirana, bakery or neighbourhood general store with an Android smartphone.')
pdf.showPage()

base(3, 'Solution', 'One command, one review, one entry.')
y = point(298, 'Speak in Telugu with familiar English terms', 'Name the customer, the purchase total and any cash received. Supported corrections replace the earlier amount.')
y = point(y, 'Review the actual arithmetic', 'Separate purchase and payment amounts. Spoken or visual confirmation shows the new balance. Silent mode protects counter privacy.')
point(y, 'Keep a receipt and a way back', 'Review a WhatsApp statement before sending. Undo within 15 seconds adds a reversal rather than deleting history.')
pdf.showPage()

base(4, 'Who benefits', 'Start with five nearby stores.')
text(55, 296, '5', 68, bold=True)
text(205, 296, '20', 68, bold=True)
text(400, 296, '500', 68, bold=True)
text(55, 260, 'initial pilot target', 14, MUTED)
text(205, 260, 'first paying users target', 14, MUTED)
text(400, 260, 'stores in a proposed 90-day pilot', 14, MUTED)
wrapped(55, 202, 'Broader opportunity: neighbourhood merchants who extend informal credit, plus households that need a clear shared account history.', size=18, leading=28)
wrapped(55, 123, 'Founder estimates of 12-13 million stores, 8-10 million smartphone-owning shopkeepers and 100+ million households are unverified. Categories overlap. They are not a measured serviceable market.', size=13, leading=20, color=MUTED)
pdf.showPage()

base(5, 'Dependencies and fallback', 'The demo starts without a secret key.')
rows = [
    ('Speech to text', 'Browser speech recognition; Telugu availability and network needs vary.', 'Editable transcript and labeled sample commands.'),
    ('Understanding', 'Local rules parse supported Telugu / English commands. No LLM calls.', 'Ambiguous names or amounts require clarification.'),
    ('Readback', 'Browser speech synthesis uses installed device voices.', 'Visual confirmation and silent mode when Telugu voice is absent.'),
    ('Storage and sharing', 'Local storage; optional WhatsApp and merchant UPI handoff.', 'JSON export; receipt text can be copied. No payment verification.'),
]
y = 301
for label, dependency, fallback in rows:
    text(55, y, label, 15, bold=True)
    wrapped(232, y, dependency, width=665, size=14, leading=20)
    wrapped(232, y-40, fallback, width=665, size=12, leading=18, color=MUTED)
    y -= 60
wrapped(55, 65, 'If speech services change or become costly, text entry and the local ledger remain usable. Wispr Flow supports the building/dictation workflow; its MCP is not the app speech engine.', size=10, leading=14, color=MUTED)
pdf.showPage()

base(6, 'Trust and limitations', 'A wrong balance breaks the habit.')
y = point(298, 'Financial checks happen before saving', 'Resolve a unique customer; validate each amount from INR 1 to INR 25,000; use integer paise; prevent duplicate saves.')
y = point(y, 'Confidence never proves correctness', 'Only eligible live speech can start a four-second countdown. Missing confidence requires explicit confirmation. Low confidence requires retry or manual review.')
point(y, 'Prototype limits are visible', 'Synthetic accounts, no cloud backup, no universal dialect support. Noisy-counter accuracy, sub-six-second logging and real collections impact remain unmeasured.')
pdf.showPage()

base(7, 'Launch and revenue', 'Win one market lane before a city.')
y = point(298, 'Days 1-7: five shops, in person', 'Observe real counter work with consent. Measure first-pass transaction accuracy, logging time and corrections against their current method.')
y = point(y, 'Then: twenty merchants through referrals', 'Offer a short assisted trial and revisit at closing time. Reach more owners through local merchant groups and wholesalers after reliability improves.')
point(y, 'Price is an experiment', 'Test INR 99 per shop per month for ongoing ledger use and collection workflow. No paid users or checkout are claimed. Production billing follows validation.')
pdf.showPage()

base(8, 'Pilot targets, not achieved results', 'Retention matters after the first demo.')
y = point(298, 'Habit: 65% day-60 weekly retention', 'Define retained as active on at least 3 of days 54-60. Track the share of retained shops logging 20+ voice entries per active day.')
y = point(y, 'Reliability: >90% first-pass transaction accuracy', 'Count exact customer, intent and amounts before edits or undo. Target median logging time below 6 seconds. Separately audit incorrect committed entries.')
point(y, 'Collections: 25% faster, 50% fewer disputes', 'Compare purchase-to-settlement time and disputes per 100 settled accounts against a baseline. Requires consenting shops and actual collections data.')
pdf.showPage()
pdf.save()

reader = PdfReader(OUT / 'bolo-katha-pitch.pdf')
assert len(reader.pages) == 8
all_text = '\n\n'.join(page.extract_text() for page in reader.pages)
assert all(len(page.extract_text()) > 150 for page in reader.pages)
assert all(term.lower() in all_text.lower() for term in ['Problem', 'Dependencies', 'unverified', '90%', 'INR 1,140'])
(OUT / 'bolo-katha-pitch.txt').write_text(all_text, encoding='utf-8')
print('Created 8 text-readable slides:', OUT / 'bolo-katha-pitch.pdf')
