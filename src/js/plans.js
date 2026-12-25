// One place for plan rules. The website and the server both use it.
export const plans = {
  Free: { devices: 2, locations: 5, month: 0 },
  Standard: { devices: 5, locations: 30, month: 9.99 },
  Premium: { devices: 10, locations: 30, month: 19.99 },
}
export const yearly = (m) => Math.floor(m * 80) / 100 // 20% lower, rounded down to a cent
