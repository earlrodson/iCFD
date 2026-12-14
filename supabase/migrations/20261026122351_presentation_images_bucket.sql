-- Storage bucket for images used in presentation image-kind sections, mirroring the
-- avatars/certificate-templates bucket pattern (public, so getPublicUrl() works for rendering).
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('presentation-images', 'presentation-images', true, 5242880, ARRAY['image/png', 'image/jpeg', 'image/webp'])
ON CONFLICT (id) DO NOTHING;
