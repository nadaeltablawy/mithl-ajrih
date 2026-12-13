# Mithl Ajrih (مثلُ أجرِه)

**Fund a cooked iftar for fasting people in under a minute, and see the photo when it's delivered.**

> قال رسول الله ﷺ: «مَن فطَّر صائمًا كان له مثلُ أجرِه، غيرَ أنَّه لا يَنقُصُ مِن أجرِ الصائمِ شيئًا»
> "Whoever gives iftar to a fasting person will have the same reward as them, without reducing the fasting person's reward at all." (At-Tirmidhi, Ibn Majah)

- **Live demo:** https://mithl-ajrih.replit.app
- **Demo video:** https://youtu.be/xxMJDIpRp60
- Built for LaunchGood's **BuildGood Ramadan Global Buildathon** (Social Good track)

## The problem
Every Ramadan evening, charities and community kitchens race to feed fasting people before Maghrib. Today this runs on phone calls and WhatsApp. Charities don't know if meals will be funded in time, restaurants can't cook without a confirmed, paid order, and donors rarely see where their iftar went.

## How it works
1. **A charity asks.** It posts tonight's need: how many meals, where, and which nearby restaurant.
2. **A restaurant accepts.** It confirms it can cook within its daily capacity.
3. **Donors fund.** No account needed. Any amount, from one meal to the whole iftar, optionally on behalf of a loved one.
4. **The restaurant cooks and delivers.** Partial funding is supported, and it uploads a photo at delivery.
5. **The charity confirms receipt.** The donor sees the full timeline: funded → cooking → delivered → received.

## Try it (about 3 minutes, no sign-up)
Each browser gets its own private demo request.
1. Open the app → **I'm a restaurant** → **Try demo restaurant** → **Accept**.
2. **Continue as donor →** choose trays → **Confirm demo payment**.
3. **Continue as restaurant →** **Start cooking** (or **Close funding & prepare**) → **Use sample meal photo** → **Mark delivered**.
4. **Continue as charity →** **Confirm received** → **See the donor's timeline →**.

## Key features
- Three separate role spaces: donor, charity, restaurant
- Restaurant menus (1 to 3 iftar meals with prices) and daily capacity limits
- Partial funding with "Close funding & prepare"; the funding cutoff is 2 hours before iftar
- Photo proof of delivery and charity confirmation
- Private dedications ("on behalf of my parents", "a loved one who has passed away")
- Per-visitor demo isolation and a restaurant switcher in demo mode

## Built with
Replit (React + Tailwind, Express, PostgreSQL + Drizzle, Zod, OpenAPI codegen). AI help from Claude and ChatGPT for product requirements, design review and testing. Demo video made with Clueso. Fonts: Reem Kufi, Amiri, Inter.

## Notes
All charities, restaurants and orders are fictional. Payments are simulated, and meal images are illustrative.

## What's next
Pilot with real charities and restaurants in Cairo, integrate a payment provider, verify organizations, and let charities report delivery issues.
