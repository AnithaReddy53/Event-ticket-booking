export const formatEventDate = (date) => {
  if (!date) return 'Date to be announced'
  const dateOnly = String(date).slice(0, 10)
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeZone: 'Asia/Kolkata',
  }).format(new Date(`${dateOnly}T00:00:00.000Z`))
}

export const formatPrice = (amount) =>
  new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(amount)
