import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { Pool } from '@neondatabase/serverless';

const SRC_DIR = 'D:\\AI\\restaurant-stock-images';
const OUT_DIR = path.resolve(process.cwd(), 'public', 'gallery');
const THUMB_DIR = path.join(OUT_DIR, 'thumb-640');
const FULL_DIR = path.join(OUT_DIR, 'full-1400');
const MANIFEST_PATH = path.join(OUT_DIR, 'manifest.json');
const MAX_TARGET_BYTES = 350 * 1024;

const CURATED_META = {
  '01-odia-coastal-seafood-thali': {
    caption: 'Odia Coastal Seafood Thali by the Shore',
    category: 'DISHES',
    is_featured_hero: true,
  },
  '02-breezy-coastal-dining-room': {
    caption: 'Breezy Ocean-View Dining Room',
    category: 'AMBIENCE',
    is_featured_hero: false,
  },
  '03-golden-hour-rooftop-seating': {
    caption: 'Golden Hour Coastal Terrace Seating',
    category: 'AMBIENCE',
    is_featured_hero: false,
  },
  '04-chicken-butter-masala-garlic-naan': {
    caption: 'Chicken Butter Masala & Charred Garlic Naan',
    category: 'DISHES',
    is_featured_hero: false,
  },
  '05-tandoori-chicken-prawn-tikka': {
    caption: 'Smoky Tandoori Chicken & Prawn Tikka Platter',
    category: 'DISHES',
    is_featured_hero: false,
  },
  '06-traditional-fish-kalia': {
    caption: 'Traditional Odia Fish Kalia in Earthenware',
    category: 'DISHES',
    is_featured_hero: false,
  },
  '07-matka-mutton-handi': {
    caption: 'Slow-Cooked Matka Mutton Handi',
    category: 'DISHES',
    is_featured_hero: false,
  },
  '08-evening-courtyard-patio-fireplace': {
    caption: 'Warm Evening Courtyard & Patio',
    category: 'AMBIENCE',
    is_featured_hero: false,
  },
  '09-crispy-chilli-garlic-prawns': {
    caption: 'Crispy Chilli Garlic Coastal Prawns',
    category: 'DISHES',
    is_featured_hero: false,
  },
  '10-chicken-dum-biryani-brass-handi': {
    caption: 'Aromatic Chicken Dum Biryani in Brass Handi',
    category: 'DISHES',
    is_featured_hero: false,
  },
  '11-coastal-mocktails-beach-view': {
    caption: 'Refreshing Coastal Mocktails Overlooking the Bay',
    category: 'AMBIENCE',
    is_featured_hero: false,
  },
  '12-private-dining-room': {
    caption: 'Intimate Family & Private Dining Space',
    category: 'AMBIENCE',
    is_featured_hero: false,
  },
  '13-rooftop-live-music-evening': {
    caption: 'Lantern-Lit Evening Terrace',
    category: 'AMBIENCE',
    is_featured_hero: false,
  },
  '14-traditional-odia-veg-thali': {
    caption: 'Homestyle Traditional Odia Veg Thali',
    category: 'DISHES',
    is_featured_hero: false,
  },
  '15-chhena-poda-dessert': {
    caption: 'Caramelized Odia Chhena Poda Dessert',
    category: 'DISHES',
    is_featured_hero: false,
  },
};

function getS3Config() {
  const endpoint = process.env.AWS_ENDPOINT_URL_S3 || process.env.AWS_ENDPOINT_URL;
  const bucket = process.env.BUCKET_NAME || process.env.AWS_S3_BUCKET || 'restaurant-media';
  const region = process.env.AWS_REGION || 'auto';
  const accessKeyId = process.env.AWS_ACCESS_KEY_ID;
  const secretAccessKey = process.env.AWS_SECRET_ACCESS_KEY;
  if (!endpoint || !accessKeyId || !secretAccessKey) return null;
  const client = new S3Client({
    region,
    endpoint,
    forcePathStyle: true,
    credentials: { accessKeyId, secretAccessKey },
  });
  return { client, bucket, endpoint: endpoint.replace(/\/$/, '') };
}

async function encodeFullWebP(pipeline, maxEdge) {
  let buf = await pipeline
    .clone()
    .resize({ width: maxEdge, height: maxEdge, fit: 'inside', withoutEnlargement: true })
    .webp({ quality: 80 })
    .toBuffer();

  if (buf.byteLength > MAX_TARGET_BYTES) {
    buf = await pipeline
      .clone()
      .resize({ width: maxEdge, height: maxEdge, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 72 })
      .toBuffer();
  }
  return buf;
}

async function main() {
  const shouldUpload = process.argv.includes('--upload');
  fs.mkdirSync(THUMB_DIR, { recursive: true });
  fs.mkdirSync(FULL_DIR, { recursive: true });

  const files = fs
    .readdirSync(SRC_DIR)
    .filter(f => /\.(png|jpe?g|webp)$/i.test(f))
    .sort()
    .slice(0, 15);

  const manifest = [];

  for (let idx = 0; idx < files.length; idx++) {
    const filename = files[idx];
    const slug = filename.replace(/\.[^.]+$/, '');
    const meta = CURATED_META[slug] || {
      caption: slug.replace(/^\d+-/, '').replace(/-/g, ' '),
      category: 'AMBIENCE',
      is_featured_hero: idx === 0,
    };

    const inputPath = path.join(SRC_DIR, filename);
    const baseImg = sharp(inputPath);
    const info = await baseImg.metadata();
    const origW = info.width || 1200;
    const origH = info.height || 900;

    // Remove bottom-right corner watermark cleanly (trim 10% right and 10% bottom)
    const cropW = Math.max(100, Math.round(origW * 0.90));
    const cropH = Math.max(100, Math.round(origH * 0.90));
    const cleanPipeline = baseImg.extract({ left: 0, top: 0, width: cropW, height: cropH });

    const maxEdge = meta.is_featured_hero ? 1400 : 1080;
    const fullBuf = await encodeFullWebP(cleanPipeline, maxEdge);
    const fullMeta = await sharp(fullBuf).metadata();

    const thumbBuf = await cleanPipeline
      .clone()
      .resize({ width: 640, height: 640, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 78 })
      .toBuffer();

    const lqipBuf = await cleanPipeline
      .clone()
      .resize({ width: 24 })
      .blur(1.5)
      .webp({ quality: 45 })
      .toBuffer();
    const blurPlaceholder = `data:image/webp;base64,${lqipBuf.toString('base64')}`;

    fs.writeFileSync(path.join(FULL_DIR, `${slug}.webp`), fullBuf);
    fs.writeFileSync(path.join(THUMB_DIR, `${slug}.webp`), thumbBuf);

    manifest.push({
      slug,
      caption: meta.caption,
      category: meta.category,
      is_featured_hero: meta.is_featured_hero,
      sort_order: idx,
      width: fullMeta.width || cropW,
      height: fullMeta.height || cropH,
      thumb_url: `/gallery/thumb-640/${slug}.webp`,
      full_url: `/gallery/full-1400/${slug}.webp`,
      blur_placeholder: blurPlaceholder,
      bytes: fullBuf.byteLength,
    });

    console.log(
      `[${idx + 1}/${files.length}] ${slug}.webp -> ${fullMeta.width}x${fullMeta.height} (${(fullBuf.byteLength / 1024).toFixed(1)} KB)`,
    );
  }

  fs.writeFileSync(MANIFEST_PATH, JSON.stringify(manifest, null, 2));
  console.log(`Wrote manifest.json (${manifest.length} items) to ${MANIFEST_PATH}`);

  if (shouldUpload) {
    const s3 = getS3Config();
    const dbUrl = process.env.DATABASE_URL;
    if (!s3 || !dbUrl) {
      throw new Error('Missing DATABASE_URL or AWS_* env vars for --upload');
    }
    const pool = new Pool({ connectionString: dbUrl });
    await pool.query('DELETE FROM gallery_images');
    for (const item of manifest) {
      const fullBuf = fs.readFileSync(path.join(FULL_DIR, `${item.slug}.webp`));
      const storageKey = `gallery/${item.slug}.webp`;
      await s3.client.send(
        new PutObjectCommand({
          Bucket: s3.bucket,
          Key: storageKey,
          Body: fullBuf,
          ContentType: 'image/webp',
          CacheControl: 'public, max-age=31536000, immutable',
        }),
      );
      const imageUrl = `${s3.endpoint}/${s3.bucket}/${storageKey}`;
      await pool.query(
        `INSERT INTO gallery_images (
           image_url, storage_key, blur_placeholder, width, height,
           caption, category, is_featured_hero, sort_order, is_visible
         ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,true)`,
        [
          imageUrl,
          storageKey,
          item.blur_placeholder,
          item.width,
          item.height,
          item.caption,
          item.category,
          item.is_featured_hero,
          item.sort_order,
        ],
      );
      console.log(`Uploaded & synced ${storageKey} -> ${imageUrl}`);
    }
    await pool.end();
  }
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
