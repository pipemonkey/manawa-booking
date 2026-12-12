# Project Specification: Manawa Lakeside Booking System

## 1. Overview & Context
- **Property:** Manawa Lakeside (พูลวิลล่าส่วนตัว ริมเขื่อนป่าสักชลสิทธิ์ จ.ลพบุรี) — Single property, family-run.
- **Scale:** ~10 customer inquiries/week.
- **Primary Goal (MVP):** Internal tool for parents/admins embedded inside LINE OA (via LINE LIFF) to eliminate manual calculation errors and double-booking conflicts.
- **Repository Policy:** Public GitHub Repo. Strictly NO hardcoded secrets, bank account numbers, or customer PII in code.

## 2. Recommended Tech Stack
- **Frontend & API:** Next.js (App Router), TypeScript, Tailwind CSS
- **Deployment / Hosting:** Cloudflare Workers (via `@opennextjs/cloudflare` adapter — Free Tier, commercial-use allowed, auto-deploy via GitHub)
- **Integration:** LINE LIFF SDK (`@line/liff`)
- **Database & Auth:** Supabase (PostgreSQL with Row Level Security)
- **Brand Palette:**
  - Primary Dark Green: `#132E25`
  - Cream / Off-white Background: `#F5F3EE`
  - Olive Accent (Buttons): `#6B7A3B`

## 3. Business & Pricing Rules (2026 Launch Promo)
- **Capacity:** Base rate covers up to 12 guests (max ~16–17 guests).
- **Check-in / Check-out:** Check-in 15:00 / Check-out 11:00.
- **Nightly Rates:**
  - Sun–Thu: `13,900` THB/night (Normal: 17,900)
  - Fri–Sat & Public Holidays: `16,900` THB/night (Normal: 20,900)
  - New Year Festival (Dec 30 – Jan 3): `19,900` THB/night (Normal: 23,900)
- **Extra Guests:**
  - Adults (18+) + Kids (6–17) count toward the 12-guest base quota.
  - Guests exceeding 12: `+900` THB / person / night.
  - Kids under 6 years old: Free (do not count toward quota, but record headcount).
- **Multi-night Discount:**
  - Stay 2+ consecutive nights: `-2,000` THB total discount.
  - Exception: Does NOT apply if the stay includes public holidays, long weekends, or festival dates.

## 4. Feature Roadmap
### Phase 1: MVP (Priority — Build First)
1. **Availability & Price Calculator (`/calculator`):**
   - Inputs: Check-in date, Check-out date, Adults (18+), Kids (6–17), Kids (<6).
   - Output: Availability status (Available / Booked + suggest nearby available dates), Total Price with itemized breakdown.
   - Actions: One-click "Copy Master Text" (Thai summary ready to paste into LINE OA chat), and "Create Booking" pre-filled with calculator data.
2. **Admin Calendar & Booking List (`/admin`):**
   - Protected by LINE LIFF login + Admin LINE User ID whitelist check.
   - Views: Monthly Calendar view (color-coded by payment status) + Excel-like Table/List view.
   - Booking Fields: Guest Name, Phone, Check-in/out, Guest counts, Payment Status (`pending_deposit`, `deposit_paid`, `fully_paid`, `cancelled`), Special Requests (tags/list), Remarks.

### Phase 2: Customer-Facing & Automation
- Public read-only availability & price checker with CTA button redirecting to LINE OA / Facebook Page.
- Pre-arrival message templates (nearby attractions, remaining balance reminder, security deposit).

### Phase 3: Side Projects (Creative / Guest Experience)
- **Brand Book (`/welcome`):** Brand story, house rules, Google Maps review link, nearby attractions map/list (สะพานผุด, นิวซีแลนด์เมืองไทย, วัดอินทร์อัมพวัน, Donkey Cafe, อ่างเก็บน้ำมวกเหล็ก, เขื่อนป่าสักฯ, น้ำตกเจ็ดสาวน้อย, สะพานรถไฟโคกสลุง).
- **Game Master:** Interactive spinning wheel, spin-the-bottle, and card/fortune draw.
- **Auto Welcome Card:** Input guest name -> auto-generate downloadable welcome image.
- **Analytics Dashboard:** Monthly occupancy and revenue summary.