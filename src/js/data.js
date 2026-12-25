// [city, country, latitude, longitude]
export const home = { lat: 31.3, lon: 75.6 } // demo starting point: Punjab, India

export const servers = [
  ['Mumbai', 'India', 19.1, 72.9], ['Bengaluru', 'India', 13, 77.6], ['Singapore', 'Singapore', 1.35, 103.8],
  ['Dubai', 'UAE', 25.2, 55.3], ['Tokyo', 'Japan', 35.7, 139.7], ['Seoul', 'South Korea', 37.6, 127],
  ['Hong Kong', 'Hong Kong', 22.3, 114.2], ['Bangkok', 'Thailand', 13.8, 100.5], ['Jakarta', 'Indonesia', -6.2, 106.8],
  ['Sydney', 'Australia', -33.9, 151.2], ['Perth', 'Australia', -31.9, 115.9], ['Auckland', 'New Zealand', -36.8, 174.8],
  ['Istanbul', 'Türkiye', 41, 29], ['Warsaw', 'Poland', 52.2, 21], ['Frankfurt', 'Germany', 50.1, 8.7],
  ['Paris', 'France', 48.9, 2.35], ['Madrid', 'Spain', 40.4, -3.7], ['London', 'United Kingdom', 51.5, -0.1],
  ['Stockholm', 'Sweden', 59.3, 18.1], ['Zurich', 'Switzerland', 47.4, 8.5], ['Cairo', 'Egypt', 30, 31.2],
  ['Nairobi', 'Kenya', -1.3, 36.8], ['Lagos', 'Nigeria', 6.5, 3.4], ['Cape Town', 'South Africa', -33.9, 18.4],
  ['New York', 'United States', 40.7, -74], ['Dallas', 'United States', 32.8, -96.8], ['Los Angeles', 'United States', 34, -118.2],
  ['Toronto', 'Canada', 43.7, -79.4], ['Mexico City', 'Mexico', 19.4, -99.1], ['São Paulo', 'Brazil', -23.6, -46.6],
].map(([city, country, lat, lon]) => {
  // estimated ping: distance over fibre, plus a little for routing
  const r = Math.PI / 180
  const km = 6371 * Math.acos(Math.min(1, Math.sin(lat * r) * Math.sin(home.lat * r) + Math.cos(lat * r) * Math.cos(home.lat * r) * Math.cos((lon - home.lon) * r)))
  return { city, country, lat, lon, ping: Math.round(8 + km / 70) }
}).sort((a, b) => a.ping - b.ping)

export const testimonials = [
  { name: 'Viezh Robert', location: 'Warsaw, Poland', rating: 4.5, image: 'user1', comment: 'Wow... I am very happy to use this VPN, it turned out to be more than my expectations and so far there have been no problems. LaslesVPN always the best' },
  { name: 'Yessica Christy', location: 'Shanxi, China', rating: 4.5, image: 'user2', comment: 'I like it because I like to travel far and still can connect with high speed.' },
  { name: 'Kim Young Jou', location: 'Seoul, South Korea', rating: 4.5, image: 'user3', comment: 'This is very unusual for my business that currently requires a virtual private network that has high security.' },
  { name: 'Michael Chen', location: 'Singapore', rating: 5, comment: "The best VPN service I've ever used. Perfect for remote work and accessing region-locked content. Highly recommended!" },
  { name: 'Sarah Williams', location: 'London, UK', rating: 4.8, comment: 'Excellent service with great speeds. I use it daily for both work and streaming. The customer support is outstanding.' },
  { name: 'Alex Rodriguez', location: 'Madrid, Spain', rating: 4.7, comment: 'Been using it for 6 months now. The connection is stable and secure. Perfect for my online banking and business needs.' },
  { name: 'Emma Thompson', location: 'Sydney, Australia', rating: 4.9, comment: 'Amazing VPN service with fantastic global coverage. Never had any issues with speed or connectivity. Worth every penny!' },
]
