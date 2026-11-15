---
title: AdRunners admin guide
blurb: Prices, the rate card, areas, staff access, search pages, the academy and the deck.
audience: admin
sort: 2
---
## Getting started as an Admin {#getting-started}
> kind: start
> blurb: What only an Admin does.

An Admin has every staff page plus **Settings**, **Academy setup** and **Investor deck**. Every change in **Settings** is in the audit log at the bottom of that page.

## Prices and the rate card {#settings}
> blurb: What the calculator and the estimates use.

1. Open **Settings**. Change a value and press **Save** beside it.
2. The **Rate card** holds the print price per piece and the multipliers for colour, sides, paper, quantity breaks and frequency.
3. Runs: the advertiser slots per run, the day of the month a run goes out and how many months are planned ahead.
4. Payments: the HST rate, the days a quote can be paid, when the one reminder goes, the Finance refund limit and the version of the advertising terms. Change the terms version whenever the terms page changes.
5. Artwork: the days before a run when artwork is due, and the smallest image size for print.
6. Card payments switch on once the Stripe keys are on the server. Until then the pay page asks the advertiser to reply for another way to pay.

> Watch out: An estimate is only as right as the rate card. Change a price only when the new price is agreed.

## Areas and households {#areas}
> blurb: Fill in households only from a named source.

1. Under **Areas**, fill in **Households** and **Houses** for each area.
2. Always fill in **Source of the figures**, for example a census table. A figure without a source is never shown to advertisers.

## Staff access {#staff}
> blurb: People and roles live in the Almash hub.

1. People and roles are managed in the Almash hub.
2. Under **Staff**, **Switch off** ends that person's AdRunners session at once. **Switch on** gives it back.

## Search pages and places {#seo}
> blurb: Google Search Console and the places behind the search pages.

1. Open **SEO** and press **Connect Google Search Console**. Once connected, the site reads clicks, searches and index coverage once a day and sends the sitemap.
2. **Index coverage** shows what Google says about each page. **Pages worth writing again** lists pages close to page one, or shown often and rarely clicked.
3. **Places** lists Ontario's municipalities. A search page for a place is shown to search engines only when a delivery area serves it and the place has a population and coordinates with their source. Fill in the **Population**, **Latitude**, **Longitude** and the source, then press **Save**.
4. **Disconnect Google** stops the daily reads.

## Logs, the academy and the deck {#logs}
> blurb: Problems, training and investors.

1. **Logs** shows the latest activity, **Problem reports**, **Errors in the browser** and the **Email outbox**. Press **Mark fixed** when a report is fixed.
2. **Academy setup** sets the pass mark (80% by default) and the gate, shows everyone's **Progress** and lets you edit a lesson or a question (**Save lesson**, **Save question**).
3. **Investor deck** shows the slides and the **Investor updates** written from each release note.

## If something goes wrong {#trouble}
> kind: reference

| What you see | What to do |
| --- | --- |
| "The database vault is not available here" on **SEO** | Connect Google on the Almash server, not on a test copy |
| Google no longer accepts the connection | Press **Connect Google Search Console** again and leave the Search Console box ticked |
| A place page is not in search | It needs a delivery area and its population and coordinates with a source |
| A staff member still sees AdRunners after leaving | Press **Switch off** under **Staff**; their session ends at once |
| An estimate looks wrong | Check the **Rate card** and the audit log for a recent change |
| A refund waits under **Approvals** | Approve it if you did not ask for it; the person who asked cannot |
| "Card payments are not switched on yet" on the pay page | The Stripe keys are not on the server yet (owner steps) |
