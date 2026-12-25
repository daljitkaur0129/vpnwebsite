# LaslesVPN

A full-stack VPN product concept by Daljit Kaur: website, dashboard and API. Live: https://vpnwebsite-sigma.vercel.app/

**Front end:** HTML, Tailwind CSS 4, JavaScript, Three.js, Swiper, Web Crypto
**Back end:** Node.js functions on Vercel, PostgreSQL

This is a design project. It is not a real VPN, does not change your connection and takes no payments.

## Features
- 3D globe with 30 locations, search and a connection demo
- Speed test that measures the real connection to the site and estimates the speed with a VPN
- Encryption demo that runs real AES-256-GCM in the browser
- Accounts: sign up, sign in, sign out, delete account
- Dashboard saved to your account: favourites, devices, security settings and history
- Three plans with monthly and yearly prices; device and location limits are checked on the server
- Admin panel at `/admin.html`: all users, plans, sign-in history, subscribers, block and delete
- Newsletter sign-up, dark mode, password generator, CSV download

## Security
Passwords are stored as salted scrypt hashes and session tokens as SHA-256 hashes. Cookies are HttpOnly. Requests from other sites are refused, sign-in tries are limited and all database queries use parameters.

The admin panel shows names, emails, plans, devices and sign-in times, never passwords. IP addresses are not saved in the sign-in history.

## Run it
Needs Node.js 20.12 or newer.
```
npm install
npm run dev
```
Open http://localhost:3000. A small local database is created in `.data`, so there is nothing to set up. The terminal also shows an admin password for that run.
`npm test` checks the API. After changing files in `src`, run `npm run bundle`.

## Put it online
1. In Vercel, open the project, then **Storage**, and connect a Postgres database (Neon has a free plan). This adds `DATABASE_URL`.
2. In **Settings, Environment Variables**, add `ADMIN_PASSWORD` with at least 12 characters. This opens `/admin.html`.
3. Redeploy. The tables are created on the first visit.

Without a database the website still works, but accounts are switched off.

## Folders
`api/` entry point for Vercel, `server/` API, database, local server and tests, `src/js/` front end, `src/js/plans.js` plan rules
