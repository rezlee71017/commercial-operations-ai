# Rezalee product images with Gemini: approve first, import once

Goal: every product gets its own consistent, clean image. The images are AI-generated, so the credits file labels them as such and they must never be presented as photos of real products.

Why this works: Gemini keeps one style if you lock it first and then only change the product line. Names, brands and logos are fictional, so the prompt forbids any text on the product.

## Step 0 - once
Open a new Gemini chat in the app or site where you can generate images. Attach 1-2 of the existing good sample images from `app/public/products/` (for example `a1.webp` and `a4.webp`) as style references.

## Step 1 - paste the style lock (once per chat)
Copy this whole block as your first message, with the reference images attached:

```text
You are my e-commerce product photographer. I will send product lines and you create ONE image per line.
Rules that apply to EVERY image, without exceptions:
- Square 1:1 image, 2048 px if possible.
- One single product, centered, fully visible, filling about 70 percent of the frame, slight three-quarter front angle.
- Photorealistic studio photo, soft diffused light from the upper left, gentle soft shadow on the ground.
- Seamless warm cream background (about #F6EFE3), no gradient patterns, no props, no table edge.
- Match the lighting, colour mood and sharpness of the reference images I attached.
- Mostly neutral colours (black, graphite, silver, white); a small orange accent only where it looks natural.
- The brand is fictional: NO text, NO logos, NO brand names, NO numbers, NO watermark, NO UI text on screens (screens show a plain soft abstract wallpaper).
- No hands, no people, no packaging, no cables unless the cable is the product.
- Real proportions of the product type. Do not invent extra buttons, lenses or ports.
Line format I will send: ID | product type | name (brand) | visible cues.
Reply only "Ready". Then, for each line I send, create the image and label it with its ID.
```

## Step 2 - generate in batches
Open `docs/IMAGE_PROMPTS.md`. Copy ONE batch (10 lines) into the chat. Gemini free limits are small and change, so do as many as your daily quota allows and continue the next day. Order of work: tier 1 first (36 products, the most visible ones), then tier 2 (56), then tier 3 (59).

If an image is wrong (extra buttons, text on the product, wrong type), reply in the same chat with only: `Redo <ID>: <what is wrong>. Keep the same style rules.` For example `Redo m3: there is text on the case. Keep the same style rules.`

## Step 3 - save and name
Download each image you accept into one folder, for example `D:\images\approved`. Rename the file to the product ID, for example `m12.png`. The ID is the first word of the line. A suffix is fine (`m12_v2.png`). If two files start with the same ID the importer uses the first one.

## Step 4 - review everything on one page (nothing is changed yet)
```powershell
pip install pillow
python scripts/r6/import_ai_images.py --folder "D:\images\approved" --review
```
Open `D:\images\approved\review.html` in the browser. Delete the files you do not like, regenerate them, run the same command again until you approve all of them.

## Step 5 - import everything at once
```powershell
python scripts/r6/import_ai_images.py --folder "D:\images\approved"
Push-Location .\app; npm run check:images; npm test; Pop-Location
git add -A; git commit -m "images: AI-generated product images batch"; git push
```
The importer converts to 1024 px WebP, copies into `app/public/products/<id>.webp`, adds a credit entry "gemini-ai-generated" and updates `productImages.ts`. Products without an image keep their category illustration, so you can import in several rounds.

## Notes
- The importer only reads the folder you give it and writes into `app/public/products` and `productImages.ts`.
- Images under 512 px are rejected, non-square images are centre-cropped.
- To replace one of the 9 existing photos later (a1-a7, c7, t7), put a file with that ID in the folder; it overwrites.
