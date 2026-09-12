export function PhoneNotch() {
  return (
    <div
      className="absolute top-3 left-1/2 z-30 h-4 w-16 -translate-x-1/2 rounded-full bg-black"
      aria-hidden="true"
    >
      <div className="absolute top-1/2 right-2 size-1 -translate-y-1/2 rounded-full bg-white/15" />
    </div>
  )
}
