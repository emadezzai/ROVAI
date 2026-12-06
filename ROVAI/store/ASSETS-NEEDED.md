# Store assets checklist

Required before Web Store submission:

| Asset | Size | Status |
|---|---|---|
| Screenshot 1 (sidecar chat) | 1280×800 or 640×400 | ⬜ capture from real browser |
| Screenshot 2 (agent overlay) | same | ⬜ |
| Screenshot 3 (inline assistant) | same | ⬜ |
| Screenshot 4 (NTP) | same | ⬜ |
| Screenshot 5 (voice) | same | ⬜ |
| Small promo tile | 440×280 | ⬜ |
| Large promo tile (optional) | 1400×560 | ⬜ |
| Icon | 128×128 | ✅ exists in `icons/` |

## How to capture
1. `npm run build`, then load `dist/` in `chrome://extensions` (Developer mode)
2. Open a page, activate sidecar, take screenshots at the sizes above
3. Save to `store/screenshots/`
