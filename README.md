# Church Welfare

A small web app for a church welfare group:

- **Members (church register)** – contact details, date of birth, marital status and wedding date,
  occupation, emergency contact, church membership and baptism dates, ministries/tags, and whether
  the person is in the **welfare scheme**. Church members outside the scheme are kept on the register
  but owe no contributions and can't open bereavement cases.
- **Families** – link spouses, children and other relatives on a member's page (each with a role).
- **Home cell groups** – groups with a leader, meeting day, time and place; add or move members,
  take attendance at each meeting, see each member's recent attendance, email the group or copy
  its phone numbers, and find active members who aren't in a group yet.
- **Monthly payments** – record contributions (one or several months at once), see a 12‑month
  paid/unpaid grid per member, outstanding balances, and a monthly report of who has / hasn't paid.
- **Bereavements** – when a member loses a loved one, open a case (deceased, relationship, date)
  and add each expense (coffin, transport, food…) with its cost. Total per case is calculated.
- **Expenses** – every expense from the fund, filterable by date and type, with totals by type.
- **Volunteers** – a volunteer register (skills, availability), ministry teams with their positions,
  a rota (one date or weekly), reminders before someone serves, and served/absent tracking so you can
  see each volunteer's participation.
- **Events** – a calendar of services, conferences, weddings and other events; registration for
  members (from their portal) and guests (with a public link and QR code), fees paid in cash or online,
  check-in at the door, and rooms that can't be double-booked, with bookings for meetings and practices.
- **Messages** – bulk SMS and email to everyone, the welfare scheme, a cell group, a ministry team,
  an event's guests or a tag, sent now or scheduled; announcements on the member portal; and automatic
  follow-ups (welcome, birthdays, anniversaries, missed cell meetings, event and serving reminders).
- **Dashboard** – members, this month's collection, who hasn't paid, the fund balance, birthdays and
  wedding anniversaries in the next 30 days, cell group coverage, and what's coming up.
- **Settings** – church name, currency, default contribution, expense types, relationships,
  admin accounts, password change, CSV export (opens in Excel).

## Running it

Requires Node.js 22 or newer and a Supabase project (the app uses its Postgres database).

1. In Supabase: **Connect** → **Connection string** → **Transaction pooler** (port 6543).
2. Create `.env.local` (see `.env.example`) with that string, your database password filled in:
   ```bash
   DATABASE_URL=postgresql://postgres.xxxx:[YOUR-PASSWORD]@aws-0-xx.pooler.supabase.com:6543/postgres
   ```
3. Create the tables, then start the app:
   ```bash
   npm install
   npm run db:migrate   # safe to run again after updates
   npm run build
   npm run start        # http://localhost:3000
   ```

For development with live reload use `npm run dev`.

On first visit you'll be asked to create the first administrator account.

## Member portal

Members can be registered two ways:

- **By an admin** (Members → Register member). The member's page shows their QR code and a one-time
  **setup code** under **Member portal**. Use **Send by SMS** / **Send by WhatsApp** (opens your phone's
  messaging app with the link and code filled in) or **Copy message**. The member opens the link,
  enters the setup code and creates their own PIN.
- **By themselves** at `/join` (the link and a printable QR are in Settings). They choose their own PIN,
  and appear under Members → **Sign-ups waiting** until an admin approves them.

Scanning the QR opens `/m/<code>`. After entering their PIN, the member sees their balance, a
12-month paid/unpaid grid and their payment history, and can pay online. They also see their cell
group (with the leader's number) and family, and can update their own contact details. Church members
who aren't in the welfare scheme see **Join the welfare scheme** instead of their contributions; their
request appears under Members → **Waiting for approval**, and enrolling them starts their
contributions from that month. Five wrong PINs (or setup
codes) lock the portal for 15 minutes. **Reset PIN** clears a forgotten PIN and gives a new setup code
to send; **Issue new QR code** replaces a lost card.

Set **Settings → Member portal address** to the public address of the app so QR codes work on
members' phones (by default they use whatever address the admin is browsing on), and set
**Country calling code** (e.g. 251) so WhatsApp can reach local numbers like 0911….

### Online payments (Stripe)

Add to `.env.local` and restart:

```bash
STRIPE_SECRET_KEY=sk_live_...        # or sk_test_... while testing
STRIPE_WEBHOOK_SECRET=whsec_...
```

Set the currency in Settings to a 3-letter code (USD, GBP, …). In the Stripe dashboard, add a webhook
endpoint `https://<your address>/api/stripe/webhook` for the events `checkout.session.completed` and
`checkout.session.async_payment_succeeded`. Paid months are recorded automatically with method
"Online (card)". To test locally: `stripe listen --forward-to localhost:3000/api/stripe/webhook`.

## Messages

Messages are written under **Messages → New message**, or from the *Message team*, *Message
registrants* and *Send message* buttons on teams, events and members. `{first_name}`, `{name}` and
`{church}` are filled in for each person.

Without an SMS or email service, nothing is sent automatically and nothing costs money: each message
waits under **Send by hand** with the list of numbers or addresses, a *Send* link per person (on a
phone) and the text to copy. To send automatically, add to `.env.local` and restart:

```bash
# SMS through Twilio (charged per message by Twilio)
TWILIO_ACCOUNT_SID=AC...
TWILIO_AUTH_TOKEN=...
TWILIO_FROM=+15551234567      # your Twilio number, or a Messaging Service SID (MG...)

# Email through Resend (free tier available); EMAIL_FROM must be on a domain verified in Resend
RESEND_API_KEY=re_...
EMAIL_FROM="Grace Chapel <office@gracechapel.org>"
```

Set **Settings → Country calling code** so local numbers (0911…) can be texted.

**Scheduled messages and follow-ups** go out when an admin opens the dashboard or Messages. To send
them on time even when no one is using the app, set `CRON_SECRET` and have a scheduler call
`GET /api/cron` every 15 minutes with the header `Authorization: Bearer <CRON_SECRET>`. On Vercel,
add a `vercel.json` with `{"crons":[{"path":"/api/cron","schedule":"*/15 * * * *"}]}` (it sends the
header itself); elsewhere use any cron service, e.g.
`curl -H "Authorization: Bearer $CRON_SECRET" https://<your address>/api/cron`.

**Automatic follow-ups** (Messages → Automatic follow-ups) each reach a person once per occasion,
and only for things that happen after the follow-up was created.

## Events

Events with **registration** turned on appear on members' portal pages, and get a public link and QR
code (on the event page) for guests. With a fee and online payments on (see Stripe above), people pay
when they register; the same Stripe webhook records it. Payments in cash are recorded on the event
page. Event money is tracked per event and is not part of the welfare fund balance.

## Data & backup

All data is in your Supabase Postgres database; the schema is in `db/schema.sql`. What Supabase backs
up depends on your plan (see **Database → Backups** in the dashboard), so also download the CSV
exports in Settings (they open in Excel) from time to time.

Row level security is turned on for every table with no policies, so Supabase's public Data API
(anon / authenticated keys) can't read them; only the app, connecting with the database password, can.

### Moving from the old SQLite version

Earlier versions stored everything in `data/welfare.db`. To copy it into Supabase once:

```bash
npm run db:migrate
npm run db:import-sqlite          # or: npm run db:import-sqlite path/to/welfare.db
```

It refuses to run if the Supabase tables already hold data. Admins and members sign in again
afterwards; passwords, PINs and QR codes carry over.
