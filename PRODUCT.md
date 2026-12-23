# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
- **Guests:** iMET (Imperial EduTech) staff invited to the Imperial Excellence Awards & Gala 2026. They open the site from an emailed link, mostly on phones, to see the evening's details, open their personal invitation card and show its QR pass at the entrance.
- **HR / event team:** manage the guest list, send invitations and reminder emails, check guests in at the door (offline-capable scanner), run the post-event survey and publish award winners, from the staff dashboard.

## Product Purpose
The single home of the gala: tell every invited guest where and when to be, give each a personal invitation card with a QR pass, and give HR the tools to run invitations, attendance, surveys and the follow-up. Success is every guest arriving with their pass ready and HR checking them in without friction.

## Positioning
The event's own site, carrying the same Crystal artwork as the room itself (LED wall, pillars, photo backdrop, signage), so the website, emails, invitation and the ballroom read as one event.

## Operating Context
- Event: Saturday 9 January 2027, 6.00 pm to 11.30 pm, Celestine Ballroom, Level 22, Cinnamon Life at City of Dreams, No. 01, Justice Akbar Mawatha, Colombo 02. Times are Sri Lanka time.
- Route on the night: arrive at Cinnamon Life, take the lifts to Level 22, check in at the reception desk (show QR, collect table number), photo wall, then the ballroom. The hotel has still to confirm the route.
- Dress code: the evening's colours, black, red (burgundy) and gold.
- Emails are read in Outlook, which blocks pictures from outside senders: emails carry no pictures or web fonts.
- Hosted on AWS (S3 + CloudFront, Lambda, DynamoDB, SES) at awards.imet.lk.

## Capabilities and Constraints
- No RSVP: every invited guest is expected; guests cannot decline in the system.
- Only HR marks attendance. Not checked in by 02:00 on 10 January = Absent.
- The invitation card (PDF and on-page card) only changes after the user approves a preview image.
- Award categories for 2026 are fixed (19, listed in src/lib/event.ts); winners are published by HR after the night.

## Brand Commitments
- Crystal look (E:\AwardImet, "Look 3 of 4: Crystal"): "Cut crystal, like the award itself, with the clean gold capitals of last year." Black ground, gold capitals in Jost (two weights), cut crystal with ruby accents.
- The white iMET mark with its coral full stop sits on every piece (source: design/imet-logo.png).
- Lockup: IMPERIAL (light) / EXCELLENCE (bold, gold) / AWARDS & GALA with the slanted gold 2026 tag.

## Evidence on Hand
- Crystal artwork: E:\AwardImet\Look_3_Crystal_*.jpg (overview, LED wall, pillars, invitation, reminder, route card, direction sign, photo backdrop).
- 2025 gala photographs by Candid Essence (public/gallery).
- No testimonials, sponsors or speakers: do not invent them.

## Product Principles
- One event, one look: the site, emails and card must match the room.
- Practical first: date, time, place, route and the QR pass are findable within seconds on a phone.
- Personal and private: passes and invitation links belong to one guest.
- Works at the door: the check-in and the guest's pass must work offline.

## Accessibility & Inclusion
Readable on phones in a dark ballroom foyer; respect reduced motion; WCAG AA contrast for text.
