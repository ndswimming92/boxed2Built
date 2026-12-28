# Christmas snow

Light snow falls on the public site and piles up along the bottom of the screen.
Visitors tap falling snowflakes to build a snowman: six catches finish him, and
then he waves, wears a tool belt and says something when tapped.

**It runs Dec 1 through Jan 6 every year, by itself.** There is nothing to switch
on. Outside those dates nothing extra is downloaded.

## Where it shows

| Pages | What happens |
|---|---|
| Home, services, about, gallery, news, store and the rest of the public site | Snow is on |
| Contact, booking, gift cards, request lookup, unsubscribe | Snow stays off unless the visitor taps the button there |
| Admin, customer portal, invoice payment, QR and referral links | Never shown |

It also clears away while someone is typing, has the cart open, has the homepage
quote form on screen, or is at the very bottom of a page where the footer links are.

## The visitor's on/off button

The snowflake button in the bottom left turns it on or off for that person only.
Their browser remembers the choice, and their snowman. People whose device is set
to reduce motion start with it off.

## Changing it

- Dates, page lists and everything the snowman says: `src/utils/holidayTheme.ts`
- How much snow, how fast, how deep: the constants in `src/components/holiday/SnowCanvas.tsx`
- To remove it: delete `<HolidayTheme />` from `src/components/AppShell.tsx`

Google Analytics records `holiday_snow_toggle` (with `on` or `off`) and
`holiday_snowman_built`.
