<p align="center">
  <img src="./public/logo.png" alt="browserduck" width="140" />
</p>

<h1 align="center">browserduck</h1>

<p align="center">
  A learning project, made while learning how fingerprints work in browsers.
</p>

This page shows what a site can already see about a device the moment it loads. No account, no camera, no location prompt. The point is to notice how ordinary browser details add up into something that can recognize a device again, even after cookies are rejected.

## How it works

On open, the page reads signals the browser shares so sites can render correctly. Nothing is saved on the device.

Those signals are shown one section at a time:

- operating system, architecture, and (when it introduces itself) Brave
- CPU cores, memory, and graphics card name
- screen size, sharpness, and touch
- battery level
- local time and timezone
- public network lookup: provider, city, IP, and a timezone mismatch that often means a VPN

Brave hides or substitutes some of these, so those lines are left out instead of shown as real. Each line can be opened to see the browser API it came from. A second page explains why browsers share this in the first place, and why “Reject All” does not stop a fingerprint.

## Run it

```bash
npm install
npm run dev
```
