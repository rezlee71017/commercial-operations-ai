# Rezalee product image workflow

The image fetcher is resumable and reads API keys only from process environment variables. It does not write keys to the repository or to `_credits.json`.

## Windows PowerShell

```powershell
$env:PIXABAY_API_KEY = "your-pixabay-key"
# Or use Pexels instead:
$env:PEXELS_API_KEY = "your-pexels-key"
python scripts/fetch_product_images.py --dry-run --limit 5
python scripts/fetch_product_images.py --limit 20
```

## macOS / Linux

```bash
export PIXABAY_API_KEY="your-pixabay-key"
# Or use Pexels instead:
export PEXELS_API_KEY="your-pexels-key"
python scripts/fetch_product_images.py --dry-run --limit 5
python scripts/fetch_product_images.py --limit 20
```

After fetching, open `scripts/_image_review.html` in a browser. Tick incorrect images and copy the generated `--replace` command to fetch alternatives. The script records provider, source URL, photographer, and licence in `app/public/products/_credits.json`, prevents a selected source photo from being assigned twice, and resumes from existing credits. Products without an individually approved image keep their designed category illustration.

No new product photos were downloaded as part of this code delivery; the dry-run and contact-sheet generator were tested without API keys.
