import { NextRequest, NextResponse } from 'next/server'
import { createServerClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'

type PresentationRole = 'admin' | 'editor' | 'presenter'

async function verifyRole(allowedRoles: PresentationRole[]): Promise<boolean> {
  try {
    const client = await createServerClient()
    const { data: { user } } = await client.auth.getUser()
    if (!user) return false
    const { data } = await client.from('admins').select('role').eq('user_id', user.id).maybeSingle()
    return !!data && (data.role === 'superadmin' || allowedRoles.includes(data.role as PresentationRole))
  } catch {
    return false
  }
}

// Kept below Vercel's ~4.5MB serverless function request body limit, same reasoning as
// app/api/admin/certificates/upload/route.ts.
const MAX_BYTES = 4 * 1024 * 1024
const ALLOWED_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp'])

// POST /api/admin/presentations/upload-image — uploads a file for an image-kind leaf, returns
// its public URL for the caller to store in that leaf's content.url (same role gate as the rest
// of the presentations feature — admin/presenter author content, editor is read-only).
export async function POST(req: NextRequest) {
  if (!(await verifyRole(['admin', 'presenter']))) return NextResponse.json({ error: 'Forbidden' }, { status: 403 })

  const formData = await req.formData()
  const file = formData.get('file')
  if (!(file instanceof File)) return NextResponse.json({ error: 'file required' }, { status: 400 })
  if (!ALLOWED_TYPES.has(file.type)) {
    return NextResponse.json({ error: 'Image must be PNG, JPEG, or WebP' }, { status: 400 })
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json({ error: 'Image must be under 4 MB' }, { status: 400 })
  }

  const db = createAdminClient()
  const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg'
  const storagePath = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`

  const { error: uploadError } = await db.storage
    .from('presentation-images')
    .upload(storagePath, file, { contentType: file.type, upsert: false })
  if (uploadError) return NextResponse.json({ error: uploadError.message }, { status: 500 })

  const { data: publicUrlData } = db.storage.from('presentation-images').getPublicUrl(storagePath)
  return NextResponse.json({ url: publicUrlData.publicUrl })
}
