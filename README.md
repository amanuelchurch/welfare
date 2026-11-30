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
- **Dashboard** – members, this month's collection, who hasn't paid, the fund balance, birthdays and
  wedding anniversaries in the next 30 days, and cell group coverage.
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
group (with the leader's number) and family, and can update their own contact details. Five wrong PINs (or setup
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
