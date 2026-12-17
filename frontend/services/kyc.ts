import { supabase } from '@/lib/supabase';
import { photoProblem, photoPath, MAX_PHOTO_BYTES } from '@/utils/photos';
import type { SubmissionStatus } from '@/utils/kycStatus';

export type DocumentType = 'CI' | 'Passport' | 'License';
export interface KycImage {
  uri: string;
  mimeType?: string | null;
  fileSize?: number | null;
}
export interface KycSubmission {
  status: SubmissionStatus;
  rejection_reason: string | null;
  created_at: string;
}

/** Messages are fixed Spanish copy. Identity data (paths, URIs, contents) is never logged or put in messages. */
export class KycServiceError extends Error {}

export async function latestSubmission(uid: string): Promise<KycSubmission | null> {
  const { data, error } = await supabase
    .from('kyc_submissions')
    .select('status, rejection_reason, created_at')
    .eq('user_id', uid)
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new KycServiceError('No se pudo consultar tu verificación.');
  return data as KycSubmission | null;
}

/** Private bucket `kyc`: no public URL is ever created. Uploads go first; the row is inserted only if all three succeed. */
export async function submitKyc(
  uid: string,
  input: { documentType: DocumentType; front: KycImage; back: KycImage; selfie: KycImage }
): Promise<void> {
  const images = [input.front, input.back, input.selfie];
  images.forEach((img, i) => {
    const problem = photoProblem(img, i + 1);
    if (problem) throw new KycServiceError(problem.replace(/^Foto \d+/, ['Anverso', 'Reverso', 'Selfie'][i]));
  });
  const submissionId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const paths: string[] = [];
  try {
    for (const [i, img] of images.entries()) {
      // RN: upload an ArrayBuffer; Blob/FormData bodies arrive empty.
      const body = await (await fetch(img.uri)).arrayBuffer();
      if (body.byteLength > MAX_PHOTO_BYTES) throw new KycServiceError('Una de las imágenes supera el máximo de 5 MB.');
      const path = photoPath(uid, submissionId, i + 1, img.mimeType as string);
      // shortcut: the bucket allows no deletes, so files uploaded before a later failure stay orphaned; clean up with a server job if it matters.
      const { error } = await supabase.storage.from('kyc').upload(path, body, { contentType: img.mimeType as string });
      if (error) throw new KycServiceError('No se pudieron subir las imágenes. Inténtalo de nuevo.');
      paths.push(path);
    }
  } catch (e) {
    throw e instanceof KycServiceError ? e : new KycServiceError('No se pudieron subir las imágenes. Revisa tu conexión e inténtalo de nuevo.');
  }
  // status is left to its default ('pending'); the grant would reject anything else.
  const { error } = await supabase.from('kyc_submissions').insert({
    user_id: uid,
    document_type: input.documentType,
    front_path: paths[0],
    back_path: paths[1],
    selfie_path: paths[2],
  });
  if (error) throw new KycServiceError('No se pudo enviar la verificación. Inténtalo de nuevo.');
}
