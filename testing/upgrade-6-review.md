# Upgrade phase 6 — Recipe photos

## Delivered

New recipe drafts start without an assigned photo. The editor accepts an optional upload, replacement, removal and a description of up to 300 characters. Publishing without a photo is supported.

Uploads are decoded and re-encoded with Sharp. Responsive WebP and JPEG variants are generated at available widths up to 320, 640, 1280 and 1600 pixels. Smaller originals are not enlarged. Source metadata is removed and orientation is applied before resizing.

The five bundled images have optimized variants and a generated manifest. Existing image keys and original files remain usable. Shared RecipePhoto rendering selects responsive formats and sizes across the home page, Browse, recipes, cooking, own recipes and result rows.

## Storage choice

Processed images and metadata are stored in MySQL in media_assets and media_variants. This provides durability across Node restarts and keeps photos in database backups without requiring another hosting account for this student project.

Recipes use a nullable media_asset_id foreign key plus the existing image_key and optional image_alt. The foreign key prevents deletion of an asset still used by any recipe. A member can attach only their own uploaded asset. Upload variants are fetched separately from recipe JSON.

A draft image is visible to its uploader. An image attached to a published recipe is publicly readable. Draft uploads become inaccessible after signing out unless they are published. Recipe edits and photo descriptions follow the existing ownership checks.

MySQL blob storage increases database size and backup traffic. Review hosted database capacity and image traffic in upgrade phase 12. Larger deployments may need object storage and a migration of stored assets.

## Limits and failure behavior

- JPEG, PNG and WebP uploads only.
- Maximum request size 8 MB, at most 16 million input pixels, dimensions 128–8192 pixels on each side.
- Animated images, undecodable content and mismatched declared/decoded formats are rejected.
- Up to two photos are processed simultaneously per Node process.
- Uploads use the member session, allowed-origin check and a ten-upload-per-15-minute rate limit.
- Up to 20 unattached uploads per member.
- All variants are written in one transaction.
- Recipe saving locks and checks the asset and atomically attaches it with the recipe.
- Removing or replacing a draft photo attempts to delete an unused upload. A photo used by a published recipe stays until a subsequent recipe save detaches it.
- Unreferenced assets older than seven days can be removed by the maintenance command.
- If a user leaves during an upload, the unattached asset is eligible for later cleanup.
- An expired or removed draft asset gives a recipe-save error asking the member to upload again.
- The original browser file is never used as a public URL or a server filename.

Sharp's default metadata removal is also verified by the API test. Validation and access controls follow the relevant upload guidance. [Sharp output options](https://sharp.pixelplumbing.com/api-output/), [OWASP upload guidance](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html)

## Database and commands

The local migration is verified.

    npm.cmd run db:media -w server

This runs server/database/media.sql with a private MySQL administrator prompt. The application account then verifies the new tables and recipe columns. The migration checks existing columns and constraints so it can be rerun after a partial failure. Fresh installations get the same structure from schema.sql.

Rebuild bundled image variants after intentionally replacing source photographs:

    npm.cmd run media:optimize -w server

Clean up unattached photos older than seven days:

    npm.cmd run media:prune -w server

The prune command deletes matching unused assets and their variants. A referenced asset remains protected by the recipe foreign key. Deployment must schedule this maintenance or document a regular operator run. Include both media tables when backing up MySQL.

## API changes

- POST /api/media accepts raw image bytes with image/jpeg, image/png or image/webp Content-Type. It returns an opaque upload ID and dimensions.
- DELETE /api/media/:id removes an uploader's unused asset.
- GET /api/media/:id/:width.:format serves WebP or JPEG variants with the relevant visibility check.
- Recipe create/update accepts a verified upload ID in image and optional imageAlt.
- Recipe responses include imageAlt and photo metadata for responsive rendering.

## Files and generated assets

- server/database/media.sql and schema.sql
- server/src/data/media.js and mysql-store.js
- server/src/routes/mysql-api.js and api.js
- server/src/middleware/errors.js
- server/scripts/check-db.js, optimize-images.js and prune-media.js
- server/package.json and package-lock.json
- client/src/components/PhotoEditor.jsx and RecipePhoto.jsx
- client/src/lib/api.js, bundledPhotos.json and recipeDraft.js
- Image callers in Home, Browse, Recipe, Cooking, Personal and RecipeRow
- client/src/pages/Editor.jsx and styles.css
- client/public/images/optimized
- server/test/media.test.js and client/e2e/media.spec.js

## Verification

The production build passed. All 16 API/unit/MySQL tests passed. All 16 desktop/mobile browser executions covering flows, integration and media passed. Two browser cases waited for the existing API rate limit to reset.

The new API test verifies content decoding, wrong type rejection, corrupt data, oversized requests, dimensions, metadata removal, pending-asset privacy, cross-account attachment/deletion prevention, shared-asset protection, replacement/removal and safe failure when attaching a deleted asset.

The browser media flow covers upload, optional photo description, draft/reload, preview, publishing, invalid replacement preserving the original, valid replacement, removal, and phone overflow. Existing cases verify photo-free publishing, old drafts, legacy image keys, home images, matching and cooking navigation. The desktop recipe screenshot was visually reviewed.

Bundled image measurements are in testing/results/media-bundled.json. Across all five source photos, original files total 2,337,500 bytes. The largest generated WebP variants total 1,489,496 bytes, a 36% reduction. These are asset-byte comparisons. Network conditions and page performance are evaluated further in phase 11. Smaller responsive variants are available for narrower displays.

Physical-phone and screen-reader evaluation remain part of the broader accessibility review. Hosted persistence and backup restoration need verification after deployment.

## Try it

1. Sign in and open http://127.0.0.1:5173/share.
2. Confirm the empty photo area.
3. Select your own JPEG, PNG or WebP photo.
4. Add an optional description, preview and publish.
5. Reopen Edit to replace the photo or choose Remove photo.
6. Save and confirm the published recipe reflects the change.
7. Start another recipe and publish without uploading to check the photo-free path.

Repeat the checks:

    npm.cmd run build
    npm.cmd run test:api
    npx.cmd playwright test media.spec.js flows.spec.js integration.spec.js

Implementation browser verification used port 5495. The usual Playwright server uses 5317.

## Next

Upgrade phase 7 improves cooking mode with larger text controls, step-specific ingredients and timers.

