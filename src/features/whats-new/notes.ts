import type { ReleaseNote } from '@almash/kit/whatsnew'

// What staff see once after a release (newest by date). Add a note when a release changes what staff do; the id is unique.
export const STAFF_NOTES: ReleaseNote[] = [
  { release: 'p2027-01-02-partners-signers', date: '2027-01-02', summary: 'A document to sign is followed up by itself, and the people who work with us are greeted on holidays.',
    items: [
      'Operations, Sales and Admins: who has not signed a document gets a reminder after 2, 5 and 10 days. After that you get a To do to call. It closes when they sign.',
      'Admins: on a holiday, distributors, referral partners and suppliers get the words of the day too, without a code.'
    ] },
  { release: 'p2027-01-02-problems-photos', date: '2027-01-02', summary: 'Today and tomorrow on Overview, problems step by step, and steps you can undo.',
    items: [
      'Operations and Admins: Overview shows what starts and ends today and tomorrow, and who works each route.',
      'Operations and Admins: give a problem a status and notes, and keep the advertiser and the distributor up to date in your own words.',
      'Operations and Admins: undo the last step of a slot, or give it its real day, under History. Nobody is told unless you tick the box.',
      'Operations: distributors can pick many photos at once from their phone. The route says which ones came from the gallery.',
      'Admins: program terms for distributors wait as a draft under Updated terms. Nothing is sent until you publish them.',
      'Admins: choose how long order files are kept in Settings. Nothing is deleted until you confirm the list.'
    ] },
  { release: 'p2027-01-02-promo-calendar', date: '2027-01-02', summary: 'A calendar for sale and event emails, and phone numbers by role.',
    items: [
      'Sales and Admins: Promo calendar, under Growth, shows every greeting, sale and event email with its words and how many people get it. Plan one there. It goes out only after an Admin approves it.',
      "Finance and Operations: a customer's phone number shows its last four digits, unless the record is yours or on your run. Call still works. Show the number shows it and writes down who asked.",
      'Admins: people can ask for an email about new run dates. It is off. Switch it on in Settings when our web address and mailing address are set.',
      'Everybody: reviews you published show on the website and in the app, without a name.'
    ] },
  { release: 'p2027-01-02-money', date: '2027-01-02', summary: 'One payout run, monthly statements, expenses with receipts, and the margin of each run.',
    items: [
      'Finance and Admins: Payout run shows everybody we owe on one page. An Admin approves it once. Each payout is then sent and recorded as before.',
      'Finance and Admins: Statements has one page for each distributor and month. Approve it, and the distributor gets it by email with a PDF.',
      'Finance and Admins: Expenses keeps each cost with its receipt, who paid and whether they are paid back. It goes in the books by itself.',
      'Finance and Admins: Money in and margin shows money in, cost and margin for each month and each run.',
      'Everybody: the saving steps on the website now show what a quote gives, never more.'
    ] },
  { release: 'p2027-01-02-people', date: '2027-01-02', summary: 'New leads go out in turns, and one answer can go to several people.',
    items: [
      'Sales: somebody who bought before goes to their own salesperson first, then to everybody in Sales, then to the Admins.',
      'Sales: a lead you took opens again when nothing was done in two hours of the day. A call, an email or a note keeps it yours.',
      'Sales and Operations: Unanswered has Write one answer. You see who gets what before it goes, and who is left out and why.',
      'Sales and Operations: an answer to your email opens a To do for you at once. In the app you can email from the advertiser and the slot request too.',
      'Sales: a missed call from a new number becomes a lead, once for each number.',
      'Everybody: on Monday morning you get last week in numbers for your role.',
      'Admins: press Mark as a test on a request you made yourself. It leaves every count, alert and report.'
    ] },
  { release: 'p2027-01-02-look', date: '2027-01-02', summary: 'The app looks the same on every staff page, and on/off buttons answer every press.',
    items: [
      'Everybody: each page of the app opens with its name, its state and the numbers that matter.',
      'Everybody: on a phone, the back arrow of a conversation in the Inbox returns to the list.',
      'Everybody: an on/off button works again as soon as it shows its new word.',
      'Finance: the Reconciliation tab of the app is now called Match bank, so its name fits.',
      'Admins: Settings in the app is in sections. Press one to open it.'
    ] },
  { release: 'p2027-01-02-today', date: '2027-01-02', summary: 'Overview has a new look, and Guide me shows more of your work.',
    items: [
      'Everybody: Overview opens with what waits for you, one tile for each list. Press a tile to open it.',
      'Everybody: on a phone, press anywhere on a card in a list to open it.',
      'Operations: Guide me shows how to plan a run, give out a route, check the photos and order the prints.',
      'Finance: Guide me shows how to record a payment, match an e-Transfer and prepare a payout.',
      'Sales: Guide me shows how to claim a lead.',
      'Admins: Guide me shows how to change a setting.'
    ] },
  { release: 'p2027-01-02-addresses-agents', date: '2027-01-02', summary: 'Agents send what you ask, and remind nobody at night.',
    items: [
      'Sales, Operations and Admins: what you ask an agent to send goes out, also to your own lead or request.',
      'Everybody: by itself an agent reminds nobody between 20:00 and 9:00. Those reminders go the next morning.',
      'City and neighbourhood fields suggest names while you type. Pick one, or write your own words.',
      'Admins: a repair that switched itself off is tried again after seven days. One that you switched off stays off.'
    ] },
  { release: 'p2027-01-02-supply', date: '2027-01-02', summary: 'Call first, documents of distributors, and a list to find new ones.',
    items: [
      'Sales: a lead who left a phone number gets a call before the first email or quote. The page shows the button for the missing step. Somebody who waits for an answer never waits for a call.',
      'Operations and Admins: distributors send insurance and forms from their page or the app. Open the distributor, then approve the document or send it back.',
      'Operations and Admins: Outreach, under Runs, is the list of people and companies who could deliver or refer others.',
      'Admins: outreach messages wait for your approval, and sending is off until you switch it on.'
    ] },
  { release: 'p2027-01-02-invoices-gift-cards', date: '2027-01-02', summary: 'Bill anyone with an invoice, and gift cards are ready to be turned on.',
    items: [
      'Finance and Admins: open Invoices to bill any person or company, a partner too. Write the lines, and they get an email with a page to pay it.',
      'Finance and Admins: an invoice can be paid in parts, by card, e-Transfer, cheque or cash. A sent invoice stays as it is: copy it or void it.',
      'Finance and Admins: Reconciliation now says Still owed to us, with the slots and the invoices together.',
      'Finance and Admins: Gift cards lists each card that was sold, what is left on it and what we owe on all of them.',
      'Admins: gift cards are off. Turn them on under Settings, Payments, when you want to sell them.'
    ] },
  { release: 'p2027-01-02-booked-calls', date: '2027-01-02', summary: 'People pick when you call them, and it lands in your calendar.',
    items: [
      'Sales and Admins: booked calls stand at the top of Texts and calls, with an alert, a To do and a calendar entry. Press Email the link to book a call on a lead to send yours.',
      'Operations and Admins: somebody who wants to deliver can book a call too.',
      'Sales and Admins: set the days and times under Hours when people can book. It starts as Monday to Friday, 10:00 to 16:00.',
      'Operations: a route you offer puts its days in the calendar of the distributor. A change moves them, and a route that is cancelled or given back leaves it.'
    ] },
  { release: 'p2027-01-02-inbox-app', date: '2027-01-02', summary: 'The inbox is in the phone app, and a conversation stays in one piece.',
    items: [
      'Everybody: open Inbox in the phone app. Sales has it at the foot, the others under More. Read, answer, take and link there as on the website.',
      'Everybody: when they answer our answer, it stays in the same conversation. Before, it could open a new one.',
      'Everybody: a row in Unanswered, and an alert about a lead or a chat, opens that lead or chat.',
      'Sales: the seller of a lead keeps every email about it. Mail set aside is read by Admins only.',
      'Admins: one To do a day names the staff pages that open slowly. What counts as slow is in Settings.'
    ] },
  { release: 'p2027-01-02-staff-tools', date: '2027-01-02', summary: 'Your own tips, and the whole question of a waiting chat.',
    items: [
      'Sales: open Tips in the menu to see what is owed to you, your part of each tip and what was sent to you. Nobody else sees it there but Finance and Admins.',
      'Everybody: a To do for a waiting chat shows the last three messages, so you read the question and not only "hello?".',
      'Sales: an old lead that is still hot stays on the Leads page, also when many new ones came in.'
    ] },
  { release: 'p2027-01-01-pictures-behind', date: '2027-01-01', summary: 'A picture or a map is sent while you carry on.',
    items: [
      'Sales and Admins: add a logo or a photo to a campaign page and keep typing. Publish opens when the picture has arrived.',
      'Operations and Admins: a route map is sent while you open another page.',
      'The waitlist counts only the businesses still waiting or holding a place.'
    ] },
  { release: 'p2027-01-01-small-gaps', date: '2027-01-01', summary: 'Read the quote email before it goes, and answer a problem an advertiser reports.',
    items: [
      'Sales, Operations and Admins: the quote says what is still missing. Press See the email first to read what the advertiser will get.',
      'Operations and Admins: an advertiser can report a problem on their request. It is under Incidents, with an alert and a To do. Settle it with the answer they read.',
      'Sales and Admins: a chat shows the name of an advertiser who is signed in.',
      'Admins: when you join two accounts that both sign in, you see both people and confirm. The advertiser gets an email, and both ways to sign in keep working.',
      'Everybody: a reminder is not sent any more when the matter was settled before it could go.'
    ] },
  { release: 'p2027-01-01-etransfers', date: '2027-01-01', summary: 'e-Transfers find their slot, and a payment can be put right.',
    items: [
      'Finance and Admins: Reconciliation shows each e-Transfer our bank wrote to us about, with the slot it most likely pays. Check it and press Record.',
      'Finance and Admins: an e-Transfer that did not work? Write what went wrong. The advertiser reads it, with what is still to pay.',
      'Finance and Admins: open Put it right under a payment to take it back, move it to another slot or change the amount. No money moves.',
      'Everybody: lists of slots say Part paid or Waiting for payment while money is open.',
      'Owner: the button Record proven ones by itself is off. Until you press it, a person records every e-Transfer.'
    ] },
  { release: 'p2027-01-01-one-inbox', date: '2027-01-01', summary: 'One inbox: chat, email, texts, calls and forms of one person in one place.',
    items: [
      'Open Inbox under Today. Who waits for an answer is on top. Write your answer there, and their reply comes back to the same conversation.',
      'Sales: you see every conversation, without the leads of a colleague. Somebody who wrote from a new address? Press Yes, link or Not them.',
      'Operations: email an advertiser from their page or from their slot request. Sales writes to the leads.',
      'Finance: you read the conversations of advertisers with a price on a request.',
      'Everybody: the page of an advertiser has a History of messages, work, updates and visits, newest first.'
    ] },
  { release: 'p2027-01-01-by-kind', date: '2027-01-01', summary: 'Advertisers can pick a kind and we pick the run.',
    items: [
      'Sales: when a request says "We picked the run", the advertiser chose a kind such as Door hanger or Delivery only. The next date at the same price is fine, so you can move them when the run fills.',
      'The kinds and their lowest price stand on the request form and the pricing page, on the website and in the app.'
    ] },
  { release: 'p2027-01-01-emails-leads', date: '2027-01-01', summary: 'Nobody waits without word: new emails for advertisers and distributors, and alerts that come back.',
    items: [
      'Sales: ask for more information, decline a request or withdraw a quote with a reason, and propose another run date, all on the slot request.',
      'Sales: a lead nobody took alerts again until somebody takes it. A hot lead who is back on the site alerts you once a day.',
      'Operations: people who want to deliver show on Leads for you. Accept them or say no, and they hear it by email.',
      'Advertisers get one link to finish an unpaid quote, and an email some days before their run.',
      'Distributors get a welcome, an email for their first route and for each confirmed route, and their week on Monday.',
      'Admins: a lower rate or new terms for distributors start after days of notice. Set the days in Settings.'
    ] },
  { release: 'p2026-12-26-caller-address', date: '2026-12-26', summary: 'Add the email address of a caller to their lead.',
    items: [
      'Sales: a lead who called and left no email address has a field for it now, on the website and in the app. Ask for it, type it and press Save email address. The slot request and its quote use it too.'
    ] },
  { release: 'p2026-12-27-greetings-on', date: '2026-12-27', summary: 'Holiday greetings are on, with a small code.',
    items: [
      'Advertisers who agreed to tips and offers get one greeting on the day of each holiday. The code works once for each advertiser.',
      'Admins: stop or change them under Promo codes, Holiday greetings.',
      'Nothing goes out while our mailing address in Settings is empty.'
    ] },
  { release: 'p2026-12-26-your-work', date: '2026-12-26', summary: 'Your To do list and the numbers in the menu show only what your role can do.',
    items: [
      'To do holds the work of your role, what is given to you and what anybody can do. Admins still see everything.',
      'Finance can add a To do and write a note on a booking. Buttons that belong to Sales or Operations are gone from bookings and leads.',
      'Operations: when email to a distributor does not arrive, the To do is now on your list.',
      'Admins: an email that is tried again and again counts as late after an hour.'
    ] },
  { release: 'p2026-12-26-chat-cards', date: '2026-12-26', summary: 'The live chat shows areas and their next run as cards, and you see what a visitor liked.',
    items: [
      'A visitor who asks what we have gets cards with View, Ask about this, I like it and Not for me.',
      'Open the chat: Likes and Not for them stand beside it. Offer what they liked.'
    ] },
  { release: 'p2026-12-26-dead-address', date: '2026-12-26', summary: 'You are told when an email cannot arrive.',
    items: [
      'Sales: when email to an advertiser does not arrive, a To do says so and names the email. Call or text them and ask for another address.',
      'Operations: the same for a distributor. Details to fix lists both.'
    ] },
  { release: 'p2026-12-26-no-silence', date: '2026-12-26', summary: 'A visitor who waits in the chat is never forgotten.',
    items: [
      'Sales: a chat nobody answered alerts you again after 1 hour, 4 hours and a day. The chat asks the visitor for an email address or a phone number after 3 minutes.',
      'Operations: a distributor never gets a route reminder after its day. Automatic texts go out from 8 in the morning to 9 in the evening.',
      'Admins: an email that is refused is an alert at once, with the reason.',
      'Sales and Operations: an advertiser page has Only a person writes to them. Reminders, digests and agents stop, and Sales gets a To do instead.',
      'Sales and Admins: the live map of visitors is in the app too.',
      'A chosen view or filter looks the same on every staff page, and a small phone shows every figure whole.',
      'An advertiser who is signed in finds their name, business, email and phone filled in on every request form.'
    ] },
  { release: 'p2026-12-26-find-choice', date: '2026-12-26', summary: 'Type to find a choice in every long drop-down list.',
    items: [
      'Open a list with more than a few choices and type part of the name. It works on the website and in the app, on a phone and on a computer.'
    ] },
  { release: 'p2026-12-26-by-hand', date: '2026-12-26', summary: 'Less to type and no double entries in the app and on print orders.',
    items: [
      'Operations: a new print order starts with the delivery address of the last one. An address in Settings comes first.',
      'In the app, a form is empty again after it is saved, so a drop or a note is not recorded twice.',
      'Sales: a request without artwork says No artwork yet.',
      'Advertisers open their proof beside the Approve button. They sign in first, with the email of the request.'
    ] },
  { release: 'p2026-12-26-price-check', date: '2026-12-26', summary: 'A slot price far below the estimate is checked before it goes out.',
    items: [
      'Sales and Operations: a price more than 30 percent below the estimate, or below the price of the slot, needs an Admin.',
      'Admins: change the percent in Settings, under Pricing.'
    ] },
  { release: 'p2026-12-26-in-words', date: '2026-12-26', summary: 'When a save is refused, the page says what to correct and keeps your words.',
    items: [
      'A form that is refused keeps what you typed. The reason stands beside it, such as an email that already belongs to somebody.',
      'On a phone, the Speak and Chat buttons no longer cover the field or the Save button.',
      'In the app, Live chat shows the newest message above the keyboard. This needs the next version from the store.'
    ] },
  { release: 'p2026-12-26-suppliers', date: '2026-12-26', summary: 'New distributors start step by step, and supplier prices stand side by side.',
    items: [
      'A new distributor sees the one thing to do now, why and how long it takes. They get a reminder email after 1, 3 and 6 days. After the last one, Operations gets a To do to call.',
      'Operations and Admins: Getting started on a distributor says whose turn it is and what to say when you call.',
      'Operations, Finance and Admins: Supplier prices compares print work. Paste an email or add a PDF, check what the page read, then confirm the price.',
      'Admins: make one distributor the first choice. Each route nobody has is offered to them. A route you give to somebody else stays theirs.',
      'A distributor sees their money first when they open their routes.'
    ] },
  { release: 'p2026-12-26-follow-up', date: '2026-12-26', summary: 'Turn a call or a message into an offer faster, and undo what an agent changed.',
    items: [
      'Sales: after a call, press what came of it. The lead moves on, and a To do opens when it is time to call again.',
      'Sales: Make an offer on a lead starts its slot request. Pick the run and send the quote there.',
      'Sales: a form a visitor started and did not send is now a lead, Unfinished form. Reach out once and offer to finish it with them.',
      'Admins: Agents lists what each agent changed, with Undo.'
    ] },
  { release: 'p2026-12-26-lists', date: '2026-12-26', summary: 'Find, filter and sort every list, and see what is late or not paid on Overview.',
    items: [
      'A list with 8 rows or more has a box to find a row. Tables also have filters and the order. The site remembers your order on every device.',
      'A long list opens with 50 rows. The line below them shows the rest.',
      'Operations: Overview counts late runs, routes and print orders. Press a number to open them.',
      'Finance: Overview counts slots that are not paid and overdue bills, with the amount.',
      'Each page says less at the top. The details are in the Guide.'
    ] },
  { release: 'p2026-12-26-app-voice', date: '2026-12-26', summary: 'Say it instead of typing it, and advertisers open their slots with no signal in the app.',
    items: [
      'In the app, press Speak instead of typing under a long box, or Fill by voice on a long form. Read the words before you save. This needs the next version from the store.',
      'Sales: an advertiser opens their slots again with no signal. A line says when they were loaded. Paying and private links wait for a signal.',
      'Operations: a distributor has Directions on each route. It opens the maps of their phone.'
    ] },
  { release: 'p2026-12-26-sign-docs', date: '2026-12-26', summary: 'Documents to sign: up to 10 people sign one PDF.',
    items: [
      'Sales, Operations and Admins: add another signer before you send. Each person has an own link, own places and an own reminder.',
      'Make a new one from it starts a new document from an earlier one, with the same places. The first one stays valid for its own period.',
      'When you withdraw a document that somebody signed, write why. That person gets an email.',
      'All your documents and links from before still work. Each signed PDF is where it was.'
    ] },
  { release: 'p2026-12-25-greetings', date: '2026-12-25', summary: 'Holiday greetings with a small code are ready, and switched off for now.',
    items: [
      'Once an Admin switches them on: on each holiday, advertisers who agreed to tips and offers get one email with a small code. Days of remembrance have the words only.',
      'Promo codes, Holiday greetings shows the next days and the gift. Admins change the words, the gift and the days.',
      'A code from a greeting works once for each advertiser. It is never added to the bundle or repeat advertiser saving: the larger one counts.'
    ] },
  { release: 'p2026-12-25-still-to-pay', date: '2026-12-25', summary: 'Change the price of a booked slot, and advertisers see all they still owe in one list.',
    items: [
      'On a booked slot, Quote and payment has Change the price. A higher price asks for the difference. A lower price prepares one refund for an Admin.',
      'The Admin who changed a price does not approve its refund: another Admin does. In the phone app, update it first.',
      'Book the slot asks about the rest when only a part is on record. Leave the box empty when it came another way.',
      'Tell the customer by email can be switched off for one change. Price history shows it as not emailed, and Email it now sends it later.',
      'Advertisers have Still to pay at the top of their account, and one tap to ask for a fresh quote when the old one ended. Send a new quote to answer it.'
    ] },
  { release: 'p2026-12-25-run-start', date: '2026-12-25', summary: 'See whether a run is Good to go, and hear about it before the day when it is not.',
    items: [
      'Operations: a run says Good to go or Not yet, with a button for each thing that is missing. It does not go out until the list is done, or you tick Send it out anyway.',
      'Operations: add the delivery photos of doors that have no route under Routes and photos. A run with missing photos is asked for each morning.',
      'Sales: a slot that is not signed or not paid 14 days before its run opens a To-do. The alert comes back once a day until it is done.',
      'Sales: when a run is full or the industry is taken, the request shows the nearest available dates. Press one to move it.'
    ] },
  { release: 'p2026-12-25-todos', date: '2026-12-25', summary: 'One To do for each person, and To dos that close by themselves.',
    items: [
      'Two reasons to contact the same person now make one To do. The other reason shows after "Also:". Do them all in one contact.',
      'Work an agent handed back closes by itself once somebody answered the person.',
      'A To do goes to the role that can do it. An Admin only gets what no other role may do.',
      'You get an alert when an Admin says yes or no to a refund you asked for.',
      'Admins: a bug report opens again if the fault comes back after the fix.'
    ] },
  { release: 'p2026-12-25-faster', date: '2026-12-25', summary: 'The live map follows visitors within seconds, and an agent answers a waiting chat sooner.',
    items: [
      'Visitors: a dot appears, moves and goes about 5 seconds after the visitor does. It was up to 30 seconds.',
      'Report a bug takes up to 6 pictures at once, in the phone app too. Press Send and carry on: the report goes when its pictures are there.',
      'When the Sales agent is on, it answers a live chat nobody took after about 2 minutes. A chat of yours stays yours for 10 minutes, and while you type.',
      'Tables in the guides fit a phone: each row is a block with its headings.'
    ] },
  { release: 'p2026-12-25-uploads', date: '2026-12-25', summary: 'Pick several artwork files at once and carry on while they send.',
    items: [
      'On a slot request, Artwork and proof takes up to 10 files from one pick, on the website and in the phone app.',
      'You can open another page while files send. A line at the bottom says what is on its way or was refused.',
      'Advertisers do the same from their account. Several files from one pick give one alert, not one a file.',
      'Admins: an area map is still one file, and it sends in the background too.'
    ] },
  { release: 'p2026-12-25-plain-words', date: '2026-12-25', summary: 'A visitor who asks for a person waits for you again.',
    items: [
      'When a visitor asks for a person after an automatic answer, the chat waits for staff again. A To do opens after ten minutes.',
      'Recent changes in Settings now read as sentences, such as "Closed a To do".'
    ] },
  { release: 'p2026-12-25-chat-seen', date: '2026-12-25', summary: 'Numbers go away once somebody opened the thing.',
    items: [
      'A live chat that one of you opened no longer counts for the others. It counts again when the visitor writes.',
      'Opening a page in the phone app now clears its alerts, as on the website.',
      'No page shows an email or e-Transfer address of ours until an Admin saves one on our new name in Settings.'
    ] },
  { release: 'p2026-12-25-widget-choices', date: '2026-12-25', summary: 'Pick what your widget shows, and Accounting opens every report again.',
    items: [
      'On an iPhone, hold the widget, tap Edit Widget and pick a board under Show: Runs or Waiting for you.',
      'A mark in the corner of the widget counts the late routes, for Admins and Operations.',
      'Payouts owed in Accounting opens again and names each distributor. The general ledger names the person beside each line.',
      'To dos about bug reports, crashes and system repairs now go to Admins only.'
    ] },
  { release: 'p2026-12-25-widget', date: '2026-12-25', summary: 'The phone app gets a widget, and missed calls and texts now alert you.',
    items: [
      'The widget shows the next run and what waits for your role. Tap a line to open it.',
      'Distributors see a card with a clock on their Lock Screen while a route is open. Advertisers see one while their run is delivered.',
      'Hold the app icon to go straight to the pages of your role.',
      'Sales gets an alert for a missed call, a new text and a lead nobody answered. Operations gets one when artwork arrives.'
    ] },
  { release: 'p2026-12-25-sign-and-alerts', date: '2026-12-25', summary: 'Documents to sign, e-Transfers people say they sent, and alerts that clear themselves.',
    items: [
      'Documents: upload a PDF, check the places we found, send it, and get it back signed with a certificate.',
      'Advertisers can say they sent an e-Transfer. Finance confirms it on Reconciliation.',
      'To dos about money close by themselves when the reason ends. A text that cannot go out tells you why.',
      'An alert clears when you open it or its record. Alerts has Unread and All tabs.',
      'Money actions ask for your second sign-in step when it is older than 15 minutes, then bring you back.',
      'Emails, links, QR codes and the content calendar wait until our new web address is ready, then start by themselves.'
    ] },
  { release: 'p2026-12-25-delivery-only', date: '2026-12-25', summary: 'A request says if we print it, or if the customer brings printed pieces.',
    items: [
      'The request form asks "Print and deliver" or "Delivery only", and saves the price it showed.',
      'A slot marked "Brings printed pieces" has no artwork and no proof. Count the pieces when they arrive, then press Their pieces are here.',
      'New pages for every offer: printing, delivery, or both, for door hangers and flyers. Toronto has a delivery page.',
      'New Academy lessons: your agent, repeat savings, delivery only, results, the live map, closed payment links and tips.'
    ] },
  { release: 'p2026-12-25', date: '2026-12-25', summary: 'A tidier portal, a run calendar and print orders.',
    items: [
      'The menu has up to seven groups with a number for what waits. Search finds a booking number, a business or a page.',
      'Overview starts with what to do next, most urgent first. Each row opens the exact place.',
      'A booking shows how far it is, its one next step and the price filled in.',
      'Runs is a calendar. Add, move or skip a date, and the businesses on it are told by email.',
      'Print orders go to your printer with a private link. They send a price, you agree it, and the bill waits for an Admin.',
      'Leads are listed hottest first with the reason.'
    ] },
  { release: 'p2026-12-24-live-map', date: '2026-12-24', summary: 'Visitors opens with a live map (Sales and Admin).',
    items: [
      'See who is on the site now and in the last 7 days, with leads and slot requests, on a street map. Press a dot for the place, the page and the record.',
      'The list of what each visitor did in the last 24 hours is under the map, and it follows new visits by itself.',
      'Visitors is for Sales and Admin. Your own visits to the site are not counted.'
    ] },
  { release: 'p2026-12-24-agents', date: '2026-12-24', summary: 'Each staff role has an agent. All of them are off until an Admin switches them on.',
    items: [
      'Agents is a new page in the menu. Ask the agent of your role, and read its answer there.',
      'An agent answers people who wait over 10 minutes and hands refunds, complaints and decisions to a person as a To do.',
      'You can answer in a chat an agent answered. From then on the chat is yours.'
    ] },
  { release: 'p2026-12-24', date: '2026-12-24', summary: 'Repeat advertisers save on new quotes by themselves.',
    items: [
      'Three paid slots in 12 months take 5 percent off each new quote, six take 8 percent. Admin changes the steps in Settings.',
      'Type your full price in a quote. The saving, or a larger promo code, comes off by itself.',
      'Send a new quote now fills in the full price, so a discount is never taken off twice.'
    ] },
  { release: 'p2026-12-19', date: '2026-12-19', summary: 'The price calculator shows the next volume price, and the chat answers at once.',
    items: [
      'The calculator tells an advertiser how many more pieces reach the next volume price, with an Add button.',
      'A chat question about a problem or a payment gets a fixed answer at once, and a person still replies.',
      'A form that takes an email warns when it is an Apple Hide My Email address, which may not get our messages.'
    ] },
  { release: 'p2026-12-05', date: '2026-12-05', summary: 'The staff portal has new desks and a faster way around.',
    items: [
      'Press / or Ctrl+K to search any page, from the site or the portal.',
      'Unanswered shows every lead, text, missed call and chat still waiting for a reply.',
      'Reviews and Incidents: ratings after a delivery, and problems on a run with who settled them.',
      'Live chat has its own inbox for Admin and Sales.',
      'Distributors and Referral partners: drops confirmed by a second person, statements, and payouts prepared as an Admin To do.',
      'Reconciliation matches pasted bank lines to payments, refunds and payouts.',
      'Report a bug is at the foot of every page; your reports are under Logs.'
    ] }
]
