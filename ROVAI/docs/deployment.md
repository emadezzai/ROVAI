# Deployment and distribution

## Chrome Web Store submission

1. Run production build:
   ```bash
   npm run build
   ```
2. Generate extension package ZIP:
   ```bash
   npm run package:zip
   ```
3. Upload the generated `.zip` from `releases/` to the [Chrome Web Store Developer Dashboard](https://chrome.google.com/webstore/devconsole).
4. Fill in store metadata using `store/listing/description.md`.

## Sideloading via CRX

To distribute to testers without using the Chrome Web Store:
1. Run CRX packager:
   ```bash
   node scripts/package-crx.mjs
   ```
2. Share the generated `.crx` file located in `releases/`.
