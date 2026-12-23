---
version: 1
slug: "src-app-page-tsx"
primary_target: "src/app/page.tsx"
related_targets: ["server/emails.ts","src/components/Hero.tsx"]
---

# Surface: event home page (src/app/page.tsx), with portal pages and emails inheriting the world

Scope: replacement world for the whole guest-facing site (home, invite, ticket, survey shells, staff chrome by tokens) and the email template. The invitation card itself (InvitationCard, server/card.ts, public/email/invitation-template.jpg) is out of scope until the user approves a preview PNG.
Mode: Persuade (home), Operate (staff/check-in inherit tokens only).
Audience: invited iMET staff on phones; HR on laptops.
Job: know when/where/what to wear, find the way to the ballroom, see the 2026 awards, open the personal invitation.
Constraints: emails pictures-free and web-font-free (tests enforce); time 6.00 pm to 11.30 pm; dress code black, red (burgundy) and gold; route "to be confirmed with the hotel".

## Direction contract

THESIS: The website is the ballroom's LED wall at hand size: cut crystal on pure black with clean gold Jost capitals, the same lockup as the room. It refuses the category default of a burgundy-velvet, serif-script gala page and the generic dark landing page with glowing cards.

OWN-WORLD: Pure #000 ground; photographic cut-crystal clusters with ruby stones bleeding in from one edge; gold foil (#e6cd8c to #a88433) only on EXCELLENCE and the slanted 2026 tag; champagne (#dccfa8) light capitals widely tracked; ivory (#e0dccf) reading text; gold hairline rules and twin diagonal hairlines; thin gold line icons in gold rings; white iMET mark with coral dot. No panels, no blur, no rounded cards.

STORY: The guest sees the event exactly as the room will look, reads date, time and venue at once, learns the dress code and the route up to Level 22, scans the 19 awards, and opens their personal invitation.

FIRST VIEWPORT: LED-wall composition: crystal cluster filling the left ~40% full-bleed; right column holds iMET mark, IMPERIAL (light) / EXCELLENCE (gold, bold) / AWARDS & GALA + slanted 2026 tag, then the tracked gold date line and venue line with a gold diamond, then primary action "Open your invitation" (gold) and "Add to calendar"; twin gold diagonal hairlines across the bottom-right corner.

FORM: Pinned whole by the user's brand artwork. seed: none (pinned) "use this images as a theme and do the branding in our website" / "make sure to use the provided crystal desing as its part of the theme"

FINISH: "unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance"

Signature interaction: crystal reveal intro (mark and crystal light fade up; one click to enter); light glints travelling across the crystal cluster on scroll-in.
