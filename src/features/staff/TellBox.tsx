/** "Tell the customer by email", on by default. Off: nothing from this change is emailed, and staff can send it later. */
export const TellBox = ({ id }: { id: string }) => (
  <div><input type="hidden" name="tell_shown" value="1" />
    <label htmlFor={id} className="flex min-h-[44px] items-center gap-3 text-sm font-semibold text-black lg:min-h-0"><input id={id} type="checkbox" name="tell" value="true" defaultChecked className="h-5 w-5 accent-brand-dark" />Tell the customer by email</label></div>
)
