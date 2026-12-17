import { supabase } from '@/lib/supabase';
import { friendlyContractMessage } from '@/utils/contractErrors';
import { parseAccessCode } from '@/utils/accessCode';
import { photoProblem, photoPath, MAX_PHOTO_BYTES } from '@/utils/photos';
import type { ItemCondition } from '@/utils/conditions';
import type { ContractStatus } from '@/utils/contractStatus';

export type Role = 'seller' | 'buyer';

/** Exactly what get_contract returns. access_code and source_* only reach the seller. */
export interface Contract {
  id: string;
  title: string;
  description: string | null;
  price_cents: number;
  currency: 'BOB';
  condition: ItemCondition | null;
  status: ContractStatus;
  created_at: string;
  updated_at: string;
  my_role: Role;
  seller_name: string | null;
  buyer_name: string | null;
  photos: string[]; // storage paths in bucket `listings`
  access_code?: string;
  source_platform?: string | null;
  source_url?: string | null;
  external_item_id?: string | null;
}

export interface MyTransaction {
  id: string;
  title: string;
  price_cents: number;
  status: ContractStatus;
  role: Role;
  other_party_name: string | null;
  main_photo_path: string | null;
  created_at: string;
}

export interface PublishInput {
  title: string;
  description: string;
  priceCents: number;
  condition: ItemCondition;
  photos: { uri: string; mimeType?: string | null; fileSize?: number | null }[];
}

/** Message is fixed Spanish copy, safe to show; `code` is the SQLSTATE / RPC error code. */
export class ContractServiceError extends Error {
  code?: string;
  constructor(code?: string, message?: string) {
    super(message ?? friendlyContractMessage(code));
    this.code = code;
  }
}

function fail(error: { code?: string; message?: string }): never {
  const offline = !error.code && /network|fetch/i.test(error.message ?? '');
  throw new ContractServiceError(offline ? 'network' : error.code);
}

const BUCKET = 'listings';

export function photoUrl(path: string): string {
  return supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl;
}

async function uploadPhotos(uid: string, photos: PublishInput['photos']): Promise<string[]> {
  photos.forEach((p, i) => {
    const problem = photoProblem(p, i + 1);
    if (problem) throw new ContractServiceError('photo', problem);
  });
  const publishId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const paths: string[] = [];
  for (const [i, p] of photos.entries()) {
    const n = i + 1;
    // RN: upload an ArrayBuffer; Blob/FormData bodies arrive empty.
    const body = await (await fetch(p.uri)).arrayBuffer();
    if (body.byteLength > MAX_PHOTO_BYTES) {
      throw new ContractServiceError('photo', `Foto ${n}: supera el máximo de 5 MB.`);
    }
    const path = photoPath(uid, publishId, n, p.mimeType as string);
    // shortcut: the bucket allows no deletes, so photos uploaded before a later failure stay orphaned; fix with a cleanup job if it matters.
    const { error } = await supabase.storage.from(BUCKET).upload(path, body, { contentType: p.mimeType as string });
    if (error) throw new ContractServiceError('photo', `Foto ${n}: no se pudo subir. Inténtalo de nuevo.`);
    paths.push(path);
  }
  return paths;
}

export async function publishContract(uid: string, input: PublishInput): Promise<{ id: string; access_code: string }> {
  const paths = await uploadPhotos(uid, input.photos); // any failure throws before publishing
  const { data, error } = await supabase.rpc('publish_contract', {
    p_title: input.title,
    p_description: input.description,
    p_price_cents: input.priceCents,
    p_condition: input.condition,
    p_photo_paths: paths,
  });
  if (error) fail(error);
  return data as { id: string; access_code: string };
}

/** Returns the contract id. No lookup exists before joining: the server decides. */
export async function joinContract(rawCode: string): Promise<string> {
  const code = parseAccessCode(rawCode);
  if (!code) throw new ContractServiceError('invalid_code'); // saves a failed attempt against the lockout
  const { data, error } = await supabase.rpc('join_contract', { p_code: code });
  if (error) fail(error);
  const res = data as { contract_id?: string; error?: string };
  if (!res.contract_id) throw new ContractServiceError(res.error);
  return res.contract_id;
}

export async function getContract(id: string): Promise<Contract> {
  const { data, error } = await supabase.rpc('get_contract', { p_id: id });
  if (error) fail(error);
  return data as unknown as Contract;
}

export async function listMyTransactions(): Promise<MyTransaction[]> {
  const { data, error } = await supabase.rpc('list_my_transactions');
  if (error) fail(error);
  return (data ?? []) as MyTransaction[];
}

/** RLS limits events to contracts the caller is party to. Returns the unsubscribe function. */
export function subscribeToContracts(onChange: () => void): () => void {
  const channel = supabase
    .channel(`contracts-${Math.random().toString(36).slice(2)}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'contracts' }, onChange)
    .subscribe();
  return () => {
    supabase.removeChannel(channel);
  };
}
