import pg from 'pg'
import fs from 'fs'
import { createClient } from '@supabase/supabase-js'

if (fs.existsSync('.env')) {
  process.loadEnvFile?.('.env')
}

const client = new pg.Client({
  host: process.env.SUPABASE_DB_HOST,
  port: parseInt(process.env.SUPABASE_DB_PORT, 10),
  database: process.env.SUPABASE_DB_NAME,
  user: process.env.SUPABASE_DB_USER,
  password: process.env.SUPABASE_DB_PASSWORD,
  ssl: { rejectUnauthorized: false }
})

async function setup() {
  await client.connect()
  console.log('Connected to PostgreSQL for storage setup...')

  // 1. Create parking-blueprints bucket
  await client.query(`
    INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    VALUES (
      'parking-blueprints',
      'parking-blueprints',
      true,
      52428800,
      ARRAY['image/png', 'image/jpeg', 'image/jpg', 'image/svg+xml', 'application/pdf', 'application/json', 'application/octet-stream']
    )
    ON CONFLICT (id) DO UPDATE SET 
      public = true,
      allowed_mime_types = EXCLUDED.allowed_mime_types;
  `)
  console.log('Created or updated storage bucket: parking-blueprints')

  // 2. Set storage RLS policies for parking-blueprints
  await client.query(`
    DO $$
    BEGIN
      IF NOT EXISTS (
        SELECT 1 FROM pg_policies WHERE tablename = 'objects' AND policyname = 'Public read parking-blueprints'
      ) THEN
        CREATE POLICY "Public read parking-blueprints"
        ON storage.objects FOR SELECT
        USING (bucket_id = 'parking-blueprints');
      END IF;

      IF NOT EXISTS (
        SELECT 1 FROM pg_policies WHERE tablename = 'objects' AND policyname = 'Allow insert parking-blueprints'
      ) THEN
        CREATE POLICY "Allow insert parking-blueprints"
        ON storage.objects FOR INSERT
        WITH CHECK (bucket_id = 'parking-blueprints');
      END IF;

      IF NOT EXISTS (
        SELECT 1 FROM pg_policies WHERE tablename = 'objects' AND policyname = 'Allow update parking-blueprints'
      ) THEN
        CREATE POLICY "Allow update parking-blueprints"
        ON storage.objects FOR UPDATE
        USING (bucket_id = 'parking-blueprints');
      END IF;
    END $$;
  `)
  console.log('Storage RLS policies configured.')

  await client.end()

  // 3. Upload Parking_slot.jpeg using Supabase Client (or direct Storage insert)
  const supabaseUrl = process.env.VITE_SUPABASE_URL
  const secretKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  const supabase = createClient(supabaseUrl, secretKey)

  const orgId = '00000000-0000-0000-0000-000000000001'
  const facId = '00000000-0000-0000-0000-000000000002'
  const floorId = '00000000-0000-0000-0000-000000000003'
  const mapId = '00000000-0000-0000-0000-000000000004'

  const storagePath = `${orgId}/${facId}/${floorId}/${mapId}/original/blueprint.jpeg`
  const previewPath = `${orgId}/${facId}/${floorId}/${mapId}/previews/blueprint-preview.jpeg`

  let fileBuffer
  if (fs.existsSync('public/Parking_slot.jpeg')) {
    fileBuffer = fs.readFileSync('public/Parking_slot.jpeg')
  } else if (fs.existsSync('Parking_slot.jpeg')) {
    fileBuffer = fs.readFileSync('Parking_slot.jpeg')
  }

  if (fileBuffer) {
    console.log(`Uploading blueprint file (${Math.round(fileBuffer.length / 1024)} KB) to ${storagePath}...`)
    const { data, error } = await supabase.storage
      .from('parking-blueprints')
      .upload(storagePath, fileBuffer, {
        contentType: 'image/jpeg',
        upsert: true
      })

    if (error) {
      console.error('Storage upload error:', error.message)
    } else {
      console.log('Upload successful! Path:', data.path)
      // Also copy to previews
      await supabase.storage
        .from('parking-blueprints')
        .upload(previewPath, fileBuffer, {
          contentType: 'image/jpeg',
          upsert: true
        })

      // Get public URL
      const { data: urlData } = supabase.storage
        .from('parking-blueprints')
        .getPublicUrl(storagePath)
      console.log('Blueprint Public URL:', urlData.publicUrl)

      // Update map_versions with the storage path
      const updateClient = new pg.Client({
        host: process.env.SUPABASE_DB_HOST,
        port: parseInt(process.env.SUPABASE_DB_PORT, 10),
        database: process.env.SUPABASE_DB_NAME,
        user: process.env.SUPABASE_DB_USER,
        password: process.env.SUPABASE_DB_PASSWORD,
        ssl: { rejectUnauthorized: false }
      })
      await updateClient.connect()
      await updateClient.query(`
        UPDATE map_versions 
        SET original_blueprint_path = $1,
            calibration_metadata = jsonb_set(
              calibration_metadata, 
              '{storageUrl}', 
              to_jsonb($2::text)
            )
        WHERE parking_map_id = $3;
      `, [storagePath, urlData.publicUrl, mapId])
      console.log('Updated map_versions original_blueprint_path and storageUrl.')
      await updateClient.end()
    }
  } else {
    console.warn('Parking_slot.jpeg not found on disk.')
  }
}

setup().catch(console.error)

