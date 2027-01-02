// REQ-094: the legal pages' words, once. The website pages and the native app's page builder both import this file.
import { writeTo } from '@/lib/site-types'

export type Part = string | { href: string; text: string }
export type Para = string | Part[]
export interface LegalSection { title: string; id?: string; paras: Para[] }
export interface LegalDoc { updated: string; sections: LegalSection[] }
const mail = (email: string): Part => writeTo(email)

/** Who runs AdRunners (REQ-040): one sentence, the same on the terms and the privacy page, on the website and in the app. */
export const RUN_BY = 'AdRunners is run by Almash Corp, Toronto, Ontario, Canada.'
const whoWeAre: LegalSection = { title: 'Who we are', paras: [RUN_BY] }

export const privacyDoc = (email: string): LegalDoc => ({ updated: 'January 2, 2027', sections: [
  whoWeAre,
  { title: 'What we collect', paras: [
    'When you send a form we keep what you typed: your name, business name, email address, phone number, your message and the campaign you set up (area, run date, quantity, estimate).',
    'If you leave your email address or phone number in one of our forms and go without sending it, we keep your name, that contact, the name of the form and its page for up to 90 days, so a person can offer to help you finish. We keep nothing else you typed, and it adds you to no mailing list. We do not do this if you chose "needed only" in the cookie notice, or if your browser sends Global Privacy Control. Ask us and we delete it.',
    'When you browse the site we record page views and a few actions, such as opening the calculator. We do not set a tracking cookie and we do not store your IP address. A visit is tied to a short code that changes every day.',
    'If you choose "OK" in the cookie notice, we also keep where you click, how far you scroll and a copy of the public pages you see, so we can fix what gets in the way. Our staff may look at the page you are on while you visit. We never record what you type, and we never record account, payment or private link pages. We delete these records after 30 days. Choose "needed only" and none of this is recorded.'] },
  { title: 'Payments, saved cards and signatures', paras: ['Card payments go straight to our payment provider; we never see your card number. If you choose to keep your card, the provider keeps it and we keep only its brand, last four digits and expiry, so you can pay your next quote in one tap. Remove it from your account at any time. When you sign the advertising terms we keep the name you typed, the time, the text you signed and the network details of the device you signed from, as evidence of the signature.'] },
  { title: 'Discount game', paras: ['If you play the discount game we keep your email address, the name and mobile number you choose to add, and the code you won, so we can send the code, remind you before it ends when you ask us to, and call to help plan your first run.'] },
  { title: 'The phone app', paras: ['The app keeps your sign-in on your phone. If you turn on alerts we keep the address of your phone for sending them, and we delete it when you turn alerts off or sign out. The camera and your photos are used for the artwork you pick. If you deliver a route for us, the photos you take of it are sent with the time and, if you allow it, the place: they prove the delivery, and we clear the places 180 days after the route is approved. If a screen breaks, the app sends us the error message, the phone system and the app version, without your name. When you press "Speak instead of typing" or "Fill by voice", the recording goes through our server to Cloudflare, whose speech service turns it into words. We do not keep the recording. The app does not track you and holds no advertising.'] },
  { title: 'Chat and automatic answers', paras: ['What you write in the chat, or in a message we answer automatically, is read by AI services that Cloudflare and Anthropic run for us, so an answer can be written. Our team reads the chat too.'] },
  { title: 'Why we collect it', paras: ['To reply to you, to price and run your campaign, to keep the site safe from abuse, and to see which pages help people. We do not sell your information.'] },
  { title: 'Email from us', paras: ['We send you the emails your request needs, such as a confirmation. We send tips and offers only if you ticked the box or asked us about a campaign in the last six months, and every one of those emails has a one-click unsubscribe. Unsubscribing covers AdRunners only and does not stop the emails a booked campaign needs.'] },
  { title: 'Who helps us', paras: ['We use service providers to send email, to check that forms are sent by people (Cloudflare Turnstile), and to host the site. They handle your information only to do that work for us.'] },
  { title: 'How long we keep it', paras: ['Visit records are deleted after 90 days. Requests and campaign records are kept while you are a customer and for as long as tax and business records must be kept.'] },
  { title: 'Your choices', paras: [['You can delete your account yourself from the bottom of your account page: we erase your name, email address, phone number and saved card, and keep past payment records without your name for as long as tax law asks. You can also ask to see, correct or delete your information. Write to ', mail(email), ' and we will answer within 30 days.']] },
] })

export const termsDoc = (email: string, estimateNote: string): LegalDoc => ({ updated: 'December 24, 2026', sections: [
  whoWeAre,
  { title: 'Estimates and requests', paras: [`${estimateNote} Sending a request does not book a slot and does not hold one. A slot is booked when we confirm it with you.`] },
  { title: 'Runs and exclusivity', paras: ['Each shared run in an area takes one business per industry and a set number of advertisers. A run that is full, or that already has a business in your industry, cannot take your campaign. We will offer you another date.'] },
  { id: 'advertising', title: 'Advertising terms: quotes and payment', paras: [
    'When we have looked at your request we send one quote for your slot: the price, the HST and the date it can be paid by. The quote holds no slot. Your slot is booked when you pay the quote online, or when we confirm a payment made another way.',
    'Card payments go straight to our payment provider; we never see or keep your card number. You can choose to keep your card for your next campaign and remove it from your account at any time. A payment made another way (e-Transfer, cheque or cash) is recorded against your quote; your slot is booked when the quote is paid in full. A quote that passes its pay-by date expires unless part of it is paid, and we send a fresh one on request.',
    'You sign these terms electronically when you pay, by typing your name. Your electronic signature has the same effect as a signature on paper. The version you signed and a signed copy with its certificate are kept in your account.'] },
  { id: 'bundles', title: 'Bundles, promo codes and late booking', paras: ['Several slots in one campaign (more months, more areas, or flyers with door hangers) lower the price of each slot by the bundle saving shown on your quote. A promo code lowers the slot price before HST: one code per slot, with an end date, and some codes are for a first run only. The bundle saving and a code together never take more than the share set on our bundles page off a slot. A run close to its date costs more because printing and routes are rushed; the extra is shown on your quote. A paid slot keeps the price it was paid at.'] },
  { id: 'changes', title: 'Changes and extra runs', paras: ['You can ask to move your slot to another open run date in your area until it is printed, or ask for an extra run, from your request page. Nothing changes until we confirm it. An extra run is a new slot in your campaign with its own quote.'] },
  { title: 'Artwork', paras: ['You are responsible for what your artwork says and for having the right to use everything in it. We may decline artwork that is unlawful, misleading or offensive. Image files must be large enough to print sharply: the upload tells you the exact size needed. PDF files are welcome.'] },
  { title: 'Proofs and printing', paras: ['Before anything is printed we send you a proof. Check every word, price and phone number: we print what you approve. Ask for changes on the same page and we send a new proof. Please send your artwork by the due date in your booking email so the proof can be ready before the run.'] },
  { id: 'cancellations', title: 'Cancellations and refunds', paras: [
    'You can cancel a paid slot from your request page or by writing to us. A request that is not paid yet is cancelled at once. Before you approve your proof, we refund the full amount. After you approve the proof, printing has started, so we refund the distribution part only. Once the run is out for delivery, the slot cannot be refunded.',
    'If we cancel or move a run and you cannot take the new date, we refund you in full. Refunds go back to the card you paid with and show on your statement within 5 to 10 business days.'] },
  { title: 'Discount game', paras: ['A code won in the discount game on our site is for one person, works once on a first run, and ends on the date shown with it. One play per person and device within 30 days. We may end the game at any time; codes already won stay good until their end date.'] },
  { title: 'Using this site', paras: ['Do not misuse the site, send forms by automated means, or try to reach parts of it that are not public.'] },
  { title: 'Contact', paras: [['Questions about these terms? Write to ', mail(email), '.']] },
] })

export const cancellationDoc = (email: string): LegalDoc => ({ updated: 'December 5, 2026', sections: [
  { title: 'How to cancel', paras: [['Cancel a paid slot from your request page, or write to ', mail(email), '. A request that is not paid yet is cancelled at once and nothing is charged.']] },
  { title: 'What you get back', paras: ['Before you approve your proof, we refund the full amount. After you approve the proof, printing has started, so we refund the distribution part only. Once the run is out for delivery, the slot cannot be refunded.'] },
  { title: 'When we cancel or move a run', paras: ['If we cancel or move a run and you cannot take the new date, we refund you in full.'] },
  { title: 'How a refund is paid', paras: ['Refunds go back to the card you paid with and show on your statement within 5 to 10 business days. If you paid another way, we send the refund the same way you paid.'] },
  { title: 'The full terms', paras: [['This page repeats one section of our ', { href: '/terms#cancellations', text: 'terms of service' }, '. If the two ever differ, the terms apply.']] },
] })
