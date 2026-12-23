import { isSupabaseConfigured, supabase } from './supabase';

const BUCKET = 'evidence-photos';

/**
 * Redimensiona a imagem no cliente (máx 900px, JPEG 0.75) para upload rápido no 4G.
 */
async function compressImage(file: File): Promise<{ blob: Blob; dataUrl: string }> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const maxDim = 900;
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        const ratio = Math.min(maxDim / width, maxDim / height);
        width = Math.round(width * ratio);
        height = Math.round(height * ratio);
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Canvas indisponível'));
        return;
      }
      ctx.drawImage(img, 0, 0, width, height);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.75);
      canvas.toBlob(
        (blob) => {
          if (blob) resolve({ blob, dataUrl });
          else reject(new Error('Falha ao comprimir imagem'));
        },
        'image/jpeg',
        0.75
      );
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Imagem inválida'));
    };
    img.src = url;
  });
}

/**
 * Envia foto de evidência para o Supabase Storage (bucket evidence-photos).
 * Se o bucket não estiver disponível ou offline, retorna a DataURL comprimida como fallback.
 */
export async function uploadEvidencePhoto(file: File, familyId?: string): Promise<string> {
  const { blob, dataUrl } = await compressImage(file);

  if (!isSupabaseConfigured || !supabase || !familyId) {
    return dataUrl;
  }

  const filePath = `${familyId}/${Date.now()}_${Math.random().toString(36).slice(2, 6)}.jpg`;
  const { error } = await supabase.storage.from(BUCKET).upload(filePath, blob, {
    contentType: 'image/jpeg',
    upsert: false,
  });

  if (error) {
    return dataUrl;
  }

  const { data } = supabase.storage.from(BUCKET).getPublicUrl(filePath);
  return data.publicUrl || dataUrl;
}
