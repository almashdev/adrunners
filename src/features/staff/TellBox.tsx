/** "Tell the customer by email", on by default. Off: nothing from this change is emailed, and staff can send it later. */
export const TellBox = ({ id }: { id: string }) => (
  <div><input type="hidden" name="tell_shown" value="1" />
    <label htmlFor={id} className="flex min-h-[44px] items-center gap-3 text-sm font-semibold text-black lg:min-h-0"><input id={id} type="checkbox" name="tell" value="true" defaultChecked className="h-5 w-5 accent-brand-dark" />Tell the customer by email</label></div>
)
/** On "Book the slot" when only a part is on record. Off by default: the rest came another way, so the advertiser is asked for nothing. */
export const RestOwed = ({ left }: { left: string }) => (
  <label className="mb-2 flex min-h-[44px] max-w-md items-start gap-3 text-sm text-black"><input type="checkbox" name="rest_owed" value="true" className="mt-0.5 h-5 w-5 shrink-0 accent-brand-dark" />
    <span><b>The rest, {left}, is still to be paid.</b> The advertiser sees it and can pay it. Leave this empty when it came another way.</span></label>
)
