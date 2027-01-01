// One real job per role, at a pace a person can follow. drive.mjs films them on the Simulator, try.mjs runs them in a browser first.
// press: a button by its name (~ finds one that holds the words), field + text: types, read: glides down that many screens, wait: milliseconds.
// back: the phone's own button at the top of a page.
// `done` asks the database whether the job really happened: a film of a job that failed is no film.
export const JOBS = {
  visitor: { title: 'A visitor asks for a slot', done: "select count(*) from app.slot_booking b join app.advertiser a on a.id = b.advertiser_id where a.email = 'avery@parkavebikes.example.test'", steps: [
    { read: 2 }, { press: 'Request a Slot' }, { press: 'Oakville' }, { press: '~Your industry' }, { press: 'Retail store' }, { press: '~Run date' }, { press: '~February 22' },
    { field: 'How many doors', text: '5000' }, { field: 'Your name', text: 'Avery Lund' }, { field: 'Business name', text: 'Park Avenue Bikes' }, { field: 'Email', text: 'avery@parkavebikes.example.test' }, { press: 'Send slot request' }, { wait: 2500 }, { read: 1 }] },
  advertiser: { title: 'An advertiser approves a proof and reads the results', done: "select count(*) from app.slot_booking where public_token = '$proof' and proof_status = 'approved'", steps: [
    { wait: 1500 }, { press: '~Oakville' }, { read: 1 }, { press: 'Approve the proof' }, { wait: 2500 }, { back: true }, { press: '~Mississauga' }, { read: 4 }] },
  distributor: { title: 'A distributor walks a route', done: "select count(*) from app.route where name = 'Lakeshore loop' and status = 'finished' and doors_done = 300", steps: [
    { wait: 1500 }, { press: '~Lakeshore loop' }, { read: 1 }, { press: 'Accept this route' }, { wait: 1500 }, { press: 'Start the route' }, { wait: 2000 }, ...Array.from({ length: 5 }, () => ({ press: 'Take a photo' })), { wait: 1500 },
    { press: 'Finish' }, { field: 'Doors you delivered', text: '300' }, { press: '~I skipped every door' }, { press: 'Finish the route' }, { wait: 2500 }, { press: 'Statement' }, { wait: 2000 }] },
  sales: { title: 'Sales sends a quote and answers a chat', done: "select count(*) from app.slot_booking where id = '$asked' and status = 'quoted'", steps: [
    { read: 1 }, { press: '~Brightside Cleaners' }, { wait: 1000 }, { press: 'Open the quote' }, { wait: 1500 }, { read: 1 }, { press: 'Send the quote' }, { wait: 2500 }, { back: true }, { press: '~Live chat' }, { press: '~Noa' }, { wait: 1500 }, { field: 'Reply', text: 'Yes, recycled paper is no extra cost.' }, { press: 'Send' }, { wait: 2500 }] },
  operations: { title: 'Operations checks a route and offers the next one', done: "select count(*) / 2 from app.route where (name = 'North side' and status = 'approved') or (name = 'Clarkson west' and status = 'offered')", steps: [
    { read: 1 }, { path: '/staff/routes' }, { wait: 1500 }, { press: '~North side' }, { read: 2 }, { press: 'Confirm the route' }, { wait: 800 }, { press: 'Confirm the route' }, { wait: 2500 }, { back: true }, { press: '~Clarkson west' }, { press: 'Offer the route' }, { press: 'Jamie Osei' }, { press: 'Offer the route' }, { wait: 2500 }] },
  finance: { title: 'Finance records a payment and reads the books', done: "select count(*) from app.slot_booking where id = '$quoted' and paid_at is not null", steps: [
    { read: 1 }, { path: '/staff/bookings' }, { wait: 1500 }, { press: '~Northstar Roofing' }, { press: '~Quote and payment' }, { press: 'Record the payment' }, { field: 'Reference', text: 'CA7HQ2' }, { press: 'Record the payment' }, { wait: 2500 }, { path: '/staff/accounting' }, { wait: 1500 }, { press: '~Report' }, { press: 'Profit and loss' }, { press: 'Show' }, { wait: 1500 }, { read: 1 }] },
  admin: { title: 'An Admin approves a change and looks over the business', done: "select count(*) from app.change_ask where status = 'approved'", steps: [
    { read: 2 }, { press: 'Approvals' }, { wait: 1500 }, { press: 'Open the slot booking' }, { wait: 1000 }, { press: 'Open the change' }, { press: 'Approve' }, { press: 'Approve' }, { wait: 2500 }, { back: true }, { press: 'Overview' }, { path: '/staff/visitors' }, { wait: 4000 }, { path: '/staff/settings' }, { wait: 1500 }, { read: 2 }] }
};
