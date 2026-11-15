export function Loading({ text = 'Loading...' }: { text?: string }) {
  return (
    <p role="status" className="text-coffee py-6">
      {text}
    </p>
  )
}

export function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="rounded-xl border border-burgundy bg-[#F6E6E9] p-4 flex flex-col gap-2 items-start">
      <p className="text-burgundy font-semibold">{message}</p>
      {onRetry && (
        <button onClick={onRetry} className="min-h-11 rounded-lg bg-burgundy px-4 text-cream font-semibold">
          Try again
        </button>
      )}
    </div>
  )
}
